import {
  Announcement,
  AnnouncementApproval,
  AnnouncementAuthority,
  AnnouncementScope,
  EmploymentStatus,
  Prisma,
  ProfileStatus,
  UserRole,
  UserStatus,
} from "../../../generated/prisma/client";
import { ENROLLED_REGISTRATION_STATUSES } from "../../utils/examSchedule.constant";
import { activeLeaderWhere } from "../../utils/leadership";

// Who gets a notification. Every function returns user ids.

type Tx = Prisma.TransactionClient;
type Where = Prisma.UserWhereInput;

const findUserIds = async (tx: Tx, where: Where) => {
  const users = await tx.user.findMany({
    where: { AND: [{ status: UserStatus.ACTIVE }, where] },
    select: { id: true },
  });
  return users.map((user) => user.id);
};

export const superAdmins = (tx: Tx) =>
  findUserIds(tx, { role: UserRole.SUPER_ADMIN });

export const disciplineStaff = (tx: Tx, disciplineId: string) =>
  findUserIds(tx, {
    role: UserRole.STAFF,
    staffProfile: {
      disciplineId,
      employmentStatus: {
        notIn: [EmploymentStatus.RESIGNED, EmploymentStatus.TERMINATED],
      },
    },
  });

/**
 * Who decides this step: the same people as waitingFor() in announcement.access,
 * asked the other way round. If a post is vacant, the next one up decides.
 */
export const announcementApprovers = async (
  tx: Tx,
  step: Pick<AnnouncementApproval, "level" | "disciplineId" | "schoolId">,
  authorId: string,
) => {
  const { DISCIPLINE_HEAD, SCHOOL_DEAN } = AnnouncementAuthority;
  const posts: Where[] = [];

  if (step.level === DISCIPLINE_HEAD && step.disciplineId) {
    posts.push({ disciplineAsHead: { id: step.disciplineId } });
  }
  if (
    (step.level === DISCIPLINE_HEAD || step.level === SCHOOL_DEAN) &&
    step.schoolId
  ) {
    posts.push({ schoolAsDean: { id: step.schoolId } });
  }

  for (const post of posts) {
    const leaders = await findUserIds(tx, { AND: [post, activeLeaderWhere] });
    if (leaders.length) return leaders.filter((id) => id !== authorId);
  }
  return (await superAdmins(tx)).filter((id) => id !== authorId);
};

/**
 * Everyone in the target scope: visibleTo() in announcement.access, asked the
 * other way round. The super admin can read all scopes but belongs to none, so
 * only a university announcement notifies them. A head can read the
 * sessions of the discipline, and is not notified of them either.
 */
export const announcementAudience = (
  tx: Tx,
  {
    scope,
    admissionSession,
    disciplineId,
    schoolId,
  }: Pick<
    Announcement,
    "scope" | "admissionSession" | "disciplineId" | "schoolId"
  >,
): Promise<string[]> => {
  if (scope === AnnouncementScope.UNIVERSITY) return findUserIds(tx, {});

  // A missing id would match everyone in Prisma, so it has to match nobody
  if (scope === AnnouncementScope.SCHOOL) {
    if (!schoolId) return Promise.resolve([]);
    return findUserIds(tx, {
      OR: [
        { student: { discipline: { schoolId } } },
        { teacher: { schoolId } },
        { staffProfile: { schoolId } },
        { AND: [{ disciplineAsHead: { schoolId } }, activeLeaderWhere] },
        { AND: [{ schoolAsDean: { id: schoolId } }, activeLeaderWhere] },
      ],
    });
  }

  if (scope === AnnouncementScope.DISCIPLINE) {
    if (!disciplineId) return Promise.resolve([]);
    return findUserIds(tx, {
      OR: [
        { student: { disciplineId } },
        { teacher: { disciplineId } },
        { staffProfile: { disciplineId } },
        {
          AND: [{ disciplineAsHead: { id: disciplineId } }, activeLeaderWhere],
        },
      ],
    });
  }

  if (!admissionSession) return Promise.resolve([]);
  return findUserIds(tx, {
    // No discipline = this session of every discipline
    student: { admissionSession, ...(disciplineId && { disciplineId }) },
  });
};

/** Student ids (not user ids) to user ids */
export const usersOfStudents = (tx: Tx, studentIds: string[]) =>
  findUserIds(tx, { student: { id: { in: studentIds } } });

export const enrolledStudents = (tx: Tx, offeredCourseIds: string[]) =>
  findUserIds(tx, {
    student: {
      termRegistrations: {
        some: {
          status: { in: ENROLLED_REGISTRATION_STATUSES },
          courses: { some: { offeredCourseId: { in: offeredCourseIds } } },
        },
      },
    },
  });

/** Everyone who may still register: termRegistration() accepts the same ones */
export const studentsToRegister = (tx: Tx, termId: string) =>
  findUserIds(tx, {
    student: {
      status: ProfileStatus.ACTIVE,
      termRegistrations: { none: { academicTermId: termId } },
    },
  });

/** Whose results this publication made visible */
export const studentsWithPublishedResults = (
  tx: Tx,
  termId: string,
  publishedAt: Date,
) =>
  findUserIds(tx, {
    student: {
      termEnrollments: { some: { termId, resultPublishedAt: publishedAt } },
    },
  });

/** The teachers of a course, without the one who did it */
export const otherTeachers = (
  tx: Tx,
  offeredCourseId: string,
  teacherId: string,
) =>
  findUserIds(tx, {
    teacher: {
      id: { not: teacherId },
      offeredCourseAssignments: { some: { offeredCourseId } },
    },
  });
