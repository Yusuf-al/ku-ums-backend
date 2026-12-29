import {
  EmploymentStatus,
  Prisma,
  UserRole,
  UserStatus,
} from "../../generated/prisma/client";
import AppError from "../errors/AppError";
import { prisma } from "../lib/prisma";

/** A dean or head as everyone may see them: no email, no phone number */
export interface ILeader {
  teacherId: string;
  name: string;
  profileImage: string;
  designation: string | null;
  officeLocation: string | null;
  discipline: string;
}

export const leaderSelect = {
  select: {
    name: true,
    profileImage: true,
    status: true,
    teacher: {
      select: {
        id: true,
        designation: true,
        employmentStatus: true,
        officeLocation: true,
        discipline: { select: { name: true } },
      },
    },
  },
} satisfies Prisma.UserDefaultArgs;

/** The same rule as toLeader() below, for a query. Keep the two in step. */
export const activeLeaderWhere = {
  status: UserStatus.ACTIVE,
  teacher: {
    employmentStatus: {
      notIn: [EmploymentStatus.RESIGNED, EmploymentStatus.TERMINATED],
    },
  },
} satisfies Prisma.UserWhereInput;

type LeaderRow = Prisma.UserGetPayload<typeof leaderSelect>;

/** Someone who left the university no longer holds the post: null = vacant */
export const toLeader = (user: LeaderRow | null): ILeader | null => {
  const teacher = user?.teacher;

  if (
    !teacher ||
    user.status !== UserStatus.ACTIVE ||
    teacher.employmentStatus === EmploymentStatus.RESIGNED ||
    teacher.employmentStatus === EmploymentStatus.TERMINATED
  ) {
    return null;
  }

  return {
    teacherId: teacher.id,
    name: user.name,
    profileImage: user.profileImage,
    designation: teacher.designation,
    officeLocation: teacher.officeLocation,
    discipline: teacher.discipline.name,
  };
};

/** The discipline this user is the head of; null = none */
export const getHeadedDiscipline = (userId: string) =>
  prisma.discipline.findFirst({
    where: { head: { id: userId, ...activeLeaderWhere } },
    select: { id: true, name: true },
  });

/**
 * The one place that decides who can become a dean or a head: any working
 * teacher with an active account. Extra rules (e.g. only professors, or only
 * from the same school) belong here.
 */
export const getEligibleLeader = async (
  tx: Prisma.TransactionClient,
  teacherId: string,
) => {
  const teacher = await tx.teacher.findUnique({
    where: { id: teacherId },
    select: {
      employmentStatus: true,
      user: {
        select: {
          id: true,
          name: true,
          role: true,
          status: true,
          schoolAsDean: { select: { id: true, name: true } },
          disciplineAsHead: { select: { id: true, name: true } },
        },
      },
    },
  });

  if (!teacher) {
    throw AppError.notFound("Teacher not found");
  }

  const { user, employmentStatus } = teacher;

  if (
    user.role !== UserRole.TEACHER ||
    user.status !== UserStatus.ACTIVE ||
    employmentStatus !== EmploymentStatus.ACTIVE
  ) {
    throw AppError.badRequest(
      `${user.name} can't be appointed: only active teachers are eligible`,
    );
  }

  return user;
};
