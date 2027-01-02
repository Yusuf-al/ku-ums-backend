import {
  AnnouncementAuthority,
  AnnouncementDecision,
  AnnouncementScope,
  AnnouncementStatus,
  Prisma,
  UserRole,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { activeLeaderWhere } from "../../utils/leadership";
import { IAnnouncementActor } from "./announcement.interface";

type Where = Prisma.AnnouncementWhereInput;

const present = <T>(values: (T | null | undefined)[]) => [
  ...new Set(values.filter((value) => value != null)),
];

/** Fresh from the database: a post may have been given to someone else today */
export const getActor = async (userId: string): Promise<IAnnouncementActor> => {
  const [user, leader] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        role: true,
        student: {
          select: {
            admissionSession: true,
            disciplineId: true,
            discipline: { select: { schoolId: true } },
          },
        },
        teacher: { select: { disciplineId: true, schoolId: true } },
        staffProfile: { select: { disciplineId: true, schoolId: true } },
      },
    }),
    // Someone who left the university no longer holds the post
    prisma.user.findFirst({
      where: { id: userId, ...activeLeaderWhere },
      select: {
        schoolAsDean: { select: { id: true } },
        disciplineAsHead: { select: { id: true, schoolId: true } },
      },
    }),
  ]);
  if (!user) throw AppError.notFound("User not found");

  const { student, teacher, staffProfile } = user;
  const head = leader?.disciplineAsHead;
  const deanOf = leader?.schoolAsDean?.id ?? null;

  return {
    id: user.id,
    isSuperAdmin: user.role === UserRole.SUPER_ADMIN,
    admissionSession: student?.admissionSession ?? null,
    disciplineIds: present([
      student?.disciplineId,
      teacher?.disciplineId,
      staffProfile?.disciplineId,
      head?.id,
    ]),
    schoolIds: present([
      student?.discipline.schoolId,
      teacher?.schoolId,
      staffProfile?.schoolId,
      head?.schoolId,
      deanOf,
    ]),
    staffOf: staffProfile,
    headOf: head ? { disciplineId: head.id, schoolId: head.schoolId } : null,
    deanOf,
  };
};

/**
 * What a user sees in the feed. Every recipient query goes through here, so the
 * status is checked in one place: nothing but PUBLISHED can come out of it.
 */
export const visibleTo = (actor: IAnnouncementActor): Where => {
  const status = AnnouncementStatus.PUBLISHED;
  // Belongs to no discipline, but looks after all of them
  if (actor.isSuperAdmin) return { status };

  const audience: Where[] = [
    { scope: AnnouncementScope.UNIVERSITY },
    {
      scope: AnnouncementScope.SCHOOL,
      schoolId: { in: actor.schoolIds },
    },
    {
      scope: AnnouncementScope.DISCIPLINE,
      disciplineId: { in: actor.disciplineIds },
    },
  ];
  // A head looks after every session of the discipline
  if (actor.headOf) {
    audience.push({
      scope: AnnouncementScope.ADMISSION_SESSION,
      disciplineId: actor.headOf.disciplineId,
    });
  }
  if (actor.admissionSession) {
    audience.push({
      scope: AnnouncementScope.ADMISSION_SESSION,
      admissionSession: actor.admissionSession,
      OR: [
        { disciplineId: null },
        { disciplineId: { in: actor.disciplineIds } },
      ],
    });
  }
  return { status, OR: audience };
};

/**
 * What waits for this user's decision. If a post is vacant the next one up
 * decides, otherwise the announcement would wait forever.
 */
export const waitingFor = (actor: IAnnouncementActor): Where => {
  const { DISCIPLINE_HEAD, SCHOOL_DEAN, SUPER_ADMIN } = AnnouncementAuthority;
  const noHead: Prisma.AnnouncementApprovalWhereInput = {
    NOT: { discipline: { head: activeLeaderWhere } },
  };
  const noDean: Prisma.AnnouncementApprovalWhereInput = {
    NOT: { school: { dean: activeLeaderWhere } },
  };
  const steps: Prisma.AnnouncementApprovalWhereInput[] = [];

  if (actor.headOf) {
    steps.push({
      level: DISCIPLINE_HEAD,
      disciplineId: actor.headOf.disciplineId,
    });
  }
  if (actor.deanOf) {
    steps.push(
      { level: SCHOOL_DEAN, schoolId: actor.deanOf },
      { level: DISCIPLINE_HEAD, schoolId: actor.deanOf, ...noHead },
    );
  }
  if (actor.isSuperAdmin) {
    steps.push(
      { level: SUPER_ADMIN },
      { level: SCHOOL_DEAN, ...noDean },
      { level: DISCIPLINE_HEAD, AND: [noHead, noDean] },
    );
  }

  return {
    status: AnnouncementStatus.PENDING_APPROVAL,
    authorId: { not: actor.id }, // nobody approves their own
    approvals: {
      // An empty OR matches nothing: right for everyone without a post
      some: { decision: AnnouncementDecision.PENDING, OR: steps },
    },
  };
};

export const decidedBy = (actor: IAnnouncementActor): Where => ({
  approvals: { some: { decidedById: actor.id } },
});

/** Author, approver or super admin: may see the status and the approval steps */
export const insiderOf = (actor: IAnnouncementActor): Where =>
  actor.isSuperAdmin
    ? {}
    : { OR: [{ authorId: actor.id }, waitingFor(actor), decidedBy(actor)] };

/**
 * What the user may delete for good. The super admin: everything. A head: their
 * own and the staff's, to the discipline or one of its sessions. A dean: the
 * staff's to the school, and their own to the school or anything in it.
 */
export const deletableBy = (actor: IAnnouncementActor): Where => {
  if (actor.isSuperAdmin) return {};

  const { SCHOOL, DISCIPLINE, ADMISSION_SESSION } = AnnouncementScope;
  const own: Where = { authorId: actor.id };
  const byStaff: Where = { postedAs: AnnouncementAuthority.STAFF };
  const rules: Where[] = [];

  if (actor.headOf) {
    rules.push({
      scope: { in: [DISCIPLINE, ADMISSION_SESSION] },
      disciplineId: actor.headOf.disciplineId,
      OR: [own, byStaff],
    });
  }
  if (actor.deanOf) {
    rules.push({
      schoolId: actor.deanOf,
      OR: [own, { ...byStaff, scope: SCHOOL }],
    });
  }
  // Prisma skips an empty OR inside an AND, and that would match everything
  return rules.length ? { OR: rules } : { id: { in: [] } };
};

/** Everything the user may open by its id, attachments included */
export const openableBy = (actor: IAnnouncementActor): Where =>
  // Prisma skips an empty filter in an OR, so "everything" has to stand alone
  actor.isSuperAdmin ? {} : { OR: [visibleTo(actor), insiderOf(actor)] };
