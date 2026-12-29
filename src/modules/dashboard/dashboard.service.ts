import {
  BusDeviceStatus,
  DisciplineResultStatus,
  OrganizationStatus,
  ProfileChangeRequestStatus,
  TermRegistrationStatus,
  UserRole,
  UserStatus,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { getActor, waitingFor } from "../announcement/announcement.access";
import { IReviewer } from "../resultReview/resultReview.interface";
import {
  getDisciplineProgress,
  resultReviewService,
} from "../resultReview/resultReview.service";
import {
  activeTerm,
  studentReportService,
} from "../studentReport/studentReport.service";
import { IStaffDashboard, ISuperAdminDashboard } from "./dashboard.interface";

/** The line chart shows at most this many terms */
const GPA_TERMS = 8;

/** The same people as in the student and teacher lists */
const activeUser = { user: { is: { status: UserStatus.ACTIVE } } };

const getActiveTerm = () =>
  prisma.academicTerm.findFirst({
    where: activeTerm,
    select: {
      id: true,
      name: true,
      academicSession: true,
      resultsPublishedAt: true,
    },
  });

type ActiveTerm = NonNullable<Awaited<ReturnType<typeof getActiveTerm>>>;

const toTerm = (term: ActiveTerm | null) =>
  term && {
    id: term.id,
    name: term.name,
    academicSession: term.academicSession,
  };

const countOfferedCourses = (termId?: string, disciplineId?: string) =>
  termId
    ? prisma.offeredCourse.count({
        where: {
          termId,
          status: { not: "CANCELLED" },
          ...(disciplineId && { disciplineId }),
        },
      })
    : 0;

// ---------- Staff ----------

const countResultsToReview = async (
  term: ActiveTerm | null,
  staff: IReviewer,
) => {
  if (!term || term.resultsPublishedAt) return 0;
  const { summary } = await resultReviewService.getDisciplineReview(
    staff,
    term.id,
  );
  return summary.READY;
};

const getStaffDashboard = async (
  userId: string,
  disciplineId: string,
): Promise<IStaffDashboard> => {
  const term = await getActiveTerm();
  const ofDiscipline = { disciplineId, ...activeUser };

  const [
    discipline,
    teachers,
    students,
    offeredCourses,
    pendingRegistrations,
    openChangeRequests,
    resultsToReview,
    report,
  ] = await Promise.all([
    prisma.discipline.findUnique({
      where: { id: disciplineId },
      select: { name: true },
    }),
    prisma.teacher.count({ where: ofDiscipline }),
    prisma.student.count({ where: ofDiscipline }),
    countOfferedCourses(term?.id, disciplineId),
    prisma.studentTermRegistration.count({
      where: {
        status: TermRegistrationStatus.PENDING,
        student: { disciplineId },
      },
    }),
    // Approved = the owner still waits for staff to make the change
    prisma.profileChangeRequest.count({
      where: {
        status: {
          in: [
            ProfileChangeRequestStatus.PENDING,
            ProfileChangeRequestStatus.APPROVED,
          ],
        },
        user: {
          OR: [{ student: { disciplineId } }, { teacher: { disciplineId } }],
        },
      },
    }),
    countResultsToReview(term, { userId, role: UserRole.STAFF, disciplineId }),
    // The same numbers as on the Attendance Reports page
    studentReportService.getStudentReport(disciplineId, { limit: "1" }),
  ]);
  if (!discipline) throw AppError.notFound("Discipline not found");

  const { AT_RISK, WATCH, ON_TRACK, NO_DATA, LOW_ATTENDANCE } =
    report.statusCounts;

  return {
    discipline,
    term: toTerm(term),
    totals: { teachers, students, offeredCourses, pendingRegistrations },
    attention: {
      lowAttendance: LOW_ATTENDANCE,
      openChangeRequests,
      resultsToReview,
    },
    studentStatus: { AT_RISK, WATCH, ON_TRACK, NO_DATA },
  };
};

// ---------- Super admin ----------

const getStudentsByDiscipline = async () => {
  const disciplines = await prisma.discipline.findMany({
    where: { status: OrganizationStatus.ACTIVE },
    select: {
      id: true,
      name: true,
      _count: { select: { students: { where: activeUser } } },
    },
  });

  return disciplines
    .map(({ _count, ...discipline }) => ({
      ...discipline,
      students: _count.students,
    }))
    .sort((a, b) => b.students - a.students || a.name.localeCompare(b.name));
};

const getRegistrations = async (termId?: string) => {
  const counts = { PENDING: 0, APPROVED: 0, REJECTED: 0 };
  if (!termId) return counts;

  const groups = await prisma.studentTermRegistration.groupBy({
    by: ["status"],
    where: { academicTermId: termId },
    _count: { _all: true },
  });
  for (const { status, _count } of groups) {
    if (status in counts) counts[status as keyof typeof counts] = _count._all;
  }
  return counts;
};

/** Counted by the database: a term has tens of thousands of attendance rows */
const getAttendanceByDiscipline = async (termId?: string) => {
  if (!termId) return [];

  return prisma.$queryRaw<ISuperAdminDashboard["attendanceByDiscipline"]>`
    SELECT d."id", d."name",
      ROUND(100.0 * COUNT(*) FILTER (WHERE a."status" = 'PRESENT') / COUNT(*), 1)::float8
        AS "percentage"
    FROM "student_attendances" a
    JOIN "class_sessions" s ON s."id" = a."classSessionId"
    JOIN "class_schedules" cs ON cs."id" = s."classScheduleId"
    JOIN "offered_courses" o ON o."id" = cs."offeredCourseId"
    JOIN "students" st ON st."id" = a."studentId"
    JOIN "disciplines" d ON d."id" = st."disciplineId"
    WHERE o."termId" = ${termId}
      AND a."status" IN ('PRESENT', 'ABSENT')
    GROUP BY d."id", d."name"
    ORDER BY "percentage" DESC, d."name"`;
};

/** From published results, which stay when a term is completed */
const getGpaByTerm = async () => {
  const groups = await prisma.studentTermEnrollment.groupBy({
    by: ["termId"],
    where: { resultPublishedAt: { not: null }, termGpa: { not: null } },
    _avg: { termGpa: true },
    _count: { _all: true },
  });
  const terms = await prisma.academicTerm.findMany({
    where: { id: { in: groups.map((group) => group.termId) } },
    orderBy: { startDate: "desc" },
    take: GPA_TERMS,
    select: { id: true, name: true, academicSession: true },
  });
  const groupOf = new Map(groups.map((group) => [group.termId, group]));

  return terms.reverse().map(({ id, name, academicSession }) => {
    const group = groupOf.get(id);
    return {
      termId: id,
      name,
      academicSession,
      averageGpa: Number(group?._avg.termGpa?.toDecimalPlaces(2) ?? 0),
      students: group?._count._all ?? 0,
    };
  });
};

const getResultSubmissions = async (term: ActiveTerm | null) => {
  if (!term || term.resultsPublishedAt) return { waiting: 0, total: 0 };

  const disciplines = await getDisciplineProgress(prisma, term.id);
  return {
    waiting: disciplines.filter(
      (d) => d.status !== DisciplineResultStatus.SUBMITTED,
    ).length,
    total: disciplines.length,
  };
};

const getSuperAdminDashboard = async (
  userId: string,
): Promise<ISuperAdminDashboard> => {
  const [term, actor] = await Promise.all([getActiveTerm(), getActor(userId)]);

  const [
    students,
    teachers,
    staff,
    offeredCourses,
    studentsByDiscipline,
    registrations,
    attendanceByDiscipline,
    gpaByTerm,
    announcements,
    resultSubmissions,
    busPhones,
  ] = await Promise.all([
    prisma.student.count({ where: activeUser }),
    prisma.teacher.count({ where: activeUser }),
    prisma.staffProfile.count({ where: activeUser }),
    countOfferedCourses(term?.id),
    getStudentsByDiscipline(),
    getRegistrations(term?.id),
    getAttendanceByDiscipline(term?.id),
    getGpaByTerm(),
    // The same announcements as on the Approvals tab
    prisma.announcement.count({ where: waitingFor(actor) }),
    getResultSubmissions(term),
    prisma.bus.count({
      where: { deviceStatus: BusDeviceStatus.PENDING_APPROVAL },
    }),
  ]);

  return {
    term: toTerm(term),
    totals: { students, teachers, staff, offeredCourses },
    studentsByDiscipline,
    registrations,
    attendanceByDiscipline,
    gpaByTerm,
    waiting: { announcements, resultSubmissions, busPhones },
  };
};

export const dashboardService = { getStaffDashboard, getSuperAdminDashboard };
