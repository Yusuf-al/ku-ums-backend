import { randomUUID } from "crypto";
import {
  ExamScheduleStatus,
  ExamType,
  Prisma,
  UserRole,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";

import {
  ICreateExamSchedule,
  IExamCourse,
  IExamRoomInfo,
  IGenerateExamRoutine,
  IPlannedSession,
  IUpsertCalendarDays,
} from "./examSchedule.interface";
import {
  DEFAULT_EXAM_SHIFTS,
  ENROLLED_REGISTRATION_STATUSES,
  EXAM_ROOM_TYPES,
  EXAM_TRANSACTION_OPTIONS,
  EXAMINABLE_COURSE_STATUSES,
  UNUSABLE_ROOM_STATUSES,
} from "../../utils/examSchedule.constant";
import {
  toClock,
  toDateColumn,
  toDateString,
  todayString,
  toInstant,
} from "../../utils/examSchedule.utils";
import {
  findSharedSession,
  getCalendarError,
  getClashError,
  getRoomError,
  ICalendar,
} from "../../utils/examSchedule.rules";
import { buildRoutine } from "../../utils/examSchedule.generator";
import { assertTermAllows, lockTerm } from "../../utils/termLifecycle";
import {
  announceNotifications,
  notifyExamSession,
  notifyRoutinePublished,
} from "../notification/notification.events";

type Tx = Prisma.TransactionClient;

const assertSuperAdmin = (role: UserRole) => {
  if (role !== UserRole.SUPER_ADMIN) {
    throw AppError.forbidden(
      "Only super administrators can manage exam schedules",
    );
  }
};

const assertRule = (error: string | null, status: "bad" | "conflict") => {
  if (!error) return;
  throw status === "bad"
    ? AppError.badRequest(error)
    : AppError.conflict(error);
};

// Two admins scheduling at once: Serializable makes one of them fail, never both
const runExamTransaction = async <T>(work: (tx: Tx) => Promise<T>) => {
  try {
    return await prisma.$transaction(work, {
      ...EXAM_TRANSACTION_OPTIONS,
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
  } catch (error) {
    const text = error instanceof Error ? error.message : "";
    const code = (error as { code?: string }).code;

    if (
      code === "P2034" ||
      code === "P2002" ||
      /could not serialize|TransactionWriteConflict|exam_sessions_room_no_overlap/i.test(
        text,
      )
    ) {
      throw AppError.conflict(
        "The exam schedule changed while saving. Please try again",
      );
    }
    throw error;
  }
};

// ---------- Loading ----------

const courseSelect = {
  id: true,
  disciplineId: true,
  academicYear: true,
  academicTerm: true,
  isCompulsory: true,
  termId: true,
  status: true,
  course: { select: { courseCode: true, title: true } },
  discipline: { select: { name: true, code: true } },
  studentRegistrations: {
    where: {
      registration: { status: { in: ENROLLED_REGISTRATION_STATUSES } },
    },
    select: { registration: { select: { studentId: true } } },
  },
} satisfies Prisma.OfferedCourseSelect;

type CourseRow = Prisma.OfferedCourseGetPayload<{
  select: typeof courseSelect;
}>;

const toExamCourse = (row: CourseRow): IExamCourse => ({
  id: row.id,
  courseCode: row.course.courseCode,
  title: row.course.title,
  disciplineId: row.disciplineId,
  disciplineCode: row.discipline.code,
  academicYear: row.academicYear,
  academicTerm: row.academicTerm,
  isCompulsory: row.isCompulsory,
  studentIds: new Set(
    row.studentRegistrations.map((item) => item.registration.studentId),
  ),
});

// Exam rooms are the university's classrooms
const roomSelect = {
  id: true,
  roomNo: true,
  roomType: true,
  status: true,
  capacity: true,
  academicBuilding: { select: { code: true } },
} satisfies Prisma.ClassroomSelect;

type RoomRow = Prisma.ClassroomGetPayload<{ select: typeof roomSelect }>;

const toExamRoom = (row: RoomRow): IExamRoomInfo => ({
  id: row.id,
  buildingNumber: row.academicBuilding.code,
  roomNumber: row.roomNo,
  capacity: row.capacity ?? 0,
  isActive:
    !!row.capacity &&
    EXAM_ROOM_TYPES.includes(row.roomType) &&
    !UNUSABLE_ROOM_STATUSES.includes(row.status),
});

const getExamRooms = async (tx: Tx) => {
  const rows = await tx.classroom.findMany({ select: roomSelect });
  return rows.map(toExamRoom);
};

const getCurrentTerm = async (tx: Tx) => {
  const term = await tx.academicTerm.findFirst({
    where: { isCurrent: true },
    select: { id: true, name: true, startDate: true, endDate: true },
  });

  if (!term) throw AppError.notFound("No current academic term is set");

  if (!term.endDate) {
    throw AppError.badRequest(
      "Set the academic term end date before scheduling exams",
    );
  }

  return {
    ...term,
    startDate: toDateString(term.startDate),
    endDate: toDateString(term.endDate),
  };
};

/** For writes: checks the term, then loads its calendar and sessions. */
const loadContext = async (tx: Tx) => {
  const term = await getCurrentTerm(tx);
  assertTermAllows(await lockTerm(tx, term.id, "SHARE"), "SCHEDULE_EXAM");

  const window = {
    gte: toDateColumn(term.startDate),
    lte: toDateColumn(term.endDate),
  };

  const [days, rows] = [
    await tx.academicCalendarDay.findMany({ where: { date: window } }),
    await tx.examSession.findMany({
      where: {
        examDate: window,
        status: { not: ExamScheduleStatus.CANCELLED },
      },
      include: {
        courses: { include: { offeredCourse: { select: courseSelect } } },
      },
    }),
  ];

  const calendar: ICalendar = {
    termStart: term.startDate,
    termEnd: term.endDate,
    days: new Map(days.map((day) => [toDateString(day.date), day])),
  };

  const sessions: IPlannedSession[] = rows.map((row) => ({
    id: row.id,
    roomId: row.roomId,
    date: toDateString(row.examDate),
    start: row.startTime,
    end: row.endTime,
    isPublished: row.status === ExamScheduleStatus.PUBLISHED,
    courses: row.courses.map((item) => toExamCourse(item.offeredCourse)),
  }));

  return { term, calendar, sessions };
};

const sessionInclude = {
  room: { select: roomSelect },
  courses: { include: { offeredCourse: { select: courseSelect } } },
} satisfies Prisma.ExamSessionInclude;

type SessionRow = Prisma.ExamSessionGetPayload<{
  include: typeof sessionInclude;
}>;

// Student IDs stay on the server; clients only get counts
const toSessionDto = (session: SessionRow) => {
  const { id, buildingNumber, roomNumber, capacity } = toExamRoom(session.room);

  const courses = session.courses.map((item) => ({
    offeredCourseId: item.offeredCourseId,
    examType: item.examType,
    courseCode: item.offeredCourse.course.courseCode,
    title: item.offeredCourse.course.title,
    discipline: item.offeredCourse.discipline,
    academicYear: item.offeredCourse.academicYear,
    academicTerm: item.offeredCourse.academicTerm,
    studentCount: item.offeredCourse.studentRegistrations.length,
  }));

  return {
    id: session.id,
    title: session.title,
    status: session.status,
    examDate: toDateString(session.examDate),
    startTime: toClock(session.startTime),
    endTime: toClock(session.endTime),
    room: { id, buildingNumber, roomNumber, capacity },
    studentCount: new Set(
      session.courses.flatMap((item) =>
        item.offeredCourse.studentRegistrations.map(
          (r) => r.registration.studentId,
        ),
      ),
    ).size,
    courses,
  };
};

const findSessionDto = async (tx: Tx, id: string) =>
  toSessionDto(
    await tx.examSession.findUniqueOrThrow({
      where: { id },
      include: sessionInclude,
    }),
  );

// ---------- Admin reads ----------

const getScheduleOptions = async (role: UserRole) => {
  assertSuperAdmin(role);

  const term = await getCurrentTerm(prisma);

  const courses = await prisma.offeredCourse.findMany({
    where: { termId: term.id, status: { in: EXAMINABLE_COURSE_STATUSES } },
    select: {
      ...courseSelect,
      examSessionCourses: { select: { examType: true } },
    },
    orderBy: { course: { courseCode: "asc" } },
  });

  return {
    term,
    courses: courses.map((row) => ({
      id: row.id,
      courseCode: row.course.courseCode,
      title: row.course.title,
      discipline: row.discipline,
      academicYear: row.academicYear,
      academicTerm: row.academicTerm,
      studentCount: row.studentRegistrations.length,
      scheduledExamTypes: row.examSessionCourses.map((item) => item.examType),
    })),
  };
};

const getExamSessions = async (role: UserRole, examType: ExamType) => {
  assertSuperAdmin(role);

  const term = await getCurrentTerm(prisma);

  const sessions = await prisma.examSession.findMany({
    where: {
      status: { not: ExamScheduleStatus.CANCELLED },
      courses: { some: { examType, offeredCourse: { termId: term.id } } },
    },
    include: sessionInclude,
    orderBy: [{ examDate: "asc" }, { startTime: "asc" }],
  });

  return sessions.map(toSessionDto);
};

// ---------- Manual create ----------

const createExamSchedule = async (
  role: UserRole,
  payload: ICreateExamSchedule,
) => {
  assertSuperAdmin(role);

  return runExamTransaction(async (tx) => {
    const { term, calendar, sessions } = await loadContext(tx);

    const row = await tx.offeredCourse.findUnique({
      where: { id: payload.offeredCourseId },
      select: courseSelect,
    });

    if (!row) throw AppError.notFound("Offered course not found");

    if (
      row.termId !== term.id ||
      !EXAMINABLE_COURSE_STATUSES.includes(row.status)
    ) {
      throw AppError.badRequest(
        "This course is not open for exams in the current term",
      );
    }

    const course = toExamCourse(row);

    const existing = await tx.examSessionCourse.findUnique({
      where: {
        offeredCourseId_examType: {
          offeredCourseId: course.id,
          examType: payload.examType,
        },
      },
    });

    if (existing) {
      throw AppError.conflict(
        `${course.courseCode} already has a ${payload.examType} exam`,
      );
    }

    const slot = {
      date: payload.examDate,
      start: toInstant(payload.examDate, payload.startTime),
      end: toInstant(payload.examDate, payload.endTime),
    };

    if (slot.start >= slot.end) {
      throw AppError.badRequest("Start time must be earlier than end time");
    }

    assertRule(getCalendarError(calendar, slot.date), "bad");

    const classroom = await tx.classroom.findUnique({
      where: { id: payload.roomId },
      select: roomSelect,
    });
    if (!classroom) throw AppError.notFound("Classroom not found");

    const room = toExamRoom(classroom);
    if (!room.isActive) {
      throw AppError.badRequest(
        "This classroom cannot hold exams. Check its capacity, room type and status",
      );
    }

    assertRule(getRoomError(room, [course], slot, sessions), "conflict");
    assertRule(getClashError([course], slot, sessions), "conflict");

    const shared = findSharedSession(room.id, slot, sessions);

    if (shared?.isPublished) {
      throw AppError.conflict(
        "This room and shift is already published. Unpublish it before adding another course",
      );
    }

    const allocation = {
      offeredCourseId: course.id,
      examType: payload.examType,
    };

    if (shared) {
      await tx.examSessionCourse.create({
        data: { ...allocation, examSessionId: shared.id },
      });
      return findSessionDto(tx, shared.id);
    }

    const session = await tx.examSession.create({
      data: {
        roomId: room.id,
        examDate: toDateColumn(slot.date),
        startTime: slot.start,
        endTime: slot.end,
        title: payload.title,
        courses: { create: allocation },
      },
      select: { id: true },
    });

    return findSessionDto(tx, session.id);
  });
};

// ---------- Auto-generate (saves DRAFT sessions for review) ----------

const generateExamRoutine = async (
  role: UserRole,
  payload: IGenerateExamRoutine,
) => {
  assertSuperAdmin(role);

  return runExamTransaction(async (tx) => {
    const { term, calendar, sessions } = await loadContext(tx);

    const rows = await tx.offeredCourse.findMany({
      where: {
        termId: term.id,
        status: { in: EXAMINABLE_COURSE_STATUSES },
        examSessionCourses: { none: { examType: payload.examType } },
      },
      select: courseSelect,
    });

    if (!rows.length) {
      throw AppError.badRequest(
        `Every course in ${term.name} already has a ${payload.examType} exam`,
      );
    }

    const rooms = (await getExamRooms(tx)).filter((r) => r.isActive);
    if (!rooms.length) {
      throw AppError.badRequest(
        "No classroom can hold exams. Set a capacity on your classrooms",
      );
    }

    const from = payload.startDate ?? todayString();
    const to = payload.endDate ?? term.endDate;

    const dates = [...calendar.days.keys()]
      .filter((date) => date >= from && date <= to)
      .filter((date) => !getCalendarError(calendar, date))
      .sort();

    if (!dates.length) {
      throw AppError.badRequest(
        `No approved exam days between ${from} and ${to}. Mark exam days in the calendar first`,
      );
    }

    const courses = rows.map(toExamCourse);

    const { created, added, unscheduled } = buildRoutine({
      courses: courses.filter((c) => c.studentIds.size > 0),
      rooms,
      dates,
      shifts: payload.shifts ?? DEFAULT_EXAM_SHIFTS,
      sessions,
    });

    if (created.length) {
      await tx.examSession.createMany({
        data: created.map((s) => ({
          id: s.id,
          roomId: s.roomId,
          examDate: toDateColumn(s.date),
          startTime: s.start,
          endTime: s.end,
        })),
      });
    }

    const allocations = [
      ...created.flatMap((s) =>
        s.courses.map((c) => ({ sessionId: s.id, course: c })),
      ),
      ...added,
    ].map((item) => ({
      id: randomUUID(),
      examSessionId: item.sessionId,
      offeredCourseId: item.course.id,
      examType: payload.examType,
    }));

    if (allocations.length) {
      await tx.examSessionCourse.createMany({ data: allocations });
    }

    const skipped = [
      ...courses
        .filter((c) => c.studentIds.size === 0)
        .map((course) => ({ course, reason: "No registered students" })),
      ...unscheduled,
    ];

    return {
      scheduledCount: allocations.length,
      sessionCount: created.length,
      unscheduled: skipped.map(({ course, reason }) => ({
        offeredCourseId: course.id,
        courseCode: course.courseCode,
        title: course.title,
        discipline: course.disciplineCode,
        reason,
      })),
    };
  });
};

// ---------- Publish / unpublish / delete ----------

/** Registrations and the calendar may have changed since the draft was made. */
const publishSessions = async (tx: Tx, ids: string[]) => {
  const { term, calendar, sessions } = await loadContext(tx);
  const rooms = await getExamRooms(tx);

  for (const id of ids) {
    const session = sessions.find((s) => s.id === id);
    if (!session) {
      throw AppError.badRequest(
        "A draft session is outside the current term dates. Delete it and schedule it again",
      );
    }

    const others = sessions.filter((s) => s.id !== id);
    const room = rooms.find((r) => r.id === session.roomId)!;
    const label = `${session.date} ${toClock(session.start)} (${session.courses.map((c) => c.courseCode).join(", ")})`;

    const error =
      getCalendarError(calendar, session.date) ??
      getRoomError(room, session.courses, session, others) ??
      getClashError(session.courses, session, others);

    if (error) throw AppError.conflict(`${label}: ${error}`);
  }

  const { count } = await tx.examSession.updateMany({
    where: { id: { in: ids }, status: ExamScheduleStatus.DRAFT },
    data: { status: ExamScheduleStatus.PUBLISHED },
  });

  return {
    term,
    publishedCount: count,
    courseIds: sessions
      .filter((s) => ids.includes(s.id))
      .flatMap((s) => s.courses.map((course) => course.id)),
  };
};

const getDraftIds = async (tx: Tx, examType: ExamType) => {
  const term = await getCurrentTerm(tx);
  const drafts = await tx.examSession.findMany({
    where: {
      status: ExamScheduleStatus.DRAFT,
      courses: { some: { examType, offeredCourse: { termId: term.id } } },
    },
    select: { id: true },
  });

  if (!drafts.length) {
    throw AppError.badRequest(`There are no ${examType} drafts`);
  }

  return drafts.map((d) => d.id);
};

const publishRoutine = async (role: UserRole, examType: ExamType) => {
  assertSuperAdmin(role);

  // All drafts publish together, or none do
  const { publishedCount, notified } = await runExamTransaction(async (tx) => {
    const { term, publishedCount, courseIds } = await publishSessions(
      tx,
      await getDraftIds(tx, examType),
    );
    return {
      publishedCount,
      notified: await notifyRoutinePublished(tx, term, courseIds),
    };
  });

  await announceNotifications(notified);
  return { publishedCount };
};

const assertSessionStatus = async (
  tx: Tx,
  id: string,
  status: ExamScheduleStatus,
) => {
  const session = await tx.examSession.findUnique({
    where: { id },
    select: { status: true },
  });

  if (!session) throw AppError.notFound("Exam session not found");
  if (session.status !== status) {
    throw AppError.badRequest(`Only a ${status} session can be changed here`);
  }
};

const publishExamSchedule = async (role: UserRole, id: string) => {
  assertSuperAdmin(role);

  const { session, notified } = await runExamTransaction(async (tx) => {
    await assertSessionStatus(tx, id, ExamScheduleStatus.DRAFT);
    await publishSessions(tx, [id]);
    return {
      session: await findSessionDto(tx, id),
      notified: await notifyExamSession(tx, id, "PUBLISHED"),
    };
  });

  await announceNotifications(notified);
  return session;
};

const unpublishExamSchedule = async (role: UserRole, id: string) => {
  assertSuperAdmin(role);

  const { session, notified } = await runExamTransaction(async (tx) => {
    await assertSessionStatus(tx, id, ExamScheduleStatus.PUBLISHED);
    await tx.examSession.update({
      where: { id },
      data: { status: ExamScheduleStatus.DRAFT },
    });
    return {
      session: await findSessionDto(tx, id),
      notified: await notifyExamSession(tx, id, "UNPUBLISHED"),
    };
  });

  await announceNotifications(notified);
  return session;
};

const deleteExamSchedule = async (role: UserRole, id: string) => {
  assertSuperAdmin(role);

  return runExamTransaction(async (tx) => {
    await assertSessionStatus(tx, id, ExamScheduleStatus.DRAFT);
    await tx.examSession.delete({ where: { id } });
    return { id };
  });
};

const discardDrafts = async (role: UserRole, examType: ExamType) => {
  assertSuperAdmin(role);

  return runExamTransaction(async (tx) => {
    const ids = await getDraftIds(tx, examType);
    const { count } = await tx.examSession.deleteMany({
      where: { id: { in: ids } },
    });
    return { deletedCount: count };
  });
};

// ---------- Academic calendar ----------

const toCalendarDto = (day: {
  date: Date;
  type: string;
  title: string | null;
}) => ({ date: toDateString(day.date), type: day.type, title: day.title });

const getCalendarDays = async (role: UserRole) => {
  assertSuperAdmin(role);

  const term = await getCurrentTerm(prisma);
  const days = await prisma.academicCalendarDay.findMany({
    where: {
      isActive: true,
      date: {
        gte: toDateColumn(term.startDate),
        lte: toDateColumn(term.endDate),
      },
    },
    orderBy: { date: "asc" },
  });

  return days.map(toCalendarDto);
};

const upsertCalendarDays = async (
  role: UserRole,
  payload: IUpsertCalendarDays,
) => {
  assertSuperAdmin(role);

  return runExamTransaction(async (tx) => {
    const term = await getCurrentTerm(tx);
    const calendar: ICalendar = {
      termStart: term.startDate,
      termEnd: term.endDate,
      days: new Map(
        payload.days.map((d) => [d.date, { type: d.type, isActive: true }]),
      ),
    };

    for (const day of payload.days) {
      if (day.date < term.startDate || day.date > term.endDate) {
        throw AppError.badRequest(`${day.date} is outside the academic term`);
      }
      if (day.type === "EXAM_DAY") {
        assertRule(getCalendarError(calendar, day.date), "bad");
      }
    }

    const closed = payload.days.filter((d) => d.type !== "EXAM_DAY");
    const booked = await tx.examSession.findFirst({
      where: {
        status: { not: ExamScheduleStatus.CANCELLED },
        examDate: { in: closed.map((d) => toDateColumn(d.date)) },
      },
    });

    if (booked) {
      throw AppError.conflict(
        `${toDateString(booked.examDate)} has exams scheduled. Remove them first`,
      );
    }

    for (const day of payload.days) {
      const data = { type: day.type, title: day.title, isActive: true };
      await tx.academicCalendarDay.upsert({
        where: { date: toDateColumn(day.date) },
        create: { ...data, date: toDateColumn(day.date) },
        update: data,
      });
    }

    return { savedCount: payload.days.length };
  });
};

const deleteCalendarDay = async (role: UserRole, date: string) => {
  assertSuperAdmin(role);

  return runExamTransaction(async (tx) => {
    const where = { date: toDateColumn(date) };
    const day = await tx.academicCalendarDay.findUnique({ where });
    if (!day) throw AppError.notFound(`${date} is not in the calendar`);

    // An exam needs its exam day
    const booked = await tx.examSession.count({
      where: {
        examDate: where.date,
        status: { not: ExamScheduleStatus.CANCELLED },
      },
    });
    if (day.type === "EXAM_DAY" && booked) {
      throw AppError.conflict(
        `${date} has exams scheduled. Remove them first`,
      );
    }
    await tx.academicCalendarDay.delete({ where });
    return null;
  });
};

// ---------- Student ----------

const getMyExamRoutine = async (studentId: string | undefined) => {
  // Prisma ignores an undefined filter, so never query without the id
  if (!studentId) throw AppError.notFound("Student not found");

  const registered = await prisma.studentTermRegistrationCourse.findMany({
    where: {
      registration: {
        studentId,
        status: { in: ENROLLED_REGISTRATION_STATUSES },
        academicTerm: { isCurrent: true },
      },
    },
    select: { offeredCourseId: true },
  });

  if (!registered.length) return [];

  const allocations = await prisma.examSessionCourse.findMany({
    where: {
      offeredCourseId: { in: registered.map((r) => r.offeredCourseId) },
      examSession: { status: ExamScheduleStatus.PUBLISHED },
    },
    include: {
      examSession: { include: { room: { select: roomSelect } } },
      offeredCourse: {
        select: {
          course: { select: { courseCode: true, title: true } },
          discipline: { select: { name: true, code: true } },
        },
      },
    },
    orderBy: [
      { examSession: { examDate: "asc" } },
      { examSession: { startTime: "asc" } },
    ],
  });

  return allocations.map(({ examSession, offeredCourse, ...item }) => ({
    examSessionId: examSession.id,
    examType: item.examType,
    examDate: toDateString(examSession.examDate),
    startTime: toClock(examSession.startTime),
    endTime: toClock(examSession.endTime),
    room: {
      buildingNumber: examSession.room.academicBuilding.code,
      roomNumber: examSession.room.roomNo,
    },
    course: offeredCourse.course,
    discipline: offeredCourse.discipline,
  }));
};

export const examScheduleServices = {
  getScheduleOptions,
  getExamSessions,
  createExamSchedule,
  generateExamRoutine,
  publishRoutine,
  publishExamSchedule,
  unpublishExamSchedule,
  deleteExamSchedule,
  discardDrafts,
  getCalendarDays,
  upsertCalendarDays,
  deleteCalendarDay,
  getMyExamRoutine,
};
