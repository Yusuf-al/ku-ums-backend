import { UserRole } from "../../generated/prisma/client";
import AppError from "../errors/AppError";
import { requireDiscipline } from "./profileAccess";

/**
 * The only discipline a user may manage, or undefined for the super admin, who
 * manages all of them. Always from req.user, never from the request itself.
 */
export type DisciplineScope = string | undefined;

export const scopeOf = (user: {
  role: UserRole;
  disciplineId?: string;
}): DisciplineScope =>
  user.role === UserRole.SUPER_ADMIN ? undefined : requireDiscipline(user);

/** `what` is the subject of the message, e.g. "class schedules" */
export const assertInScope = (
  scope: DisciplineScope,
  disciplineId: string,
  what: string,
) => {
  if (scope && scope !== disciplineId) {
    throw AppError.forbidden(`You can only manage ${what} of your discipline`);
  }
};
