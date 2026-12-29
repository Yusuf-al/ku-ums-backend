import { UserRole } from "../../generated/prisma/client";
import AppError from "../errors/AppError";
import { prisma } from "../lib/prisma";

export type ProfileKind = "student" | "teacher" | "staff";

/** The logged-in user, as auth() puts it on the request (fresh from the DB) */
export interface IProfileViewer {
  id: string;
  role: UserRole;
  disciplineId?: string;
  tid?: string; // Teacher id, for teachers
}

export interface IProfileScope {
  userId: string;
  disciplineId: string;
}

const scopeSelect = { userId: true, disciplineId: true } as const;

export const findProfileScope = (
  kind: ProfileKind,
  id: string,
): Promise<IProfileScope | null> => {
  const args = { where: { id }, select: scopeSelect };

  if (kind === "student") return prisma.student.findUnique(args);
  if (kind === "teacher") return prisma.teacher.findUnique(args);
  return prisma.staffProfile.findUnique(args);
};

/**
 * Who may open a profile:
 *  - SUPER_ADMIN: everyone
 *  - every user: themselves
 *  - TEACHER / STAFF: students and teachers of their own discipline
 *  - TEACHER: also the students of their courses, see isTaughtBy()
 */
export const canViewProfile = (
  viewer: IProfileViewer,
  kind: ProfileKind,
  target: IProfileScope,
) => {
  if (viewer.role === UserRole.SUPER_ADMIN) return true;
  if (viewer.id === target.userId) return true;
  if (kind === "staff" || viewer.role === UserRole.STUDENT) return false;

  return !!viewer.disciplineId && viewer.disciplineId === target.disciplineId;
};

/** A course can be offered to another discipline than the teacher's own */
export const isTaughtBy = async (
  viewer: IProfileViewer,
  studentId: string,
): Promise<boolean> => {
  if (viewer.role !== UserRole.TEACHER || !viewer.tid) return false;

  const registration = await prisma.studentTermRegistrationCourse.findFirst({
    where: {
      registration: { studentId },
      offeredCourse: { instructors: { some: { teacherId: viewer.tid } } },
    },
    select: { id: true },
  });
  return !!registration;
};

export const requireDiscipline = (user: { disciplineId?: string }): string => {
  if (!user.disciplineId) {
    throw AppError.forbidden("Your account is not assigned to any discipline");
  }
  return user.disciplineId;
};
