import {
  ExamScheduleStatus,
  Prisma,
  UserRole,
} from "../../../generated/prisma/client";

import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { ICreateExamSchedule } from "./examSchedule.interface";
import { getUniqueIds, isWeekend, normalizeDate } from "./examSchedule.utils";

type Tx = Prisma.TransactionClient;

const ACTIVE_EXAM_STATUSES = [
  ExamScheduleStatus.DRAFT,
  ExamScheduleStatus.PUBLISHED,
];

const assertSuperAdmin = (role: UserRole) => {
  if (role !== UserRole.SUPER_ADMIN) {
    throw AppError.forbidden(
      "Only super administrators can manage exam schedules",
    );
  }
};

// Get all students registered for the selected offered courses.
const getCourseStudents = async (tx: Tx, offeredCourseIds: string[]) => {
  const uniqueCourseIds = getUniqueIds(offeredCourseIds);

  const courses = await tx.offeredCourse.findMany({
    where: {
      id: { in: uniqueCourseIds },
    },
    select: {
      id: true,
      disciplineId: true,
      termId: true,
      term: {
        select: {
          id: true,
          startDate: true,
          endDate: true,
        },
      },
      studentRegistrations: {
        select: {
          registration: {
            select: {
              student: {
                select: { id: true },
              },
            },
          },
        },
      },
    },
  });

  if (courses.length !== uniqueCourseIds.length) {
    throw AppError.notFound("One or more offered courses were not found");
  }

  if (getUniqueIds(courses.map((course) => course.termId)).length !== 1) {
    throw AppError.badRequest(
      "All courses in one exam session must belong to the same academic term",
    );
  }

  if (getUniqueIds(courses.map((course) => course.disciplineId)).length > 3) {
    throw AppError.badRequest(
      "An exam session can contain courses from a maximum of 3 disciplines",
    );
  }

  const studentIds = getUniqueIds(
    courses.flatMap((course) =>
      course.studentRegistrations.map(
        (registration) => registration.registration.student.id,
      ),
    ),
  );

  return {
    courses,
    studentIds,
    term: courses[0]!.term,
  };
};

// Validate exam date against the academic term and calendar.
const validateCalendar = async (
  tx: Tx,
  examDate: Date,
  term: {
    startDate: Date;
    endDate: Date | null;
  },
) => {
  // FIX: AcademicTerm.endDate can be null.
  if (!term.endDate) {
    throw AppError.badRequest(
      "Academic term end date is not configured. Please configure it before scheduling exams.",
    );
  }

  const termStart = normalizeDate(term.startDate.toISOString().slice(0, 10));

  const termEnd = normalizeDate(term.endDate.toISOString().slice(0, 10));

  if (examDate < termStart || examDate > termEnd) {
    throw AppError.badRequest("Exam date must be within the academic term");
  }

  if (isWeekend(examDate)) {
    throw AppError.badRequest("Examinations cannot be scheduled on weekends");
  }

  const day = await tx.academicCalendarDay.findUnique({
    where: { date: examDate },
  });

  if (!day || !day.isActive || day.type !== "EXAM_DAY") {
    throw AppError.badRequest(
      "Selected date is not an approved examination day",
    );
  }
};

// Validate room availability.
const validateRoom = async (
  tx: Tx,
  roomId: string,
  examDate: Date,
  startTime: Date,
  endTime: Date,
  excludeSessionId?: string,
) => {
  const room = await tx.examRoom.findUnique({
    where: { id: roomId },
  });

  if (!room || !room.isActive) {
    throw AppError.notFound("Active exam room not found");
  }

  const conflict = await tx.examSession.findFirst({
    where: {
      roomId,
      examDate,
      status: { in: ACTIVE_EXAM_STATUSES },

      // Ignore the current session when revalidating during publication.
      ...(excludeSessionId ? { id: { not: excludeSessionId } } : {}),

      startTime: { lt: endTime },
      endTime: { gt: startTime },
    },
  });

  if (conflict) {
    throw AppError.conflict(
      "This room is already booked during the selected time",
    );
  }

  return room;
};

// Check course and student exam clashes.
const validateStudentAndCourseConflicts = async (
  tx: Tx,
  offeredCourseIds: string[],
  studentIds: string[],
  examDate: Date,
  startTime: Date,
  endTime: Date,
  excludeSessionId?: string,
) => {
  const sessions = await tx.examSession.findMany({
    where: {
      examDate,
      status: { in: ACTIVE_EXAM_STATUSES },

      ...(excludeSessionId ? { id: { not: excludeSessionId } } : {}),

      startTime: { lt: endTime },
      endTime: { gt: startTime },
    },
    include: {
      courses: {
        include: {
          offeredCourse: {
            select: {
              id: true,
              studentRegistrations: {
                select: {
                  registration: {
                    select: {
                      student: {
                        select: { id: true },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  const selectedCourseIds = new Set(offeredCourseIds);
  const selectedStudentIds = new Set(studentIds);

  for (const session of sessions) {
    for (const allocation of session.courses) {
      const course = allocation.offeredCourse;

      // The same offered course cannot have overlapping exams.
      if (selectedCourseIds.has(course.id)) {
        throw AppError.conflict(
          "This offered course already has an overlapping exam",
        );
      }

      // A student cannot have two overlapping exams.
      const existingStudentIds = course.studentRegistrations.map(
        (registration) => registration.registration.student.id,
      );

      const hasStudentConflict = existingStudentIds.some((id) =>
        selectedStudentIds.has(id),
      );

      if (hasStudentConflict) {
        throw AppError.conflict(
          "One or more students already have an examination during this time",
        );
      }
    }
  }
};

// Validate the time interval.
const validateTime = (startTime: Date, endTime: Date) => {
  if (Number.isNaN(startTime.getTime()) || Number.isNaN(endTime.getTime())) {
    throw AppError.badRequest("Invalid examination time");
  }

  if (startTime >= endTime) {
    throw AppError.badRequest("Start time must be earlier than end time");
  }
};

// Create exam schedule.
const createExamSchedule = async (
  _userId: string,
  role: UserRole,
  payload: ICreateExamSchedule,
) => {
  assertSuperAdmin(role);

  return prisma.$transaction(
    async (tx) => {
      const examDate = normalizeDate(payload.examDate);
      const startTime = new Date(payload.startTime);
      const endTime = new Date(payload.endTime);

      validateTime(startTime, endTime);

      const { studentIds, term } = await getCourseStudents(
        tx,
        payload.offeredCourseIds,
      );

      await validateCalendar(tx, examDate, term);

      const room = await validateRoom(
        tx,
        payload.roomId,
        examDate,
        startTime,
        endTime,
      );

      if (studentIds.length > room.capacity) {
        throw AppError.badRequest(
          `Room capacity exceeded. Required seats: ${studentIds.length}, available seats: ${room.capacity}`,
        );
      }

      await validateStudentAndCourseConflicts(
        tx,
        payload.offeredCourseIds,
        studentIds,
        examDate,
        startTime,
        endTime,
      );

      return tx.examSession.create({
        data: {
          roomId: payload.roomId,
          examDate,
          startTime,
          endTime,
          title: payload.title,
          status: ExamScheduleStatus.DRAFT,

          courses: {
            create: getUniqueIds(payload.offeredCourseIds).map(
              (offeredCourseId) => ({
                offeredCourseId,
                examType: payload.examType,
              }),
            ),
          },
        },
        include: {
          room: true,
          courses: {
            include: {
              offeredCourse: {
                include: {
                  course: true,
                  discipline: true,
                },
              },
            },
          },
        },
      });
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
};

// Publish exam schedule.
const publishExamSchedule = async (examSessionId: string, role: UserRole) => {
  assertSuperAdmin(role);

  return prisma.$transaction(
    async (tx) => {
      const session = await tx.examSession.findUnique({
        where: { id: examSessionId },
        include: {
          courses: {
            select: {
              offeredCourseId: true,
            },
          },
        },
      });

      if (!session) {
        throw AppError.notFound("Exam session not found");
      }

      if (session.status !== ExamScheduleStatus.DRAFT) {
        throw AppError.badRequest("Only draft exam sessions can be published");
      }

      const offeredCourseIds = session.courses.map(
        (course) => course.offeredCourseId,
      );

      const { studentIds, term } = await getCourseStudents(
        tx,
        offeredCourseIds,
      );

      await validateCalendar(tx, session.examDate, term);

      const room = await validateRoom(
        tx,
        session.roomId,
        session.examDate,
        session.startTime,
        session.endTime,
        session.id,
      );

      if (studentIds.length > room.capacity) {
        throw AppError.badRequest(
          `Room capacity exceeded. Required seats: ${studentIds.length}, available seats: ${room.capacity}`,
        );
      }

      await validateStudentAndCourseConflicts(
        tx,
        offeredCourseIds,
        studentIds,
        session.examDate,
        session.startTime,
        session.endTime,
        session.id,
      );

      return tx.examSession.update({
        where: { id: examSessionId },
        data: {
          status: ExamScheduleStatus.PUBLISHED,
        },
        include: {
          room: true,
          courses: {
            include: {
              offeredCourse: {
                include: {
                  course: true,
                  discipline: true,
                },
              },
            },
          },
        },
      });
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
};

// Get the logged-in student's published exam routine.
const getMyExamRoutine = async (userId: string) => {
  const student = await prisma.student.findUnique({
    where: { userId },
    select: { id: true },
  });

  if (!student) {
    throw AppError.notFound("Student not found");
  }

  const registrations = await prisma.studentTermRegistration.findMany({
    where: { studentId: student.id },
    select: {
      courses: {
        select: {
          offeredCourse: {
            select: { id: true },
          },
        },
      },
    },
  });

  const offeredCourseIds = getUniqueIds(
    registrations.flatMap((registration) =>
      registration.courses.map((course) => course.offeredCourse.id),
    ),
  );

  if (!offeredCourseIds.length) {
    return [];
  }

  const sessions = await prisma.examSession.findMany({
    where: {
      status: ExamScheduleStatus.PUBLISHED,
      courses: {
        some: {
          offeredCourseId: {
            in: offeredCourseIds,
          },
        },
      },
    },
    include: {
      room: {
        select: {
          buildingNumber: true,
          roomNumber: true,
        },
      },
      courses: {
        where: {
          offeredCourseId: {
            in: offeredCourseIds,
          },
        },
        include: {
          offeredCourse: {
            include: {
              course: {
                select: {
                  courseCode: true,
                  title: true,
                },
              },
              discipline: {
                select: {
                  name: true,
                  code: true,
                },
              },
            },
          },
        },
      },
    },
    orderBy: [{ examDate: "asc" }, { startTime: "asc" }],
  });

  return sessions.flatMap((session) =>
    session.courses.map((item) => ({
      examSessionId: session.id,
      examDate: session.examDate,
      startTime: session.startTime,
      endTime: session.endTime,

      shift: `${session.startTime.toISOString().slice(11, 16)} - ${session.endTime.toISOString().slice(11, 16)}`,

      buildingNumber: session.room.buildingNumber,
      roomNumber: session.room.roomNumber,

      examType: item.examType,

      course: item.offeredCourse.course,
      discipline: item.offeredCourse.discipline,
    })),
  );
};

export const examScheduleServices = {
  createExamSchedule,
  publishExamSchedule,
  getMyExamRoutine,
};
