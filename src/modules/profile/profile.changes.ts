import { Prisma, UserRole } from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { ProfileKind } from "../../utils/profileAccess";
import {
  ProfileField,
  STAFF_ADMIN_FIELDS,
  STUDENT_FIELDS,
  TEACHER_FIELDS,
  USER_FIELDS,
} from "./profile.constant";
import { IProfileChange, ProfileValues } from "./profile.interface";

type Tx = Prisma.TransactionClient;

export interface IProfileOwner {
  kind: ProfileKind;
  profileId: string;
  userId: string;
  disciplineId: string;
  values: ProfileValues;
}

const FIELDS: Record<ProfileKind, readonly ProfileField[]> = {
  student: STUDENT_FIELDS,
  teacher: TEACHER_FIELDS,
  staff: STAFF_ADMIN_FIELDS,
};

const isUserField = (field: ProfileField) =>
  (USER_FIELDS as readonly string[]).includes(field);

const toDateOnly = (value: Date) => value.toISOString().slice(0, 10);

/** Locks the account, so requests and edits of one person run one by one */
export const lockUser = (tx: Tx, userId: string) =>
  tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;

/** The profile behind a user account, with the current value of every editable field */
export const findOwner = async (
  tx: Tx,
  userId: string,
): Promise<IProfileOwner> => {
  const user = await tx.user.findUnique({
    where: { id: userId },
    include: { student: true, teacher: true, staffProfile: true },
  });

  const [kind, profile] =
    user?.role === UserRole.STUDENT
      ? (["student", user.student] as const)
      : user?.role === UserRole.TEACHER
        ? (["teacher", user.teacher] as const)
        : (["staff", user?.staffProfile] as const);
  if (!user || !profile) throw AppError.notFound("Profile not found");

  const values: ProfileValues = {};
  for (const field of FIELDS[kind]) {
    const source = (isUserField(field) ? user : profile) as Record<
      string,
      unknown
    >;
    const value = source[field];
    values[field] =
      value instanceof Date
        ? toDateOnly(value)
        : ((value as string | null) ?? null);
  }

  return {
    kind,
    profileId: profile.id,
    userId: user.id,
    disciplineId: profile.disciplineId,
    values,
  };
};

/** Only what really differs from the current profile */
export const diffProfile = (
  owner: IProfileOwner,
  requested: ProfileValues,
): IProfileChange[] => {
  const changes = FIELDS[owner.kind]
    .filter((field) => requested[field] !== undefined)
    .map((field) => ({
      field,
      from: owner.values[field] ?? null,
      to: requested[field] ?? null,
    }))
    .filter(({ from, to }) => (from || null) !== to);

  if (!changes.length) {
    throw AppError.badRequest("Nothing differs from the current profile");
  }
  return changes;
};

export const assertEmailIsFree = async (
  tx: Tx,
  owner: IProfileOwner,
  changes: IProfileChange[],
) => {
  const email = changes.find((change) => change.field === "email")?.to;
  if (!email) return;

  const taken = await tx.user.findFirst({
    where: {
      email: { equals: email, mode: "insensitive" },
      id: { not: owner.userId },
    },
    select: { id: true },
  });
  if (taken) throw AppError.conflict("This email is already in use");
};

/** Writes the changes to the account and the profile. Call it in a transaction. */
export const saveChanges = async (
  tx: Tx,
  owner: IProfileOwner,
  changes: IProfileChange[],
) => {
  await assertEmailIsFree(tx, owner, changes);

  const userData: Record<string, unknown> = {};
  const profileData: Record<string, unknown> = {};

  for (const { field, to } of changes) {
    if (isUserField(field)) {
      userData[field] = to;
      // A new address or number has not been verified by anyone yet
      if (field === "email") userData.isEmailVerified = false;
      if (field === "phone") userData.isPhoneVerified = false;
    } else if (field === "dateOfBirth") {
      profileData[field] = new Date(`${to}T00:00:00.000Z`);
    } else if (field === "disciplineId") {
      const discipline = await tx.discipline.findUnique({
        where: { id: to as string },
        select: { id: true, schoolId: true },
      });
      if (!discipline) throw AppError.notFound("Discipline not found");
      profileData.disciplineId = discipline.id;
      profileData.schoolId = discipline.schoolId; // always the discipline's school
    } else {
      profileData[field] = to;
    }
  }

  if (Object.keys(userData).length) {
    await tx.user.update({ where: { id: owner.userId }, data: userData });
  }
  if (Object.keys(profileData).length) {
    const args = { where: { id: owner.profileId }, data: profileData };

    if (owner.kind === "student") await tx.student.update(args);
    else if (owner.kind === "teacher") await tx.teacher.update(args);
    else await tx.staffProfile.update(args);
  }
};
