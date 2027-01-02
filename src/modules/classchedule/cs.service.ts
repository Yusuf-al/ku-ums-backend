import {
  OfferedCourseStatus,
  Prisma,
  RoomStatus,
  WeekDay,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { validateScheduleTime } from "../../utils/convertTime";
import { assertInScope, DisciplineScope } from "../../utils/disciplineScope";
import { getToday } from "../../utils/getToday";
import { lockOfferedCourseTerm } from "../../utils/termLifecycle";
import { withChanges } from "./classChange.service";
import { reserveSlots, runScheduleTransaction } from "./cs.conflicts";
import {
  IBulkClassSchedule,
  IClassScheduleQuery,
  ICreateClassSchedule,
  IMultipleClassSchedule,
  IUpdateClassSchedule,
} from "./cs.validation";

const scheduleInclude = {
  classroom: {
    select: {
      id: true,
      roomNo: true,
      title: true,
      academicBuilding: { select: { name: true, code: true } },
    },
  },
  offeredCourse: {
    select: {
      id: true,
      course: { select: { courseCode: true, title: true } },
    },
  },
} satisfies Prisma.ClassScheduleInclude;

const assertCourseOpen = (status: OfferedCourseStatus) => {
  if (
    status === OfferedCourseStatus.CANCELLED ||
    status === OfferedCourseStatus.COMPLETED
  ) {
    throw AppError.badRequest(
      `Cannot schedule a ${status.toLowerCase()} course`,
    );
  }
};

/** Room number of every id. Fails when a room is missing or cannot be used */
const getUsableRooms = async (classroomIds: string[]) => {
  const rooms = await prisma.classroom.findMany({
    where: { id: { in: classroomIds } },
    select: { id: true, roomNo: true, status: true },
  });

  const roomNos = new Map<string, string>();
  for (const room of rooms) {
    if (room.status !== RoomStatus.AVAILABLE) {
      throw AppError.badRequest(`Room ${room.roomNo} is not available`);
    }
    roomNos.set(room.id, room.roomNo);
  }
  if (classroomIds.some((id) => !roomNos.has(id))) {
    throw AppError.notFound("Classroom not found");
  }
  return roomNos;
};

/** Saves classes of one or many courses: all of them, or nothing */
const createClassSchedules = async (
  { classes, isActive }: IBulkClassSchedule & { isActive?: boolean },
  scope: DisciplineScope,
) => {
  // 1. Times and days
  const entries = classes.map((item) => ({
    offeredCourseId: item.offeredCourseId,
    day: item.day,
    classroomId: item.classroomId,
    startTime: item.startTime.trim().toUpperCase(),
    endTime: item.endTime.trim().toUpperCase(),
    ...validateScheduleTime(item.startTime, item.endTime),
  }));

  const courseDays = entries.map((item) => `${item.offeredCourseId} ${item.day}`);
  if (new Set(courseDays).size < entries.length) {
    throw AppError.badRequest("A course can have only one class per day");
  }

  // 2. Courses and rooms
  const courseIds = [...new Set(entries.map((item) => item.offeredCourseId))];
  const [offeredCourses, roomNos] = await Promise.all([
    prisma.offeredCourse.findMany({
      where: { id: { in: courseIds } },
      select: {
        id: true,
        termId: true,
        status: true,
        disciplineId: true,
        instructorIds: true,
        course: { select: { courseCode: true } },
      },
    }),
    getUsableRooms(entries.map((entry) => entry.classroomId)),
  ]);

  if (offeredCourses.length < courseIds.length) {
    throw AppError.notFound("Offered course not found");
  }
  for (const offeredCourse of offeredCourses) {
    assertInScope(scope, offeredCourse.disciplineId, "class schedules");
    assertCourseOpen(offeredCourse.status);
  }
  const courseById = new Map(offeredCourses.map((item) => [item.id, item]));

  // 3. Check conflicts and create
  return runScheduleTransaction(async (tx) => {
    await reserveSlots(
      tx,
      offeredCourses.map((item) => item.termId),
      entries.map((entry) => ({
        ...entry,
        course: courseById.get(entry.offeredCourseId)!,
        roomNo: roomNos.get(entry.classroomId)!,
      })),
    );

    return tx.classSchedule.createManyAndReturn({
      data: entries.map(({ start, end, ...entry }) => ({
        ...entry,
        ...(isActive !== undefined && { isActive }),
      })),
      include: scheduleInclude,
    });
  });
};

const createMultipleClassSchedules = (
  { offeredCourseId, schedules, isActive }: IMultipleClassSchedule,
  scope: DisciplineScope,
) =>
  createClassSchedules(
    {
      classes: schedules.map((slot) => ({ offeredCourseId, ...slot })),
      isActive,
    },
    scope,
  );

const createClassSchedule = async (
  { offeredCourseId, isActive, ...slot }: ICreateClassSchedule,
  scope: DisciplineScope,
) => {
  const [created] = await createMultipleClassSchedules(
    { offeredCourseId, isActive, schedules: [slot] },
    scope,
  );
  return created;
};

const getAllCourseSchedule = async ({
  academicYear,
  academicTerm,
}: IClassScheduleQuery = {}) => {
  // Get class schedules for all registered courses
  const courseClassSchedules = await prisma.classSchedule.findMany({
    where: {
      offeredCourse: {
        ...(academicYear && { academicYear }),
        ...(academicTerm && { academicTerm }),
      },
    },
    select: {
      id: true,
      day: true,
      startTime: true,
      endTime: true,
      isActive: true,
      classroom: {
        select: {
          id: true,
          roomNo: true,
          floorNo: true,
          academicBuilding: {
            select: {
              name: true,
              location: true,
            },
          },
        },
      },
      offeredCourse: {
        select: {
          id: true,
          disciplineId: true,
          academicYear: true,
          academicTerm: true,
          course: {
            select: {
              courseCode: true,
              title: true,
              credit: true,
            },
          },
          instructorIds: true,
        },
      },
    },
    orderBy: [{ day: "asc" }, { startTime: "asc" }],
  });

  return courseClassSchedules;
};

const getClassScheduleById = async (classScheduleId: string) => {
  // Get class schedules for all registered courses
  const ClassSchedules = await prisma.classSchedule.findFirst({
    where: { id: classScheduleId },
    select: {
      id: true,
      day: true,
      startTime: true,
      endTime: true,
      classroom: {
        select: {
          id: true,
          roomNo: true,
          floorNo: true,
          academicBuilding: {
            select: {
              name: true,
              location: true,
            },
          },
        },
      },
      offeredCourse: {
        select: {
          id: true,
          disciplineId: true,
          course: {
            select: {
              courseCode: true,
              title: true,
              credit: true,
            },
          },
          instructorIds: true,
        },
      },
    },
    orderBy: [{ day: "asc" }, { startTime: "asc" }],
  });

  if (!ClassSchedules) {
    throw AppError.notFound("Class schedule is not found ");
  }

  const [withDates] = await withChanges([ClassSchedules]);
  return withDates;
};

const getStudentRegisteredCourseSchedule = async (studentId: string) => {
  // 1. Check student
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { id: true },
  });

  if (!student) {
    throw AppError.notFound("Student not found");
  }

  // 2. Get the student's latest term registration
  const registeredTerm = await prisma.studentTermRegistration.findFirst({
    where: { studentId: student.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      academicTermId: true,
    },
  });

  // Between two terms nobody is registered
  if (!registeredTerm) return [];

  // 3. Get all registered courses
  const registeredCourses = await prisma.studentTermRegistrationCourse.findMany(
    {
      where: {
        registrationId: registeredTerm.id,
      },
      select: {
        offeredCourse: {
          select: {
            id: true,
            academicTerm: true,
            academicYear: true,
            instructorIds: true,
            status: true,
            course: {
              select: {
                id: true,
                courseCode: true,
                title: true,
                credit: true,
              },
            },
          },
        },
      },
    },
  );

  if (!registeredCourses.length) {
    return [];
  }

  // 4. Extract offered course IDs
  const offeredCourseIds = registeredCourses.map(
    (item) => item.offeredCourse.id,
  );

  // 5. Get class schedules for all registered courses
  const courseClassSchedules = await prisma.classSchedule.findMany({
    where: {
      offeredCourseId: {
        in: offeredCourseIds,
      },
      isActive: true,
    },
    select: {
      id: true,
      day: true,
      startTime: true,
      endTime: true,
      classroom: {
        select: {
          id: true,
          roomNo: true,
          floorNo: true,
          academicBuilding: {
            select: {
              name: true,
              location: true,
            },
          },
        },
      },
      offeredCourse: {
        select: {
          id: true,
          course: {
            select: {
              courseCode: true,
              title: true,
              credit: true,
            },
          },
          instructorIds: true,
        },
      },
    },
    orderBy: [{ day: "asc" }, { startTime: "asc" }],
  });

  return withChanges(courseClassSchedules);
};

const getTeacherAssignedCourseSchedule = async (teacherId: string) => {
  // 1. Check teacher
  const teacher = await prisma.teacher.findUnique({
    where: {
      id: teacherId,
    },
    select: {
      id: true,
    },
  });

  if (!teacher) {
    throw AppError.notFound("Teacher not found");
  }

  // 2. Get all offered courses assigned to this teacher
  const offeredCourses = await prisma.offeredCourse.findMany({
    where: {
      instructorIds: {
        has: teacher.id,
      },
    },
    select: {
      id: true,
      instructorIds: true,
    },
  });

  if (!offeredCourses.length) {
    return [];
  }

  // 3. Extract offered course IDs
  const offeredCourseIds = offeredCourses.map((item) => item.id);

  // 4. Get class schedules for assigned courses
  const courseClassSchedules = await prisma.classSchedule.findMany({
    where: {
      offeredCourseId: {
        in: offeredCourseIds,
      },
      isActive: true,
    },
    select: {
      id: true,
      day: true,
      startTime: true,
      endTime: true,

      classroom: {
        select: {
          id: true,
          roomNo: true,
          floorNo: true,
          academicBuilding: {
            select: {
              name: true,
              location: true,
            },
          },
        },
      },

      offeredCourse: {
        select: {
          id: true,
          academicTerm: true,
          academicYear: true,
          status: true,
          course: {
            select: {
              id: true,
              courseCode: true,
              title: true,
              credit: true,
            },
          },
        },
      },
    },
    orderBy: [{ day: "asc" }, { startTime: "asc" }],
  });

  return withChanges(courseClassSchedules);
};

const updateClassSchedule = async (
  classScheduleId: string,
  payload: IUpdateClassSchedule,
  scope: DisciplineScope,
) => {
  // 1. Existing schedule
  const existing = await prisma.classSchedule.findUnique({
    where: { id: classScheduleId },
    select: {
      id: true,
      day: true,
      isActive: true,
      classroomId: true,
      startTime: true,
      endTime: true,
      offeredCourseId: true,
      offeredCourse: {
        select: {
          id: true,
          termId: true,
          status: true,
          disciplineId: true,
          instructorIds: true,
          course: { select: { courseCode: true } },
        },
      },
    },
  });

  if (!existing) {
    throw AppError.notFound("Class schedule not found");
  }

  // 2. Check offered course
  const offeredCourse = existing.offeredCourse;
  assertInScope(scope, offeredCourse.disciplineId, "class schedules");
  assertCourseOpen(offeredCourse.status);

  // 3. Merge new values with stored ones, then validate time
  const day = (payload.day ?? existing.day) as WeekDay;
  const classroomId = payload.classroomId ?? existing.classroomId;
  const startTime = (payload.startTime ?? existing.startTime)
    .trim()
    .toUpperCase();
  const endTime = (payload.endTime ?? existing.endTime).trim().toUpperCase();

  const { start, end } = validateScheduleTime(startTime, endTime);

  // 4. Room, conflicts and update
  const roomNos = await getUsableRooms([classroomId]);

  return runScheduleTransaction(async (tx) => {
    // An inactive class does not use its room
    await reserveSlots(
      tx,
      [offeredCourse.termId],
      existing.isActive
        ? [
            {
              course: offeredCourse,
              day,
              classroomId,
              roomNo: roomNos.get(classroomId)!,
              startTime,
              endTime,
              start,
              end,
            },
          ]
        : [],
      classScheduleId,
    );

    // Cancelled and moved classes belong to dates of the old weekday
    if (day !== existing.day) {
      await tx.classChange.deleteMany({
        where: { classScheduleId, date: { gte: getToday().sessionDate } },
      });
    }

    return tx.classSchedule.update({
      where: { id: classScheduleId },
      data: { day, classroomId, startTime, endTime },
      include: scheduleInclude,
    });
  });
};

const deleteClassSchedule = async (
  classScheduleId: string,
  scope: DisciplineScope,
) => {
  const existing = await prisma.classSchedule.findUnique({
    where: { id: classScheduleId },
    select: {
      offeredCourseId: true,
      offeredCourse: { select: { disciplineId: true } },
    },
  });

  if (!existing) {
    throw AppError.notFound("Class schedule not found");
  }
  assertInScope(scope, existing.offeredCourse.disciplineId, "class schedules");

  await runScheduleTransaction(async (tx) => {
    await lockOfferedCourseTerm(tx, existing.offeredCourseId, "SCHEDULE_CLASS");

    // Attendance marks are calculated from these sessions
    const sessions = await tx.classSession.count({
      where: { classScheduleId },
    });
    if (sessions > 0) {
      throw AppError.conflict(
        "Attendance was already taken for this schedule, so it cannot be deleted",
      );
    }
    await tx.classSchedule.delete({ where: { id: classScheduleId } });
  });

  return null;
};

export const classScheduleService = {
  createClassSchedule,
  createClassSchedules,
  createMultipleClassSchedules,
  getStudentRegisteredCourseSchedule,
  getTeacherAssignedCourseSchedule,
  getAllCourseSchedule,
  getClassScheduleById,
  updateClassSchedule,
  deleteClassSchedule,
};
