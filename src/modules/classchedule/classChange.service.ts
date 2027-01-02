import {
  ClassChangeStatus,
  ExamScheduleStatus,
  NotificationType,
  OfferedCourseStatus,
  Prisma,
  RoomStatus,
  RoomType,
  WeekDay,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { toMinutes, toTimeText } from "../../utils/convertTime";
import {
  toClock,
  toDateColumn,
  toDateString,
  todayString,
} from "../../utils/examSchedule.utils";
import {
  lockOfferedCourseTerm,
  ON_COURSE_LIST,
} from "../../utils/termLifecycle";
import {
  announceNotifications,
  notifyClassChange,
} from "../notification/notification.events";
import { lockKeys, runScheduleTransaction } from "./cs.conflicts";
import { ICancelClass, IMoveClass } from "./cs.validation";

// A teacher cancels or moves one class on one date. The weekly schedule itself
// belongs to the discipline staff and is never changed here.

type Tx = Prisma.TransactionClient;

const HOUR = 60;
const STEP = 30;
/** Moved classes are offered inside these hours, like new weekly ones */
const TEACHING_HOURS = [
  { from: 9 * HOUR, to: 13 * HOUR },
  { from: 14 * HOUR, to: 17 * HOUR },
];
const MAX_DAYS_AHEAD = 60;
const ROOMS_PER_TIME = 12;
/** Changes of the last weeks stay visible in the schedule */
const KEEP_DAYS = 30;

const WEEKDAYS = [
  "SUNDAY",
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
];

const weekdayOf = (date: string) => WEEKDAYS[toDateColumn(date).getUTCDay()]!;
const isClassDay = (day: string): day is WeekDay => day in WeekDay;

const addDays = (date: string, days: number) =>
  toDateString(new Date(toDateColumn(date).getTime() + days * 86_400_000));

const clockMinutes = (instant: Date) => {
  const [hours, minutes] = toClock(instant).split(":").map(Number);
  return hours! * 60 + minutes!;
};

/** "Mon, 4 Jan" */
const dayText = (date: string) =>
  toDateColumn(date).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  });

const roomSelect = {
  id: true,
  roomNo: true,
  floorNo: true,
  academicBuilding: { select: { name: true, location: true } },
} satisfies Prisma.ClassroomSelect;

const changeSelect = {
  id: true,
  date: true,
  status: true,
  newDate: true,
  newStartTime: true,
  newEndTime: true,
  note: true,
  newClassroom: { select: roomSelect },
} satisfies Prisma.ClassChangeSelect;

const toDto = ({
  date,
  newDate,
  ...change
}: Prisma.ClassChangeGetPayload<{ select: typeof changeSelect }>) => ({
  ...change,
  date: toDateString(date),
  newDate: newDate && toDateString(newDate),
});

/** Adds the changes to classes of the weekly schedule, as `changes` */
export const withChanges = async <T extends { id: string }>(items: T[]) => {
  if (!items.length) return [];

  const since = toDateColumn(addDays(todayString(), -KEEP_DAYS));
  const rows = await prisma.classChange.findMany({
    where: {
      classScheduleId: { in: items.map((item) => item.id) },
      OR: [{ date: { gte: since } }, { newDate: { gte: since } }],
    },
    select: { ...changeSelect, classScheduleId: true },
    orderBy: { date: "asc" },
  });

  const bySchedule = new Map<string, ReturnType<typeof toDto>[]>();
  for (const { classScheduleId, ...row } of rows) {
    const list = bySchedule.get(classScheduleId) ?? [];
    list.push(toDto(row));
    bySchedule.set(classScheduleId, list);
  }
  return items.map((item) => ({
    ...item,
    changes: bySchedule.get(item.id) ?? [],
  }));
};

/** The class, if this teacher may change it on this date */
const getOwnClass = async (
  tx: Tx,
  teacherId: string,
  classScheduleId: string,
  date: string,
) => {
  const schedule = await tx.classSchedule.findFirst({
    where: {
      id: classScheduleId,
      isActive: true,
      offeredCourse: { instructors: { some: { teacherId } } },
    },
    select: {
      id: true,
      day: true,
      startTime: true,
      endTime: true,
      offeredCourseId: true,
      classroom: {
        select: { ...roomSelect, roomType: true, academicBuildingId: true },
      },
      offeredCourse: {
        select: {
          status: true,
          course: { select: { courseCode: true, title: true } },
          instructors: { select: { teacherId: true } },
          term: { select: { startDate: true, endDate: true } },
        },
      },
      changes: {
        where: { date: toDateColumn(date) },
        select: changeSelect,
      },
    },
  });
  // The same answer for "does not exist" and "not yours"
  if (!schedule) throw AppError.notFound("This is not one of your classes");

  const { offeredCourse, changes, ...rest } = schedule;
  const closed: OfferedCourseStatus[] = [
    OfferedCourseStatus.CANCELLED,
    OfferedCourseStatus.COMPLETED,
  ];
  if (closed.includes(offeredCourse.status)) {
    throw AppError.badRequest(
      `This course is ${offeredCourse.status.toLowerCase()}`,
    );
  }
  if (weekdayOf(date) !== schedule.day) {
    throw AppError.badRequest(`This class does not meet on ${dayText(date)}`);
  }

  const { startDate, endDate } = offeredCourse.term;
  if (
    date < toDateString(startDate) ||
    (endDate && date > toDateString(endDate))
  ) {
    throw AppError.badRequest(`${dayText(date)} is outside the academic term`);
  }

  return {
    ...rest,
    date,
    course: offeredCourse.course,
    teacherIds: offeredCourse.instructors.map((row) => row.teacherId),
    termEnd: endDate && toDateString(endDate),
    change: changes[0] ? toDto(changes[0]) : null,
  };
};

type OwnClass = Awaited<ReturnType<typeof getOwnClass>>;

/** When the class takes place as things stand now */
const currentTime = ({ change, date, startTime, endTime }: OwnClass) =>
  change?.status === ClassChangeStatus.MOVED
    ? {
        date: change.newDate!,
        startTime: change.newStartTime!,
        endTime: change.newEndTime!,
      }
    : { date, startTime, endTime };

const isPast = (date: string, minutes: number) => {
  const today = todayString();
  return date < today || (date === today && minutes <= clockMinutes(new Date()));
};

/** A class that is over, or whose attendance was taken, stays as it is */
const assertStillOpen = async (tx: Tx, item: OwnClass) => {
  const current = currentTime(item);
  if (isPast(current.date, toMinutes(current.endTime))) {
    throw AppError.badRequest("This class is already over");
  }

  const session = await tx.classSession.findUnique({
    where: {
      classScheduleId_sessionDate: {
        classScheduleId: item.id,
        sessionDate: toDateColumn(current.date),
      },
    },
    select: { id: true },
  });
  if (session) {
    throw AppError.conflict(
      "Attendance was already taken for this class, so it cannot be changed",
    );
  }
};

interface IBusy {
  start: number;
  end: number;
  roomId: string;
  /** A teacher or a student of the class is there too */
  isShared: boolean;
}

/** Everything that happens on a date: weekly classes, moved classes and exams */
const loadBusyTimes = async (
  tx: Tx,
  item: OwnClass,
  date: string,
): Promise<IBusy[]> => {
  const day = weekdayOf(date);
  const dateColumn = toDateColumn(date);
  const scheduleSelect = {
    classroomId: true,
    startTime: true,
    endTime: true,
    offeredCourseId: true,
  };

  const [sharedCourses, weekly, movedHere, exams] = await Promise.all([
    // Courses with a teacher or a student of this class
    tx.offeredCourse.findMany({
      where: {
        OR: [
          { id: item.offeredCourseId },
          { instructors: { some: { teacherId: { in: item.teacherIds } } } },
          {
            studentRegistrations: {
              some: {
                registration: {
                  ...ON_COURSE_LIST.registration,
                  courses: { some: { offeredCourseId: item.offeredCourseId } },
                },
              },
            },
          },
        ],
      },
      select: { id: true },
    }),
    isClassDay(day)
      ? tx.classSchedule.findMany({
          where: {
            day,
            isActive: true,
            changes: { none: { date: dateColumn } },
            // The class itself may move to another time on the same day
            ...(date === item.date && { id: { not: item.id } }),
          },
          select: scheduleSelect,
        })
      : [],
    tx.classChange.findMany({
      where: {
        newDate: dateColumn,
        classSchedule: { isActive: true },
        NOT: { classScheduleId: item.id, date: toDateColumn(item.date) },
      },
      select: {
        newClassroomId: true,
        newStartTime: true,
        newEndTime: true,
        classSchedule: { select: { offeredCourseId: true } },
      },
    }),
    tx.examSession.findMany({
      where: {
        examDate: dateColumn,
        status: { not: ExamScheduleStatus.CANCELLED },
      },
      select: {
        roomId: true,
        startTime: true,
        endTime: true,
        courses: { select: { offeredCourseId: true } },
      },
    }),
  ]);
  const shared = new Set(sharedCourses.map((course) => course.id));

  return [
    ...weekly.map((row) => ({
      start: toMinutes(row.startTime),
      end: toMinutes(row.endTime),
      roomId: row.classroomId,
      isShared: shared.has(row.offeredCourseId),
    })),
    ...movedHere.map((row) => ({
      start: toMinutes(row.newStartTime!),
      end: toMinutes(row.newEndTime!),
      roomId: row.newClassroomId!,
      isShared: shared.has(row.classSchedule.offeredCourseId),
    })),
    ...exams.map((row) => ({
      start: clockMinutes(row.startTime),
      end: clockMinutes(row.endTime),
      roomId: row.roomId,
      isShared: row.courses.some((course) =>
        shared.has(course.offeredCourseId),
      ),
    })),
  ];
};

/** Why nothing can move to this date, or null */
const closedReason = async (tx: Tx, item: OwnClass, newDate: string) => {
  if (newDate < todayString()) return "This date is over";
  if (newDate > addDays(todayString(), MAX_DAYS_AHEAD)) {
    return `Choose a date in the next ${MAX_DAYS_AHEAD} days`;
  }
  if (item.termEnd && newDate > item.termEnd) {
    return "This date is after the end of the term";
  }

  const day = weekdayOf(newDate);
  if (!isClassDay(day)) return "This is a weekend";

  const holiday = await tx.academicCalendarDay.findFirst({
    where: { date: toDateColumn(newDate), type: "HOLIDAY", isActive: true },
    select: { title: true },
  });
  if (holiday) return `Holiday${holiday.title ? `: ${holiday.title}` : ""}`;

  // Attendance is saved per class and date
  if (newDate !== item.date && day === item.day) {
    return `${item.course.courseCode} already has this class on that day`;
  }
  const other = await tx.classChange.findFirst({
    where: {
      classScheduleId: item.id,
      newDate: toDateColumn(newDate),
      date: { not: toDateColumn(item.date) },
    },
    select: { date: true },
  });
  return other
    ? `The class of ${dayText(toDateString(other.date))} was already moved to this day`
    : null;
};

/** Rooms of the same kind with enough seats, the usual room first */
const loadRooms = async (tx: Tx, item: OwnClass) => {
  const { classroom } = item;
  const [students, rooms] = await Promise.all([
    tx.studentTermRegistrationCourse.count({
      where: { offeredCourseId: item.offeredCourseId, ...ON_COURSE_LIST },
    }),
    tx.classroom.findMany({
      where: {
        OR: [
          { id: classroom.id },
          {
            status: RoomStatus.AVAILABLE,
            // A lab class needs a lab. Other classes fit in any teaching room
            roomType: ([RoomType.CLASSROOM, RoomType.SEMINAR_ROOM] as RoomType[])
              .includes(classroom.roomType)
              ? { in: [RoomType.CLASSROOM, RoomType.SEMINAR_ROOM] }
              : classroom.roomType,
          },
        ],
      },
      select: {
        ...roomSelect,
        capacity: true,
        status: true,
        academicBuildingId: true,
      },
    }),
  ]);

  const rank = (room: (typeof rooms)[number]) =>
    room.id === classroom.id
      ? 0
      : room.academicBuildingId === classroom.academicBuildingId
        ? 1
        : 2;

  return rooms
    .filter(
      (room) =>
        room.status === RoomStatus.AVAILABLE &&
        (room.id === classroom.id ||
          room.capacity === null ||
          room.capacity >= students),
    )
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.capacity ?? 9999) - (b.capacity ?? 9999) ||
        a.roomNo.localeCompare(b.roomNo),
    )
    .map(({ capacity, status, academicBuildingId, ...room }) => room);
};

const overlaps = (a: { start: number; end: number }, b: IBusy) =>
  a.start < b.end && b.start < a.end;

const findFreeTimes = async (tx: Tx, item: OwnClass, newDate: string) => {
  const reason = await closedReason(tx, item, newDate);
  if (reason) return { date: newDate, reason, times: [] };

  const [busy, rooms] = await Promise.all([
    loadBusyTimes(tx, item, newDate),
    loadRooms(tx, item),
  ]);

  const usualStart = toMinutes(item.startTime);
  const minutes = toMinutes(item.endTime) - usualStart;
  const starts = new Set([usualStart]);
  for (const { from, to } of TEACHING_HOURS) {
    for (let start = from; start + minutes <= to; start += STEP) {
      starts.add(start);
    }
  }

  const current = currentTime(item);
  const isCancelled = item.change?.status === ClassChangeStatus.CANCELLED;
  const times = [...starts]
    .sort((a, b) => a - b)
    .map((start) => ({ start, end: start + minutes }))
    .filter((slot) => !isPast(newDate, slot.start))
    .filter((slot) => !busy.some((b) => b.isShared && overlaps(slot, b)))
    .map((slot) => ({
      startTime: toTimeText(slot.start),
      endTime: toTimeText(slot.end),
      rooms: rooms
        .filter(
          (room) =>
            !busy.some((b) => b.roomId === room.id && overlaps(slot, b)),
        )
        .slice(0, ROOMS_PER_TIME),
      isCurrent:
        !isCancelled &&
        newDate === current.date &&
        slot.start === toMinutes(current.startTime),
    }))
    .filter((slot) => slot.rooms.length && !slot.isCurrent)
    .map(({ isCurrent, ...slot }) => slot);

  return {
    date: newDate,
    reason: times.length
      ? null
      : "No time is free for the teacher, the students and a room",
    times,
  };
};

const getFreeTimes = async (
  teacherId: string,
  classScheduleId: string,
  date: string,
  newDate: string,
) => {
  const item = await getOwnClass(prisma, teacherId, classScheduleId, date);
  return findFreeTimes(prisma, item, newDate);
};

/** All changes of one date wait for each other, so a room is given away once */
const lockDates = (tx: Tx, dates: string[]) =>
  lockKeys(
    tx,
    dates.map((date) => `class-change:${date}`),
  );

/** Checks everything, saves, and tells the class. Returns the change, or null when put back */
const changeClass = async (
  teacherId: string,
  classScheduleId: string,
  date: string,
  dates: string[],
  work: (
    tx: Tx,
    item: OwnClass,
  ) => Promise<{
    save: Omit<
      Prisma.ClassChangeUncheckedCreateInput,
      "classScheduleId" | "date"
    > | null;
    type: NotificationType;
    title: string;
    message: string;
  }>,
) => {
  const { change, notified } = await runScheduleTransaction(async (tx) => {
    await lockDates(tx, [date, ...dates]);
    const item = await getOwnClass(tx, teacherId, classScheduleId, date);
    await lockOfferedCourseTerm(tx, item.offeredCourseId, "SCHEDULE_CLASS");
    await assertStillOpen(tx, item);

    const { save, ...content } = await work(tx, item);
    const where = {
      classScheduleId_date: { classScheduleId, date: toDateColumn(date) },
    };
    let change = null;
    if (save) {
      const data = { ...save, changedByTeacherId: teacherId };
      change = toDto(
        await tx.classChange.upsert({
          where,
          create: { ...data, classScheduleId, date: toDateColumn(date) },
          update: data,
          select: changeSelect,
        }),
      );
    } else {
      await tx.classChange.delete({ where });
    }

    const notified = await notifyClassChange(tx, {
      ...content,
      offeredCourseId: item.offeredCourseId,
      teacherId,
      entityId: `${classScheduleId}:${date}`,
    });
    return { change, notified };
  });

  await announceNotifications(notified);
  return { change, notifiedCount: notified.length };
};

const withNote = (message: string, note?: string | null) =>
  note ? `${message}. ${note}` : message;

const cancelClass = (
  teacherId: string,
  classScheduleId: string,
  date: string,
  { note }: ICancelClass,
) =>
  changeClass(teacherId, classScheduleId, date, [], async (_tx, item) => {
    if (item.change?.status === ClassChangeStatus.CANCELLED) {
      throw AppError.conflict("This class is already cancelled");
    }
    const was = currentTime(item);
    return {
      save: {
        status: ClassChangeStatus.CANCELLED,
        newDate: null,
        newStartTime: null,
        newEndTime: null,
        newClassroomId: null,
        note: note || null,
      },
      type: NotificationType.CLASS_CANCELLED,
      title: `${item.course.courseCode} class cancelled`,
      message: withNote(
        `${item.course.title}: no class on ${dayText(was.date)} at ${was.startTime}`,
        note,
      ),
    };
  });

const moveClass = (
  teacherId: string,
  classScheduleId: string,
  date: string,
  { newDate, startTime, classroomId, note }: IMoveClass,
) =>
  changeClass(teacherId, classScheduleId, date, [newDate], async (tx, item) => {
    const { reason, times } = await findFreeTimes(tx, item, newDate);
    const slot = times.find(
      (time) => toMinutes(time.startTime) === toMinutes(startTime),
    );
    const room = slot?.rooms.find((option) => option.id === classroomId);
    if (!slot || !room) {
      throw AppError.conflict(
        (!times.length && reason) ||
          "This time or room was just taken. Please choose again",
      );
    }

    const was = currentTime(item);
    return {
      save: {
        status: ClassChangeStatus.MOVED,
        newDate: toDateColumn(newDate),
        newStartTime: slot.startTime,
        newEndTime: slot.endTime,
        newClassroomId: room.id,
        note: note || null,
      },
      type: NotificationType.CLASS_MOVED,
      title: `${item.course.courseCode} class moved`,
      message: withNote(
        `${item.course.title}: ${dayText(newDate)} at ${slot.startTime}, room ${room.roomNo}, instead of ${dayText(was.date)} at ${was.startTime}`,
        note,
      ),
    };
  });

/** Back to the weekly schedule */
const restoreClass = (
  teacherId: string,
  classScheduleId: string,
  date: string,
) =>
  changeClass(teacherId, classScheduleId, date, [], async (tx, item) => {
    if (!item.change) {
      throw AppError.conflict("This class was not cancelled or moved");
    }

    const slot = {
      start: toMinutes(item.startTime),
      end: toMinutes(item.endTime),
    };
    if (isPast(date, slot.start)) {
      throw AppError.badRequest("The original time of this class is over");
    }
    const clash = (await loadBusyTimes(tx, item, date)).find(
      (busy) =>
        overlaps(slot, busy) &&
        (busy.isShared || busy.roomId === item.classroom.id),
    );
    if (clash) {
      throw AppError.conflict(
        clash.isShared
          ? "The teacher or the students now have something else at the original time"
          : `Room ${item.classroom.roomNo} was given to another class at the original time`,
      );
    }

    return {
      save: null,
      type: NotificationType.CLASS_RESTORED,
      title: `${item.course.courseCode} class is back`,
      message: `${item.course.title}: ${dayText(date)} at ${item.startTime}, room ${item.classroom.roomNo}, as usual`,
    };
  });

export const classChangeService = {
  getFreeTimes,
  cancelClass,
  moveClass,
  restoreClass,
};
