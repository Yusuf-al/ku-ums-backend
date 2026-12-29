import {
  AnnouncementAuthority,
  AnnouncementScope,
} from "../../../generated/prisma/client";
import {
  IAnnouncementActor,
  IAnnouncementTarget,
  IApprovalStep,
  ISubmission,
} from "./announcement.interface";

// Who may post what, and who has to approve it. No database access here.

const { STAFF, DISCIPLINE_HEAD, SCHOOL_DEAN, SUPER_ADMIN } =
  AnnouncementAuthority;

type Level = AnnouncementAuthority;

/** Highest first */
const AUTHORITIES: Level[] = [SUPER_ADMIN, SCHOOL_DEAN, DISCIPLINE_HEAD, STAFF];

/** Who approves, in this order. An empty list means it is published at once. */
const APPROVAL_CHAINS: Record<Level, Record<AnnouncementScope, Level[]>> = {
  STAFF: {
    ADMISSION_SESSION: [], // see staffSessionNeedsApproval
    DISCIPLINE: [DISCIPLINE_HEAD],
    SCHOOL: [SCHOOL_DEAN],
    UNIVERSITY: [SUPER_ADMIN],
  },
  DISCIPLINE_HEAD: {
    ADMISSION_SESSION: [],
    DISCIPLINE: [],
    SCHOOL: [SCHOOL_DEAN],
    // A dean can't publish to the university alone, so neither can a head
    // with only the dean's approval
    UNIVERSITY: [SCHOOL_DEAN, SUPER_ADMIN],
  },
  SCHOOL_DEAN: {
    ADMISSION_SESSION: [],
    DISCIPLINE: [],
    SCHOOL: [],
    UNIVERSITY: [SUPER_ADMIN],
  },
  SUPER_ADMIN: {
    ADMISSION_SESSION: [],
    DISCIPLINE: [],
    SCHOOL: [],
    UNIVERSITY: [],
  },
};

export const authoritiesOf = (actor: IAnnouncementActor): Level[] =>
  AUTHORITIES.filter(
    (level) =>
      (level === SUPER_ADMIN && actor.isSuperAdmin) ||
      (level === SCHOOL_DEAN && actor.deanOf) ||
      (level === DISCIPLINE_HEAD && actor.headOf) ||
      (level === STAFF && actor.staffOf),
  );

export const canPost = (actor: IAnnouncementActor) =>
  authoritiesOf(actor).length > 0;

export const canApprove = (actor: IAnnouncementActor) =>
  authoritiesOf(actor).some((level) => level !== STAFF);

/** Is this audience within what the authority is responsible for? */
const covers = (
  level: Level,
  actor: IAnnouncementActor,
  target: IAnnouncementTarget,
) => {
  if (level === SUPER_ADMIN) return true;
  if (target.scope === AnnouncementScope.UNIVERSITY) return true;
  // A session without a discipline is every discipline: super admin only
  if (!target.schoolId) return false;

  if (level === SCHOOL_DEAN) return target.schoolId === actor.deanOf;

  const own = level === DISCIPLINE_HEAD ? actor.headOf : actor.staffOf;
  return target.scope === AnnouncementScope.SCHOOL
    ? target.schoolId === own?.schoolId
    : target.disciplineId === own?.disciplineId;
};

/**
 * In what capacity the user posts to this audience (the highest that fits, e.g.
 * for a dean who is also a head) and who has to approve. null = not allowed.
 */
export const planSubmission = (
  actor: IAnnouncementActor,
  target: IAnnouncementTarget,
  { staffSessionNeedsApproval = false } = {},
): ISubmission | null => {
  const postedAs = authoritiesOf(actor).find((level) =>
    covers(level, actor, target),
  );
  if (!postedAs) return null;

  const levels =
    staffSessionNeedsApproval &&
    postedAs === STAFF &&
    target.scope === AnnouncementScope.ADMISSION_SESSION
      ? [DISCIPLINE_HEAD]
      : APPROVAL_CHAINS[postedAs][target.scope];

  const steps = levels.map((level): IApprovalStep => {
    if (level === SUPER_ADMIN) {
      return { level, disciplineId: null, schoolId: null };
    }
    return {
      level,
      disciplineId: level === DISCIPLINE_HEAD ? target.disciplineId : null,
      // To the whole university: the dean of the head's own school
      schoolId: target.schoolId ?? actor.headOf?.schoolId ?? null,
    };
  });

  return { postedAs, steps };
};

/** Has `decider` enough authority that `level` doesn't have to be asked too? */
export const outranks = (decider: Level, level: Level) =>
  AUTHORITIES.indexOf(decider) <= AUTHORITIES.indexOf(level);

/** In what capacity the user decides a step they were allowed to decide */
export const decidesAs = (
  actor: IAnnouncementActor,
  step: IApprovalStep,
): Level => {
  if (actor.isSuperAdmin) return SUPER_ADMIN;
  return step.level === DISCIPLINE_HEAD &&
    step.disciplineId === actor.headOf?.disciplineId
    ? DISCIPLINE_HEAD
    : SCHOOL_DEAN;
};
