import {
  AttendanceSource,
  AttendanceStatus,
  Prisma,
  ProfileStatus,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { toTimeColumn } from "../../utils/convertTime";
import { getToday } from "../../utils/getToday";
import {
  AttendanceMarkScale,
  calculateAttendanceMarks,
  DEFAULT_ATTENDANCE_MARK_SCALE,
} from "../../utils/resultCalculate";
import { lockCourseLists, ON_COURSE_LIST } from "../../utils/termLifecycle";
import { MarkAttendancePayload } from "./attendence.interface";

const ALREADY_MARKED_MESSAGE =
  "Attendance for this class has already been marked today";

const BLOCKED_REMARK = "Student is blocked";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

// Bad input is a 400, not a 404 (was AppError.notFound)
const validatePayload = (payload: MarkAttendancePayload) => {
  if (!payload?.offeredCourseId) {
    throw AppError.badRequest("offeredCourseId is required");
  }
  if (!Array.isArray(payload.attendances) || payload.attendances.length === 0) {
    throw AppError.badRequest("attendances must be a non-empty array");
  }

  const validStatuses = Object.values(AttendanceStatus) as string[];
  const seen = new Set<string>();

  for (const item of payload.attendances) {
    if (!item.studentId)
      throw AppError.badRequest("Every attendance needs a studentId");

    if (
      !validStatuses.includes(item.status) ||
      item.status === AttendanceStatus.NOT_MARKED
    ) {
      throw AppError.badRequest(
        `Invalid status "${item.status}" for student ${item.studentId}. Allowed: ${validStatuses
          .filter((s) => s !== AttendanceStatus.NOT_MARKED)
          .join(", ")}`,
      );
    }
    if (item.remarks && item.remarks.length > 500) {
      throw AppError.badRequest(
        `Remarks too long (max 500) for student ${item.studentId}`,
      );
    }
    if (seen.has(item.studentId)) {
      throw AppError.badRequest(
        `Duplicate studentId in payload: ${item.studentId}`,
      );
    }
    seen.add(item.studentId);
  }
};

/** Students on the course list, and whether each of them is blocked */
const getCourseStudents = async (
  tx: Prisma.TransactionClient,
  offeredCourseId: string,
): Promise<Map<string, { isBlocked: boolean }>> => {
  const rows = await tx.studentTermRegistrationCourse.findMany({
    where: { offeredCourseId, ...ON_COURSE_LIST },
    select: {
      registration: {
        select: { studentId: true, student: { select: { status: true } } },
      },
    },
  });
  return new Map(
    rows.map(({ registration }) => [
      registration.studentId,
      { isBlocked: registration.student.status === ProfileStatus.BLOCKED },
    ]),
  );
};

/**
 * The payload must contain EVERY registered student, and nobody else: attendance
 * can only be submitted once per class, so a missing student could never be marked
 * afterwards. Blocked students are absent, whatever the payload says.
 */
const resolveAttendances = (
  attendances: MarkAttendancePayload["attendances"],
  students: Map<string, { isBlocked: boolean }>,
): MarkAttendancePayload["attendances"] => {
  const notRegistered = attendances.filter((a) => !students.has(a.studentId));
  if (notRegistered.length > 0) {
    throw AppError.badRequest(
      `${notRegistered.length} student(s) are no longer registered for this course. Check the updated list and submit again.`,
    );
  }

  const payloadIds = new Set(attendances.map((a) => a.studentId));
  const blockedIds = [...students]
    .filter(([, student]) => student.isBlocked)
    .map(([id]) => id);

  const missing = [...students].filter(
    ([id, student]) => !student.isBlocked && !payloadIds.has(id),
  );
  if (missing.length > 0) {
    throw AppError.badRequest(
      `Attendance is missing for ${missing.length} registered student(s). Mark every student before submitting.`,
    );
  }

  return [
    ...attendances.filter((a) => !students.get(a.studentId)?.isBlocked),
    ...blockedIds.map((studentId) => ({
      studentId,
      status: AttendanceStatus.ABSENT,
      remarks: BLOCKED_REMARK,
    })),
  ];
};

const getTeacher = async (teacherId: string) => {
  const teacher = await prisma.teacher.findFirst({
    where: { id: teacherId },
    select: { id: true },
  });
  if (!teacher) throw AppError.notFound("Only teachers can mark attendance");
  return teacher;
};

/**
 * Classes of a course that take place today: the weekly ones, without those that
 * were cancelled or moved to another date, and the ones that were moved to today.
 */
const getTodaysClasses = async (
  offeredCourseId: string,
  classScheduleId?: string,
) => {
  const { sessionDate, day } = getToday();
  const ofCourse = {
    offeredCourseId,
    isActive: true,
    ...(classScheduleId ? { id: classScheduleId } : {}),
  };

  const [weekly, moved] = await Promise.all([
    prisma.classSchedule.findMany({
      where: { ...ofCourse, day, changes: { none: { date: sessionDate } } },
      select: { id: true, startTime: true, endTime: true },
    }),
    prisma.classChange.findMany({
      where: { newDate: sessionDate, classSchedule: ofCourse },
      select: { classScheduleId: true, newStartTime: true, newEndTime: true },
    }),
  ]);

  return [
    ...weekly,
    ...moved.map((change) => ({
      id: change.classScheduleId,
      startTime: change.newStartTime!,
      endTime: change.newEndTime!,
    })),
  ];
};

const markAttendance = async (
  teacherId: string,
  payload: MarkAttendancePayload,
) => {
  validatePayload(payload);

  const teacher = await getTeacher(teacherId);
  const { offeredCourseId, classScheduleId } = payload;

  // 1. Course must be assigned to this teacher
  //    (uses the join table, the source of truth, instead of instructorIds)
  const offeredCourse = await prisma.offeredCourse.findUnique({
    where: { id: offeredCourseId },
    select: {
      id: true,
      instructors: {
        where: { teacherId: teacher.id },
        select: { id: true },
      },
    },
  });
  if (!offeredCourse) throw AppError.notFound("Offered course not found");
  if (offeredCourse.instructors.length === 0) {
    throw AppError.unauthorized("This course is not assigned to you");
  }

  // 2. Find today's class schedule (one schedule = one time slot)
  const { sessionDate } = getToday();

  const schedules = await getTodaysClasses(offeredCourseId, classScheduleId);

  if (schedules.length === 0) {
    throw AppError.notFound("No active class scheduled for this course today");
  }
  if (schedules.length > 1) {
    throw AppError.badRequest(
      "Multiple classes scheduled today for this course; please provide classScheduleId",
    );
  }
  const schedule = schedules[0];

  if (!schedule) {
    throw AppError.notFound("Schedule not found");
  }

  // 3. Find/create the session and save attendance atomically
  return prisma.$transaction(
    async (tx) => {
      await lockCourseLists(tx, [offeredCourseId], "UPDATE");
      const attendances = resolveAttendances(
        payload.attendances,
        await getCourseStudents(tx, offeredCourseId),
      );

      const now = new Date();

      // A session is unique per (classScheduleId, sessionDate):
      // the same course on the same date but in a different time slot has a
      // different classScheduleId, so it gets its own session and can be marked.
      let session = await tx.classSession.findUnique({
        where: {
          classScheduleId_sessionDate: {
            classScheduleId: schedule.id,
            sessionDate,
          },
        },
      });

      if (session) {
        // Already submitted (or finalized) -> never marked again
        if (session.attendanceSubmittedAt || session.finalizedAt) {
          throw AppError.badRequest(ALREADY_MARKED_MESSAGE);
        }
        if (session.teacherId !== teacher.id) {
          throw AppError.unauthorized(
            "This session belongs to another teacher",
          );
        }
      } else {
        try {
          session = await tx.classSession.create({
            data: {
              classScheduleId: schedule.id,
              teacherId: teacher.id,
              sessionDate,
              startTime: schedule.startTime.trim().toUpperCase(),
              endTime: schedule.endTime.trim().toUpperCase(),
              attendanceStartedAt: now,
            },
          });
        } catch (error) {
          // Two requests created the session at the same moment
          if ((error as { code?: string }).code === "P2002") {
            throw AppError.badRequest(ALREADY_MARKED_MESSAGE);
          }
          throw error;
        }
      }

      // Atomic claim: only ONE request can flip attendanceSubmittedAt from
      // null to a value, even if two submissions arrive at the same time.
      // The loser gets count = 0 and its whole transaction is rolled back.
      const claim = await tx.classSession.updateMany({
        where: {
          id: session.id,
          attendanceSubmittedAt: null,
          finalizedAt: null,
        },
        data: {
          attendanceStartedAt: session.attendanceStartedAt ?? now,
          attendanceSubmittedAt: now,
        },
      });

      if (claim.count === 0) {
        throw AppError.badRequest(ALREADY_MARKED_MESSAGE);
      }

      await Promise.all(
        attendances.map((a) =>
          tx.studentAttendance.upsert({
            where: {
              classSessionId_studentId: {
                classSessionId: session.id,
                studentId: a.studentId,
              },
            },
            create: {
              classSessionId: session.id,
              studentId: a.studentId,
              status: a.status,
              remarks: a.remarks ?? null,
              source: AttendanceSource.TEACHER,
              markedByTeacherId: teacher.id,
              markedAt: now,
            },
            update: {
              status: a.status,
              remarks: a.remarks ?? null,
              source: AttendanceSource.TEACHER,
              markedByTeacherId: teacher.id,
              markedAt: now,
            },
          }),
        ),
      );

      return {
        sessionId: session.id,
        sessionDate: session.sessionDate,
        classScheduleId: schedule.id,
        markedCount: attendances.length,
        summary: attendances.reduce<Record<string, number>>((acc, a) => {
          acc[a.status] = (acc[a.status] ?? 0) + 1;
          return acc;
        }, {}),
      };
    },
    // big classes need more than the default 5 seconds
    { maxWait: 5000, timeout: 20000 },
  );
};

const checkMarkedAttendance = async (
  sessionDate: string,
  teacherId: string,
  courseId: string,
  classScheduleId: string,
) => {
  // 1. Validate teacher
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

  // 2. Validate class schedule and teacher authorization
  const classSchedule = await prisma.classSchedule.findFirst({
    where: {
      id: classScheduleId,
      offeredCourseId: courseId,
      offeredCourse: {
        instructorIds: {
          has: teacherId,
        },
      },
    },
    select: {
      id: true,
      offeredCourseId: true,
    },
  });

  if (!classSchedule) {
    throw AppError.forbidden(
      "You are not authorized for this course or class schedule",
    );
  }

  // 3. Check existing attendance session. There is one per class and date, also
  // when the time was changed afterwards
  const markedAttendanceForDate = await prisma.classSession.findFirst({
    where: {
      classScheduleId,
      sessionDate: new Date(sessionDate),
    },
    select: {
      id: true,
      sessionDate: true,
      startTime: true,
      endTime: true,
      attendances: {
        select: {
          id: true,
          status: true,
          student: {
            select: {
              id: true,
              studentId: true,
            },
          },
        },
      },
    },
  });

  // 4. Attendance not yet marked
  if (!markedAttendanceForDate) {
    return {
      alreadyMarked: false,
      message: "Attendance has not been marked for this session",
      session: null,
      students: [],
    };
  }

  // 5. Return existing attendance details
  return {
    alreadyMarked: true,
    message: "Attendance has already been marked for this session",
    session: {
      id: markedAttendanceForDate.id,
      sessionDate: markedAttendanceForDate.sessionDate,
      startTime: markedAttendanceForDate.startTime,
      endTime: markedAttendanceForDate.endTime,
    },
    students: markedAttendanceForDate.attendances.map((attendance) => ({
      attendanceId: attendance.id,
      status: attendance.status,
      student: attendance.student,
    })),
  };
};

const getStudentDailyAttendance = async (studentId: string) => {
  // Today's date in Dhaka, e.g. "2026-11-16"
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
  }).format(new Date());

  const student = await prisma.student.findUnique({
    where: { id: studentId },
    select: { id: true },
  });
  if (!student) throw AppError.notFound("Student not found");

  const records = await prisma.studentAttendance.findMany({
    where: {
      studentId: student.id,
      classSession: { sessionDate: new Date(`${today}T00:00:00.000Z`) },
    },
    select: {
      status: true,
      classSession: {
        select: {
          sessionDate: true,
          startTime: true,
          endTime: true,
          classSchedule: {
            select: {
              id: true,
              day: true,
              startTime: true,
              endTime: true,
              offeredCourse: {
                select: {
                  id: true,
                  course: { select: { title: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  return records;
};

const getAttendancePercentageOfCourse = async (studentId: string) => {
  // 1. Validate student
  const student = await prisma.student.findUnique({
    where: {
      id: studentId,
    },
    select: {
      id: true,
      studentId: true,
    },
  });

  if (!student) {
    throw AppError.notFound("Student not found");
  }

  // 2. Fetch attendance records
  const attendance = await prisma.studentAttendance.findMany({
    where: {
      studentId: student.id,
      status: {
        in: ["PRESENT", "ABSENT"],
      },
    },
    select: {
      status: true,
      classSession: {
        select: {
          id: true,
          sessionDate: true,
          startTime: true,
          endTime: true,
          classSchedule: {
            select: {
              id: true,
              day: true,
              offeredCourse: {
                select: {
                  id: true,
                  course: {
                    select: {
                      id: true,
                      courseCode: true,
                      title: true,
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

  // 3. Group attendance by course
  const courseAttendanceMap = new Map<
    string,
    {
      courseId: string;
      courseCode: string;
      courseTitle: string;
      totalConductedLectures: number;
      totalPresent: number;
      totalAbsent: number;
    }
  >();

  attendance.forEach((record) => {
    const course = record.classSession.classSchedule.offeredCourse.course;

    const courseId = course.id;

    if (!courseAttendanceMap.has(courseId)) {
      courseAttendanceMap.set(courseId, {
        courseId,
        courseCode: course.courseCode,
        courseTitle: course.title,
        totalConductedLectures: 0,
        totalPresent: 0,
        totalAbsent: 0,
      });
    }

    const courseStats = courseAttendanceMap.get(courseId)!;

    courseStats.totalConductedLectures += 1;

    if (record.status === "PRESENT") {
      courseStats.totalPresent += 1;
    } else if (record.status === "ABSENT") {
      courseStats.totalAbsent += 1;
    }
  });

  // 4. Calculate course-wise percentages
  const courses = Array.from(courseAttendanceMap.values()).map((course) => {
    const attendancePercentage =
      course.totalConductedLectures > 0
        ? Number(
            (
              (course.totalPresent / course.totalConductedLectures) *
              100
            ).toFixed(2),
          )
        : 0;

    return {
      ...course,
      attendancePercentage,
    };
  });

  // 5. Calculate overall attendance
  const totalConductedLectures = courses.reduce(
    (total, course) => total + course.totalConductedLectures,
    0,
  );

  const totalPresent = courses.reduce(
    (total, course) => total + course.totalPresent,
    0,
  );

  const totalAbsent = courses.reduce(
    (total, course) => total + course.totalAbsent,
    0,
  );

  const overallAttendancePercentage =
    totalConductedLectures > 0
      ? Number(((totalPresent / totalConductedLectures) * 100).toFixed(2))
      : 0;

  // 6. Return summary
  return {
    studentId: student.id,
    studentCode: student.studentId,

    overall: {
      totalCourses: courses.length,
      totalConductedLectures,
      totalPresent,
      totalAbsent,
      attendancePercentage: overallAttendancePercentage,
    },

    courses,
  };
};

const getCourseStudentAttendanceAndMarks = async (
  teacherId: string,
  offeredCourseId: string,
  markScale: AttendanceMarkScale = DEFAULT_ATTENDANCE_MARK_SCALE,
) => {
  // 1. Validate offered course
  const offeredCourse = await prisma.offeredCourse.findUnique({
    where: { id: offeredCourseId },
    select: {
      id: true,
      academicTerm: true,
      academicYear: true,
      course: {
        select: { id: true, courseCode: true, title: true },
      },
      term: {
        select: { id: true, name: true },
      },
    },
  });

  if (!offeredCourse) {
    throw AppError.notFound("Offered course not found");
  }

  // 2. Validate teacher is assigned to this offered course
  const assignment = await prisma.offeredCourseInstructor.findFirst({
    where: { offeredCourseId, teacherId },
    select: { id: true },
  });

  if (!assignment) {
    throw AppError.forbidden("You are not assigned to this offered course");
  }

  // 3. Fetch students enrolled (registered) in this offered course
  const registrations = await prisma.studentTermRegistrationCourse.findMany({
    where: { offeredCourseId, ...ON_COURSE_LIST },
    select: {
      registration: {
        select: {
          student: {
            select: {
              id: true,
              studentId: true,
              status: true,
              user: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
      },
    },
  });

  // de-duplicate in case of repeated registration rows
  const studentMap = new Map(
    registrations.map((r) => [
      r.registration.student.id,
      r.registration.student,
    ]),
  );

  // 4. Count PRESENT / ABSENT per student in one grouped query
  const grouped = await prisma.studentAttendance.groupBy({
    by: ["studentId", "status"],
    where: {
      status: { in: ["PRESENT", "ABSENT"] },
      studentId: { in: Array.from(studentMap.keys()) },
      classSession: {
        classSchedule: { offeredCourseId },
      },
    },
    _count: { _all: true },
  });

  const statsMap = new Map<string, { present: number; absent: number }>();

  grouped.forEach((row) => {
    const stats = statsMap.get(row.studentId) ?? { present: 0, absent: 0 };

    if (row.status === "PRESENT") {
      stats.present += row._count._all;
    } else if (row.status === "ABSENT") {
      stats.absent += row._count._all;
    }

    statsMap.set(row.studentId, stats);
  });

  // 5. Build student-wise attendance + marks
  const students = Array.from(studentMap.values())
    .map((student) => {
      const { present = 0, absent = 0 } = statsMap.get(student.id) ?? {};
      const totalConductedLectures = present + absent;

      const rawPercentage =
        totalConductedLectures > 0
          ? (present / totalConductedLectures) * 100
          : 0;

      return {
        studentId: student.id,
        studentCode: student.studentId,
        name: student.user.name,
        isBlocked: student.status === ProfileStatus.BLOCKED,
        totalConductedLectures,
        totalPresent: present,
        totalAbsent: absent,
        attendancePercentage: Number(rawPercentage.toFixed(2)),
        // bracket uses the unrounded value so 84.995% is not bumped up to 85%
        attendanceMarks: calculateAttendanceMarks(rawPercentage, markScale),
      };
    })
    .sort((a, b) => a.studentCode.localeCompare(b.studentCode));

  // 6. Course-level summary
  const totalStudents = students.length;
  const averageAttendancePercentage =
    totalStudents > 0
      ? Number(
          (
            students.reduce((sum, s) => sum + s.attendancePercentage, 0) /
            totalStudents
          ).toFixed(2),
        )
      : 0;

  const maxMarks = Math.max(...markScale.map((b) => b.marks), 0);

  // 7. Return
  return {
    offeredCourse: {
      id: offeredCourse.id,
      courseId: offeredCourse.course.id,
      courseCode: offeredCourse.course.courseCode,
      courseTitle: offeredCourse.course.title,
      academicTerm: offeredCourse.academicTerm,
      academicYear: offeredCourse.academicYear,
      term: offeredCourse.term,
    },

    summary: {
      totalStudents,
      maxAttendanceMarks: maxMarks,
      averageAttendancePercentage,
      studentsWithFullMarks: students.filter(
        (s) => s.attendanceMarks === maxMarks,
      ).length,
      studentsWithZeroMarks: students.filter((s) => s.attendanceMarks === 0)
        .length,
    },

    students,
  };
};

export const getStudentCourseHistory = async (
  teacherId: string,
  offeredCourseId: string,
  studentId: string,
) => {
  const assignment = await prisma.offeredCourseInstructor.findFirst({
    where: { offeredCourseId, teacherId },
    select: { id: true },
  });

  if (!assignment) {
    throw AppError.forbidden("You are not assigned to this offered course");
  }

  const records = await prisma.studentAttendance.findMany({
    where: {
      studentId,
      status: { in: ["PRESENT", "ABSENT"] },
      classSession: { classSchedule: { offeredCourseId } },
    },
    select: {
      status: true,
      classSession: {
        select: {
          id: true,
          sessionDate: true,
          startTime: true,
          endTime: true,
        },
      },
    },
    orderBy: { classSession: { sessionDate: "desc" } },
  });

  return records.map(({ status, classSession }) => ({
    sessionId: classSession.id,
    sessionDate: classSession.sessionDate,
    startTime: classSession.startTime,
    endTime: classSession.endTime,
    status,
  }));
};

export const AttendanceService = {
  markAttendance,
  checkMarkedAttendance,
  getStudentDailyAttendance,
  getAttendancePercentageOfCourse,
  getCourseStudentAttendanceAndMarks,
  getStudentCourseHistory,
};
