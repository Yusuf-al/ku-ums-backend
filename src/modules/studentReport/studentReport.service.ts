import {
  AssessmentSection,
  NotificationType,
  Prisma,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { isSectionExempt } from "../../utils/assessmentSection";
import {
  buildPaginationMeta,
  calculatePagination,
} from "../../utils/paginationHelper";
import {
  ACTIVE_REGISTRATION_STATUSES,
  ACTIVE_TERM_STATUSES,
  lockTerm,
} from "../../utils/termLifecycle";
import {
  announceNotifications,
  notifyStudentAlert,
} from "../notification/notification.events";
import {
  filterStudents,
  getFilterOptions,
} from "../resultReview/resultReview.filter";
import {
  INotifyStudent,
  IReportCourse,
  IReportStudent,
  IStudentReport,
  IStudentReportQuery,
} from "./studentReport.interface";
import {
  byUrgency,
  countByTab,
  filterByTab,
  summarize,
  toAssessment,
  toAttendance,
} from "./studentReport.rules";

const DEFAULT_LIMIT = 20;

/** Completing a term makes it no longer current, which also empties the report */
export const activeTerm = {
  isCurrent: true,
  completedAt: null,
  status: { in: ACTIVE_TERM_STATUSES },
} satisfies Prisma.AcademicTermWhereInput;

/** The registered students of one discipline in one term */
const registeredIn = (disciplineId: string, termId: string) =>
  ({
    academicTermId: termId,
    status: { in: ACTIVE_REGISTRATION_STATUSES },
    student: { disciplineId },
  }) satisfies Prisma.StudentTermRegistrationWhereInput;

/** Key of one student in one course */
const keyOf = (studentId: string, offeredCourseId: string) =>
  `${studentId}:${offeredCourseId}`;

/** Counted by the database: a term has tens of thousands of attendance rows */
const countAttendance = async (termId: string, disciplineId: string) => {
  const rows = await prisma.$queryRaw<
    {
      studentId: string;
      offeredCourseId: string;
      attended: number;
      total: number;
    }[]
  >`
    SELECT a."studentId", cs."offeredCourseId",
      (COUNT(*) FILTER (WHERE a."status" = 'PRESENT'))::int AS "attended",
      COUNT(*)::int AS "total"
    FROM "student_attendances" a
    JOIN "class_sessions" s ON s."id" = a."classSessionId"
    JOIN "class_schedules" cs ON cs."id" = s."classScheduleId"
    JOIN "offered_courses" o ON o."id" = cs."offeredCourseId"
    JOIN "students" st ON st."id" = a."studentId"
    WHERE o."termId" = ${termId}
      AND st."disciplineId" = ${disciplineId}
      AND a."status" IN ('PRESENT', 'ABSENT')
    GROUP BY a."studentId", cs."offeredCourseId"`;

  return new Map(
    rows.map((row) => [keyOf(row.studentId, row.offeredCourseId), row]),
  );
};

/** When staff last sent each student a reminder in this term, by user id */
const getLastAlerts = async (termId: string, userIds: string[]) => {
  const alerts = await prisma.notification.groupBy({
    by: ["userId"],
    where: {
      entityId: termId,
      type: NotificationType.STUDENT_ALERT,
      userId: { in: userIds },
    },
    _max: { createdAt: true },
  });
  return new Map(alerts.map((a) => [a.userId, a._max.createdAt]));
};

const loadStudents = async (termId: string, disciplineId: string) => {
  const registrations = await prisma.studentTermRegistration.findMany({
    where: registeredIn(disciplineId, termId),
    select: {
      academicYear: true,
      academicRegTerm: true,
      student: {
        select: {
          id: true,
          userId: true,
          studentId: true,
          admissionSession: true,
          user: { select: { name: true, profileImage: true } },
        },
      },
      courses: {
        select: {
          offeredCourseId: true,
          offeredCourse: {
            select: { course: { select: { courseCode: true, title: true } } },
          },
        },
      },
    },
  });

  const offeredCourseIds = [
    ...new Set(
      registrations.flatMap((r) => r.courses.map((c) => c.offeredCourseId)),
    ),
  ];

  const [attendance, components, results] = await Promise.all([
    countAttendance(termId, disciplineId),
    prisma.courseAssessmentComponent.findMany({
      where: { offeredCourseId: { in: offeredCourseIds } },
      select: {
        id: true,
        offeredCourseId: true,
        name: true,
        type: true,
        section: true,
        maxMarks: true,
        displayOrder: true,
      },
    }),
    prisma.studentCourseResult.findMany({
      where: { offeredCourseId: { in: offeredCourseIds } },
      select: {
        offeredCourseId: true,
        attendanceMarksOverride: true,
        enrollment: { select: { studentId: true } },
        assessmentMarks: {
          select: { assessmentComponentId: true, marksObtained: true },
        },
      },
    }),
  ]);

  // Midterms, for example, are not part of the 30 marks
  const sectional = components.filter((c) => !isSectionExempt(c.type));
  const componentsOf = new Map<string, typeof sectional>();
  for (const component of sectional) {
    const ofCourse = componentsOf.get(component.offeredCourseId) ?? [];
    componentsOf.set(component.offeredCourseId, [...ofCourse, component]);
  }

  const markedIds = new Set(
    results.flatMap((r) =>
      r.assessmentMarks
        .filter((m) => m.marksObtained !== null)
        .map((m) => m.assessmentComponentId),
    ),
  );
  const resultOf = new Map(
    results.map((r) => [
      keyOf(r.enrollment.studentId, r.offeredCourseId ?? ""),
      r,
    ]),
  );

  return registrations.map(
    ({ student, academicYear, academicRegTerm, courses }) => ({
      id: student.id,
      userId: student.userId,
      studentId: student.studentId,
      name: student.user.name,
      profileImage: student.user.profileImage,
      academicYear,
      academicTerm: academicRegTerm,
      admissionSession: student.admissionSession,
      courses: courses
        .map(({ offeredCourseId, offeredCourse }): IReportCourse => {
          const key = keyOf(student.id, offeredCourseId);
          const counted = attendance.get(key);
          const result = resultOf.get(key);
          const ofCourse = componentsOf.get(offeredCourseId) ?? [];

          return {
            offeredCourseId,
            ...offeredCourse.course,
            attendance: toAttendance(
              counted?.attended ?? 0,
              counted?.total ?? 0,
              result?.attendanceMarksOverride?.toNumber() ?? null,
            ),
            assessment: toAssessment(
              ofCourse,
              new Map(
                result?.assessmentMarks.map((m) => [
                  m.assessmentComponentId,
                  m.marksObtained,
                ]),
              ),
              new Set(
                ofCourse
                  .filter((c) => markedIds.has(c.id))
                  .map((c) => c.section)
                  .filter((s): s is AssessmentSection => s !== null),
              ),
            ),
          };
        })
        .sort((a, b) => a.courseCode.localeCompare(b.courseCode)),
    }),
  );
};

/** STAFF: how the students of the discipline are doing in the current term */
const getStudentReport = async (
  disciplineId: string,
  query: IStudentReportQuery,
): Promise<IStudentReport> => {
  const { page, limit, skip } = calculatePagination({
    ...query,
    limit: query.limit ?? DEFAULT_LIMIT,
  });
  const term = await prisma.academicTerm.findFirst({
    where: activeTerm,
    select: { id: true, name: true, academicSession: true },
  });

  const all = term ? await loadStudents(term.id, disciplineId) : [];
  const filterOptions = getFilterOptions(all);

  // Searching or filtering for a course judges the students by that course only
  const filtered = filterStudents(all, query, filterOptions).map(
    ({ matchedCourseCodes, ...student }) => ({
      ...student,
      lastNotifiedAt: null,
      ...summarize(
        matchedCourseCodes.length
          ? student.courses.filter((course) =>
              matchedCourseCodes.includes(course.courseCode),
            )
          : student.courses,
      ),
    }),
  );

  const students = filterByTab(filtered, query.status).sort(byUrgency);
  const onPage = students.slice(skip, skip + limit);
  const lastAlerts = term
    ? await getLastAlerts(
        term.id,
        onPage.map((student) => student.userId),
      )
    : new Map<string, Date | null>();

  return {
    term,
    statusCounts: countByTab(filtered),
    filterOptions,
    students: onPage.map(({ userId, ...student }): IReportStudent => ({
      ...student,
      lastNotifiedAt: lastAlerts.get(userId) ?? null,
    })),
    meta: buildPaginationMeta(students.length, { page, limit }),
  };
};

/** STAFF: ask one student of the discipline to improve */
const notifyStudent = async (
  disciplineId: string,
  studentId: string,
  payload: INotifyStudent,
) => {
  const current = await prisma.academicTerm.findFirst({
    where: activeTerm,
    select: { id: true },
  });
  if (!current) throw AppError.conflict("There is no active academic term");

  const userIds = await prisma.$transaction(async (tx) => {
    // Completing the term deletes these notifications, so it has to wait for us
    const term = await lockTerm(tx, current.id, "SHARE");
    if (!term.isCurrent || term.completedAt) {
      throw AppError.conflict(`${term.name} is not active anymore`);
    }

    // The same answer for "does not exist" and "another discipline"
    const registration = await tx.studentTermRegistration.findFirst({
      where: { studentId, ...registeredIn(disciplineId, term.id) },
      select: { id: true },
    });
    if (!registration) {
      throw AppError.notFound(
        "This student is not registered in your discipline in the current term",
      );
    }

    const notified = await notifyStudentAlert(tx, term.id, studentId, payload);
    if (!notified.length) {
      throw AppError.conflict(
        "This student's account is not active, so they cannot be notified",
      );
    }
    return notified;
  });

  await announceNotifications(userIds);
  return { studentId };
};

export const studentReportService = { getStudentReport, notifyStudent };
