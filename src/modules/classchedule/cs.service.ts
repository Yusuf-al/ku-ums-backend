import {
  OfferedCourseStatus,
  Prisma,
  RoomStatus,
  WeekDay,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import {
  isTimeOverlapping,
  validateScheduleTime,
} from "../../utils/convertTime";
import { assertInScope, DisciplineScope } from "../../utils/disciplineScope";
import { lockOfferedCourseTerm } from "../../utils/termLifecycle";
import { IClassSchedule } from "./cs.interface";
import { IMultipleClassSchedule, IUpdateClassSchedule } from "./cs.validation";

const createClassSchedule = async (
  payload: IClassSchedule,
  scope: DisciplineScope,
) => {
  const { offeredCourseId, classroomId, day, startTime, endTime, isActive } =
    payload;

  // 1. Validate time
  const { start, end } = validateScheduleTime(startTime, endTime);

  // 2. Check offered course
  const offeredCourse = await prisma.offeredCourse.findUnique({
    where: { id: offeredCourseId },
    select: {
      id: true,
      status: true,
      disciplineId: true,
      instructorIds: true,
    },
  });

  if (!offeredCourse) {
    throw AppError.notFound("Offered course not found");
  }
  assertInScope(scope, offeredCourse.disciplineId, "class schedules");

  if (
    offeredCourse.status === OfferedCourseStatus.CANCELLED ||
    offeredCourse.status === OfferedCourseStatus.COMPLETED
  ) {
    throw AppError.badRequest(
      `Cannot schedule a ${offeredCourse.status.toLowerCase()} course`,
    );
  }

  // 3. Check classroom
  const classroom = await prisma.classroom.findUnique({
    where: { id: classroomId },
    select: {
      id: true,
      roomNo: true,
      status: true,
    },
  });

  if (!classroom) {
    throw AppError.notFound("Classroom not found");
  }

  if (classroom.status !== RoomStatus.AVAILABLE) {
    throw AppError.badRequest(`Room ${classroom.roomNo} is not available`);
  }

  // 4. Start transaction
  try {
    return await prisma.$transaction(
      async (tx) => {
        await lockOfferedCourseTerm(tx, offeredCourseId, "SCHEDULE_CLASS");

        // Get all active schedules for this day
        const existingSchedules = await tx.classSchedule.findMany({
          where: {
            day: day as WeekDay,
            isActive: true,
          },
          select: {
            id: true,
            offeredCourseId: true,
            classroomId: true,
            startTime: true,
            endTime: true,
            offeredCourse: {
              select: {
                instructorIds: true,
                course: {
                  select: {
                    courseCode: true,
                  },
                },
              },
            },
          },
        });

        // ============================================
        // CHECK 1: CLASSROOM CONFLICT
        // ============================================

        const roomConflict = existingSchedules.find(
          (schedule) =>
            schedule.classroomId === classroomId &&
            isTimeOverlapping(schedule.startTime, schedule.endTime, start, end),
        );

        if (roomConflict) {
          throw AppError.conflict(
            `Room ${classroom.roomNo} is already booked on ${day} ` +
              `${roomConflict.startTime}-${roomConflict.endTime} ` +
              `for ${roomConflict.offeredCourse.course.courseCode}`,
          );
        }

        // ============================================
        // CHECK 2: SAME COURSE ON SAME DAY
        // ============================================

        const courseConflict = existingSchedules.find(
          (schedule) => schedule.offeredCourseId === offeredCourseId,
        );

        if (courseConflict) {
          throw AppError.conflict(
            `This course already has a class on ${day} ` +
              `(${courseConflict.startTime}-${courseConflict.endTime})`,
          );
        }

        // ============================================
        // CHECK 3: INSTRUCTOR CONFLICT
        // ============================================

        const instructorConflict = existingSchedules.find((schedule) => {
          // Ignore the same course
          if (schedule.offeredCourseId === offeredCourseId) {
            return false;
          }

          // Check whether both courses share an instructor
          const hasCommonInstructor = schedule.offeredCourse.instructorIds.some(
            (instructorId) =>
              offeredCourse.instructorIds.includes(instructorId),
          );

          if (!hasCommonInstructor) {
            return false;
          }

          // Check time overlap
          return isTimeOverlapping(
            schedule.startTime,
            schedule.endTime,
            start,
            end,
          );
        });

        if (instructorConflict) {
          throw AppError.conflict(
            `An instructor is already teaching ` +
              `${instructorConflict.offeredCourse.course.courseCode} on ${day} ` +
              `${instructorConflict.startTime}-${instructorConflict.endTime}`,
          );
        }

        // ============================================
        // CREATE CLASS SCHEDULE
        // ============================================

        const schedule = await tx.classSchedule.create({
          data: {
            offeredCourseId,
            classroomId,
            day: day as WeekDay,
            startTime: startTime.trim().toUpperCase(),
            endTime: endTime.trim().toUpperCase(),
            ...(isActive !== undefined && { isActive }),
          },
          include: {
            classroom: {
              select: {
                id: true,
                roomNo: true,
                title: true,
                academicBuilding: {
                  select: {
                    name: true,
                    code: true,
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
                  },
                },
              },
            },
          },
        });

        return schedule;
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  } catch (error) {
    // Handle concurrent booking conflicts
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      throw AppError.conflict(
        "This time slot was just taken. Please try again",
      );
    }

    throw error;
  }
};

const createMultipleClassSchedules = async (
  payload: IMultipleClassSchedule,
  scope: DisciplineScope,
) => {
  const { offeredCourseId, schedules, isActive } = payload;

  // 1. Validate each item's times
  const entries = schedules.map((item) => {
    const { start, end } = validateScheduleTime(item.startTime, item.endTime);

    return {
      day: item.day as WeekDay,
      classroomId: item.classroomId,
      startTime: item.startTime.trim().toUpperCase(),
      endTime: item.endTime.trim().toUpperCase(),
      start,
      end,
    };
  });

  // 2. A course can have only one class per day
  const seenDays = new Set<string>();
  for (const entry of entries) {
    if (seenDays.has(entry.day)) {
      throw AppError.conflict(`${entry.day} is used more than once`);
    }
    seenDays.add(entry.day);
  }

  // 3. Offered course
  const offeredCourse = await prisma.offeredCourse.findUnique({
    where: { id: offeredCourseId },
    select: { id: true, status: true, disciplineId: true, instructorIds: true },
  });
  if (!offeredCourse) throw AppError.notFound("Offered course not found");
  assertInScope(scope, offeredCourse.disciplineId, "class schedules");

  if (
    offeredCourse.status === OfferedCourseStatus.CANCELLED ||
    offeredCourse.status === OfferedCourseStatus.COMPLETED
  ) {
    throw AppError.badRequest(
      `Cannot schedule a ${offeredCourse.status.toLowerCase()} course`,
    );
  }

  // 4. Classrooms
  const classroomIds = [...new Set(entries.map((e) => e.classroomId))];
  const classrooms = await prisma.classroom.findMany({
    where: { id: { in: classroomIds } },
    select: { id: true, roomNo: true, status: true },
  });

  const roomMap = new Map(classrooms.map((c) => [c.id, c]));
  for (const id of classroomIds) {
    const room = roomMap.get(id);
    if (!room) throw AppError.notFound("Classroom not found");
    if (room.status !== RoomStatus.AVAILABLE) {
      throw AppError.badRequest(`Room ${room.roomNo} is not available`);
    }
  }

  // 5. Check conflicts and create everything in one transaction
  try {
    return await prisma.$transaction(
      async (tx) => {
        await lockOfferedCourseTerm(tx, offeredCourseId, "SCHEDULE_CLASS");

        const existingSchedules = await tx.classSchedule.findMany({
          where: { day: { in: [...seenDays] as WeekDay[] }, isActive: true },
          select: {
            offeredCourseId: true,
            classroomId: true,
            day: true,
            startTime: true,
            endTime: true,
            offeredCourse: {
              select: {
                instructorIds: true,
                course: { select: { courseCode: true } },
              },
            },
          },
        });

        for (const entry of entries) {
          const sameDay = existingSchedules.filter((s) => s.day === entry.day);
          const room = roomMap.get(entry.classroomId)!;

          const roomConflict = sameDay.find(
            (s) =>
              s.classroomId === entry.classroomId &&
              isTimeOverlapping(s.startTime, s.endTime, entry.start, entry.end),
          );
          if (roomConflict) {
            throw AppError.conflict(
              `Room ${room.roomNo} is already booked on ${entry.day} ` +
                `${roomConflict.startTime}-${roomConflict.endTime} ` +
                `for ${roomConflict.offeredCourse.course.courseCode}`,
            );
          }

          const courseConflict = sameDay.find(
            (s) => s.offeredCourseId === offeredCourseId,
          );
          if (courseConflict) {
            throw AppError.conflict(
              `This course already has a class on ${entry.day} ` +
                `(${courseConflict.startTime}-${courseConflict.endTime})`,
            );
          }

          const instructorConflict = sameDay.find(
            (s) =>
              s.offeredCourseId !== offeredCourseId &&
              s.offeredCourse.instructorIds.some((id) =>
                offeredCourse.instructorIds.includes(id),
              ) &&
              isTimeOverlapping(s.startTime, s.endTime, entry.start, entry.end),
          );
          if (instructorConflict) {
            throw AppError.conflict(
              `An instructor is already teaching ` +
                `${instructorConflict.offeredCourse.course.courseCode} on ${entry.day} ` +
                `${instructorConflict.startTime}-${instructorConflict.endTime}`,
            );
          }
        }

        const created = [];
        for (const entry of entries) {
          created.push(
            await tx.classSchedule.create({
              data: {
                offeredCourseId,
                classroomId: entry.classroomId,
                day: entry.day,
                startTime: entry.startTime,
                endTime: entry.endTime,
                ...(isActive !== undefined && { isActive }),
              },
              include: {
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
              },
            }),
          );
        }

        return created;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      throw AppError.conflict(
        "This time slot was just taken. Please try again",
      );
    }
    throw error;
  }
};

const getAllCourseSchedule = async () => {
  // Get class schedules for all registered courses
  const courseClassSchedules = await prisma.classSchedule.findMany({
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

  return ClassSchedules;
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

  if (!registeredTerm) {
    throw AppError.notFound("Registration not found");
  }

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

  return courseClassSchedules;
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

  return courseClassSchedules;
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
          status: true,
          disciplineId: true,
          instructorIds: true,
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

  if (
    offeredCourse.status === OfferedCourseStatus.CANCELLED ||
    offeredCourse.status === OfferedCourseStatus.COMPLETED
  ) {
    throw AppError.badRequest(
      `Cannot update a schedule of a ${offeredCourse.status.toLowerCase()} course`,
    );
  }

  // 3. Merge new values with stored ones, then validate time
  const day = (payload.day ?? existing.day) as WeekDay;
  const classroomId = payload.classroomId ?? existing.classroomId;
  const startTime = (payload.startTime ?? existing.startTime)
    .trim()
    .toUpperCase();
  const endTime = (payload.endTime ?? existing.endTime).trim().toUpperCase();

  const { start, end } = validateScheduleTime(startTime, endTime);

  // 4. Check classroom
  const classroom = await prisma.classroom.findUnique({
    where: { id: classroomId },
    select: { id: true, roomNo: true, status: true },
  });

  if (!classroom) {
    throw AppError.notFound("Classroom not found");
  }

  if (classroom.status !== RoomStatus.AVAILABLE) {
    throw AppError.badRequest(`Room ${classroom.roomNo} is not available`);
  }

  // 5. Start transaction
  try {
    return await prisma.$transaction(
      async (tx) => {
        await lockOfferedCourseTerm(
          tx,
          existing.offeredCourseId,
          "SCHEDULE_CLASS",
        );

        // Active schedules on the (possibly new) day, excluding this one
        const existingSchedules = await tx.classSchedule.findMany({
          where: {
            day,
            isActive: true,
            id: { not: classScheduleId },
          },
          select: {
            id: true,
            offeredCourseId: true,
            classroomId: true,
            startTime: true,
            endTime: true,
            offeredCourse: {
              select: {
                instructorIds: true,
                course: { select: { courseCode: true } },
              },
            },
          },
        });

        if (existing.isActive) {
          // CHECK 1: CLASSROOM CONFLICT
          const roomConflict = existingSchedules.find(
            (s) =>
              s.classroomId === classroomId &&
              isTimeOverlapping(s.startTime, s.endTime, start, end),
          );

          if (roomConflict) {
            throw AppError.conflict(
              `Room ${classroom.roomNo} is already booked on ${day} ` +
                `${roomConflict.startTime}-${roomConflict.endTime} ` +
                `for ${roomConflict.offeredCourse.course.courseCode}`,
            );
          }

          // CHECK 2: SAME COURSE ON SAME DAY (matters when the day changes)
          const courseConflict = existingSchedules.find(
            (s) => s.offeredCourseId === existing.offeredCourseId,
          );

          if (courseConflict) {
            throw AppError.conflict(
              `This course already has a class on ${day} ` +
                `(${courseConflict.startTime}-${courseConflict.endTime})`,
            );
          }

          // CHECK 3: INSTRUCTOR CONFLICT
          const instructorConflict = existingSchedules.find((s) => {
            if (s.offeredCourseId === existing.offeredCourseId) return false;

            const hasCommonInstructor = s.offeredCourse.instructorIds.some(
              (id) => offeredCourse.instructorIds.includes(id),
            );
            if (!hasCommonInstructor) return false;

            return isTimeOverlapping(s.startTime, s.endTime, start, end);
          });

          if (instructorConflict) {
            throw AppError.conflict(
              `An instructor is already teaching ` +
                `${instructorConflict.offeredCourse.course.courseCode} on ${day} ` +
                `${instructorConflict.startTime}-${instructorConflict.endTime}`,
            );
          }
        }

        // UPDATE CLASS SCHEDULE
        return tx.classSchedule.update({
          where: { id: classScheduleId },
          data: { day, classroomId, startTime, endTime },
          include: {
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
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2034"
    ) {
      throw AppError.conflict(
        "This time slot was just taken. Please try again",
      );
    }

    throw error;
  }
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

  await prisma.$transaction(async (tx) => {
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
  createMultipleClassSchedules,
  getStudentRegisteredCourseSchedule,
  getTeacherAssignedCourseSchedule,
  getAllCourseSchedule,
  getClassScheduleById,
  updateClassSchedule,
  deleteClassSchedule,
};
