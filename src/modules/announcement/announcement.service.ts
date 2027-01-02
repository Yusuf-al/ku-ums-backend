import {
  AnnouncementAttachmentKind,
  AnnouncementAuthority,
  AnnouncementDecision,
  AnnouncementScope,
  AnnouncementStatus,
  Prisma,
} from "../../../generated/prisma/client";
import config from "../../config";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { leaderSelect, toLeader } from "../../utils/leadership";
import {
  buildPaginationMeta,
  calculatePagination,
} from "../../utils/paginationHelper";
import {
  announceNotifications,
  notifyAnnouncementDecided,
  notifyAnnouncementPublished,
  notifyApprovalNeeded,
  removeAnnouncementNotifications,
  settleApproval,
  settleRejection,
} from "../notification/notification.events";
import {
  decidedBy,
  deletableBy,
  getActor,
  insiderOf,
  openableBy,
  visibleTo,
  waitingFor,
} from "./announcement.access";
import { cleanContent } from "./announcement.content";
import {
  IAnnouncementActor,
  IAnnouncementDetails,
  IAnnouncementListItem,
  IAnnouncementQuery,
  IAnnouncementTarget,
  IApprovalStep,
  IApprovalStepDTO,
  IDecideAnnouncement,
  ISaveAnnouncement,
  ITargetPayload,
} from "./announcement.interface";
import {
  canApprove,
  canPost,
  decidesAs,
  outranks,
  planSubmission,
} from "./announcement.rules";
import {
  removeStoredFiles,
  removeUnusedFiles,
  storeAnnouncementFile,
} from "./announcement.upload";

type Tx = Prisma.TransactionClient;

const Status = AnnouncementStatus;
const Scope = AnnouncementScope;
const Decision = AnnouncementDecision;
const Authority = AnnouncementAuthority;

const MAX_IMAGES = 20;

// The whole university may have to be notified
const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 };

// ---------- Responses ----------

const placeSelect = { select: { id: true, name: true } } as const;

const listSelect = {
  id: true,
  title: true,
  excerpt: true,
  scope: true,
  admissionSession: true,
  discipline: placeSelect,
  school: placeSelect,
  status: true,
  postedAs: true,
  author: { select: { name: true, profileImage: true } },
  publishedAt: true,
  createdAt: true,
  _count: {
    select: {
      attachments: { where: { kind: AnnouncementAttachmentKind.DOCUMENT } },
    },
  },
} satisfies Prisma.AnnouncementSelect;

const toListItem = ({
  _count,
  postedAs,
  author,
  ...announcement
}: Prisma.AnnouncementGetPayload<{
  select: typeof listSelect;
}>): IAnnouncementListItem => ({
  ...announcement,
  author: { ...author, postedAs },
  attachmentCount: _count.attachments,
});

const list = async (
  where: Prisma.AnnouncementWhereInput,
  orderBy: Prisma.AnnouncementOrderByWithRelationInput,
  query: IAnnouncementQuery,
) => {
  const { page, limit, skip } = calculatePagination(query);
  const [rows, total] = await Promise.all([
    prisma.announcement.findMany({
      where,
      orderBy: [orderBy, { id: "asc" }],
      skip,
      take: limit,
      select: listSelect,
    }),
    prisma.announcement.count({ where }),
  ]);

  return {
    data: rows.map(toListItem),
    meta: buildPaginationMeta(total, { page, limit }),
  };
};

/** Adds names to the steps: which post, who holds it, who decides if nobody does */
const describeSteps = async (
  steps: IApprovalStep[],
): Promise<IApprovalStepDTO[]> => {
  const ids = (key: "disciplineId" | "schoolId") =>
    steps.map((step) => step[key]).filter((id) => id !== null);

  const [disciplines, schools] = await Promise.all([
    prisma.discipline.findMany({
      where: { id: { in: ids("disciplineId") } },
      select: { id: true, name: true, head: leaderSelect },
    }),
    prisma.school.findMany({
      where: { id: { in: ids("schoolId") } },
      select: { id: true, name: true, dean: leaderSelect },
    }),
  ]);

  return steps.map(({ level, disciplineId, schoolId }) => {
    const discipline = disciplines.find(({ id }) => id === disciplineId);
    const school = schools.find(({ id }) => id === schoolId);
    const dean = toLeader(school?.dean ?? null)?.name ?? null;

    if (level === Authority.DISCIPLINE_HEAD) {
      const head = toLeader(discipline?.head ?? null)?.name ?? null;
      const next = dean ? Authority.SCHOOL_DEAN : Authority.SUPER_ADMIN;
      return {
        level,
        place: discipline?.name ?? null,
        approver: head,
        standIn: head ? null : next,
      };
    }
    if (level === Authority.SCHOOL_DEAN) {
      return {
        level,
        place: school?.name ?? null,
        approver: dean,
        standIn: dean ? null : Authority.SUPER_ADMIN,
      };
    }
    return { level, place: null, approver: null, standIn: null };
  });
};

// ---------- Posting ----------

/** Checks that the audience exists and fills in the school of a discipline */
const resolveTarget = async (
  payload: ITargetPayload,
): Promise<IAnnouncementTarget> => {
  const { scope, admissionSession, disciplineId, schoolId } = payload;
  const target: IAnnouncementTarget = {
    scope,
    admissionSession: null,
    disciplineId: null,
    schoolId: null,
  };

  if (scope === Scope.UNIVERSITY) return target;

  if (scope === Scope.SCHOOL) {
    if (!schoolId) throw AppError.badRequest("Select a school");
    if (!(await prisma.school.count({ where: { id: schoolId } }))) {
      throw AppError.notFound("School not found");
    }
    return { ...target, schoolId };
  }

  if (disciplineId) {
    const discipline = await prisma.discipline.findUnique({
      where: { id: disciplineId },
      select: { id: true, schoolId: true },
    });
    if (!discipline) throw AppError.notFound("Discipline not found");
    target.disciplineId = discipline.id;
    target.schoolId = discipline.schoolId;
  }

  if (scope === Scope.DISCIPLINE) {
    if (!disciplineId) throw AppError.badRequest("Select a discipline");
    return target;
  }

  if (!admissionSession) {
    throw AppError.badRequest("Select an admission session");
  }
  const students = await prisma.student.count({
    where: { admissionSession, ...(disciplineId && { disciplineId }) },
  });
  if (!students) {
    throw AppError.badRequest("This admission session has no students");
  }
  return { ...target, admissionSession };
};

const plan = async (actor: IAnnouncementActor, payload: ITargetPayload) => {
  const target = await resolveTarget(payload);
  const submission = planSubmission(actor, target, {
    staffSessionNeedsApproval: config.staff_session_announcement_needs_approval,
  });
  if (!submission) {
    throw AppError.forbidden(
      "You can only post announcements for your own discipline and school",
    );
  }
  return { target, ...submission };
};

/** Before a file is accepted, and before anything else that is for authors */
const assertCanPost = async (userId: string) => {
  if (!canPost(await getActor(userId))) {
    throw AppError.forbidden(
      "You do not have permission to post announcements",
    );
  }
};

/** Links the files of this version and lets go of the ones that were removed */
const saveAttachments = async (
  tx: Tx,
  announcementId: string,
  authorId: string,
  documentIds: string[],
  imageUrls: string[],
) => {
  const { DOCUMENT, IMAGE } = AnnouncementAttachmentKind;

  await tx.announcementAttachment.updateMany({
    where: { announcementId },
    data: { announcementId: null },
  });

  // Only the author's own uploads that are not in another announcement
  const free = { uploadedById: authorId, announcementId: null };
  const documents = await tx.announcementAttachment.updateMany({
    where: { ...free, kind: DOCUMENT, id: { in: documentIds } },
    data: { announcementId },
  });
  if (documents.count !== documentIds.length) {
    throw AppError.badRequest(
      "An attached file is no longer available. Remove it and add it again",
    );
  }

  const images = await tx.announcementAttachment.updateMany({
    where: { ...free, kind: IMAGE, fileUrl: { in: imageUrls } },
    data: { announcementId },
  });
  if (images.count !== imageUrls.length) {
    throw AppError.badRequest(
      "An image could not be used. Add images with the Insert Images button",
    );
  }
};

const save = async (
  userId: string,
  payload: ISaveAnnouncement,
  rejectedId?: string,
) => {
  const actor = await getActor(userId);
  if (rejectedId) {
    const own = await prisma.announcement.count({
      where: { id: rejectedId, authorId: userId },
    });
    if (!own) throw AppError.notFound("Announcement not found");
  }

  const { target, postedAs, steps } = await plan(actor, payload);
  const { content, excerpt, imageUrls } = cleanContent(payload.content);

  if (!content && !payload.attachmentIds.length) {
    throw AppError.badRequest("Write a text or attach a file");
  }
  if (imageUrls.length > MAX_IMAGES) {
    throw AppError.badRequest(`At most ${MAX_IMAGES} images can be added`);
  }

  const data = {
    ...target,
    title: payload.title,
    content,
    excerpt,
    postedAs,
    status: steps.length ? Status.PENDING_APPROVAL : Status.PUBLISHED,
    publishedAt: steps.length ? null : new Date(),
  };

  const notified: string[] = [];
  const saved = await prisma.$transaction(async (tx) => {
    let announcement = { id: rejectedId ?? "", revision: 1 };

    if (rejectedId) {
      // The status is part of the update: a double click resubmits only once
      const { count } = await tx.announcement.updateMany({
        where: { id: rejectedId, authorId: userId, status: Status.REJECTED },
        data: { ...data, revision: { increment: 1 } },
      });
      if (!count) {
        throw AppError.conflict("Only a rejected announcement can be edited");
      }
      announcement = await tx.announcement.findUniqueOrThrow({
        where: { id: rejectedId },
        select: { id: true, revision: true },
      });
    } else {
      announcement = await tx.announcement.create({
        data: { ...data, authorId: userId },
        select: { id: true, revision: true },
      });
    }

    await saveAttachments(
      tx,
      announcement.id,
      userId,
      payload.attachmentIds,
      imageUrls,
    );
    await tx.announcementApproval.createMany({
      data: steps.map((step, index) => ({
        ...step,
        announcementId: announcement.id,
        revision: announcement.revision,
        step: index + 1,
        decision: index ? Decision.WAITING : Decision.PENDING,
      })),
    });

    const [firstStep] = steps;
    const notice = { ...data, id: announcement.id, authorId: userId };
    notified.push(
      ...(rejectedId ? await settleRejection(tx, rejectedId) : []),
      ...(firstStep
        ? await notifyApprovalNeeded(tx, notice, firstStep)
        : await notifyAnnouncementPublished(tx, notice, [userId])),
    );

    return announcement;
  }, TX_OPTIONS);

  await announceNotifications(notified);
  return { id: saved.id, status: data.status };
};

const createAnnouncement = (userId: string, payload: ISaveAnnouncement) =>
  save(userId, payload);

const resubmitAnnouncement = (
  userId: string,
  id: string,
  payload: ISaveAnnouncement,
) => save(userId, payload, id);

const uploadAttachment = async (userId: string, file?: Express.Multer.File) => {
  await removeUnusedFiles(userId);
  const { id, kind, fileUrl, fileName, fileMimeType, fileSize } =
    await storeAnnouncementFile(userId, file);

  return { id, kind, fileUrl, fileName, fileMimeType, fileSize };
};

/** What the composer offers to this user */
const getOptions = async (userId: string) => {
  const actor = await getActor(userId);
  const permissions = {
    canPost: canPost(actor),
    canApprove: canApprove(actor),
    /** A session of every discipline at once */
    canPostToWholeSession: actor.isSuperAdmin,
  };
  if (!permissions.canPost) {
    return { ...permissions, disciplines: [], schools: [] };
  }

  const { isSuperAdmin, staffOf, headOf, deanOf } = actor;
  const own = [staffOf, headOf].filter((place) => place !== null);

  const [disciplines, schools, sessions] = await Promise.all([
    prisma.discipline.findMany({
      where: isSuperAdmin
        ? {}
        : {
            OR: [
              { id: { in: own.map((place) => place.disciplineId) } },
              ...(deanOf ? [{ schoolId: deanOf }] : []),
            ],
          },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.school.findMany({
      where: isSuperAdmin
        ? {}
        : {
            id: {
              in: [
                ...own.map((place) => place.schoolId),
                ...(deanOf ? [deanOf] : []),
              ],
            },
          },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.student.groupBy({
      by: ["disciplineId", "admissionSession"],
      where: { admissionSession: { not: null } },
      orderBy: { admissionSession: "desc" },
    }),
  ]);

  return {
    ...permissions,
    disciplines: disciplines.map((discipline) => ({
      ...discipline,
      admissionSessions: sessions
        .filter((session) => session.disciplineId === discipline.id)
        .map((session) => session.admissionSession as string),
    })),
    schools,
  };
};

/** Who has to approve, shown before the announcement is saved */
const getApprovalRoute = async (userId: string, payload: ITargetPayload) => {
  const { postedAs, steps } = await plan(await getActor(userId), payload);
  return { postedAs, steps: await describeSteps(steps) };
};

// ---------- Reading ----------

const getFeed = async (userId: string, query: IAnnouncementQuery) => {
  const actor = await getActor(userId);
  const scope = Object.values(Scope).find((value) => value === query.scope);
  const search = query.searchTerm?.trim();

  return list(
    {
      AND: [
        visibleTo(actor),
        scope ? { scope } : {},
        search
          ? {
              OR: [
                { title: { contains: search, mode: "insensitive" } },
                { excerpt: { contains: search, mode: "insensitive" } },
              ],
            }
          : {},
      ],
    },
    { publishedAt: "desc" },
    query,
  );
};

const getMyAnnouncements = (userId: string, query: IAnnouncementQuery) => {
  const status = Object.values(Status).find((value) => value === query.status);

  return list(
    { authorId: userId, ...(status && { status }) },
    { createdAt: "desc" },
    query,
  );
};

/** status=DECIDED: what the user approved or rejected before */
const getApprovals = async (userId: string, query: IAnnouncementQuery) => {
  const actor = await getActor(userId);

  return query.status === "DECIDED"
    ? list(decidedBy(actor), { updatedAt: "desc" }, query)
    : list(waitingFor(actor), { updatedAt: "asc" }, query); // longest wait first
};

const getAnnouncement = async (
  userId: string,
  id: string,
): Promise<IAnnouncementDetails> => {
  const actor = await getActor(userId);
  const [announcement, isInsider, isWaiting, isDeletable] = await Promise.all([
    prisma.announcement.findFirst({
      where: { AND: [{ id }, openableBy(actor)] },
      select: {
        ...listSelect,
        content: true,
        revision: true,
        authorId: true,
        attachments: {
          where: { kind: AnnouncementAttachmentKind.DOCUMENT },
          select: {
            id: true,
            kind: true,
            fileName: true,
            fileMimeType: true,
            fileSize: true,
          },
          orderBy: { createdAt: "asc" },
        },
        approvals: {
          include: { decidedBy: { select: { name: true } } },
          orderBy: [{ revision: "asc" }, { step: "asc" }],
        },
      },
    }),
    prisma.announcement.count({ where: { AND: [{ id }, insiderOf(actor)] } }),
    prisma.announcement.count({ where: { AND: [{ id }, waitingFor(actor)] } }),
    prisma.announcement.count({ where: { AND: [{ id }, deletableBy(actor)] } }),
  ]);

  // The same answer for "does not exist" and "not for you"
  if (!announcement) throw AppError.notFound("Announcement not found");

  const { content, revision, authorId, attachments, approvals, ...item } =
    announcement;
  const isAuthor = authorId === userId;
  // Of earlier versions only the rejection still matters
  const steps = approvals.filter(
    (step) => step.revision === revision || step.decision === Decision.REJECTED,
  );
  const described = isInsider ? await describeSteps(steps) : [];

  return {
    ...toListItem(item),
    // Cleaned when saved; again here, for a text that got in another way
    content: cleanContent(content).content,
    revision,
    attachments,
    approvals: isInsider
      ? steps.map((step, index) => ({
          ...(described[index] as IApprovalStepDTO),
          id: step.id,
          decision: step.decision,
          decidedBy: step.decidedBy?.name ?? null,
          decidedAt: step.decidedAt,
          remarks: step.remarks,
        }))
      : null,
    can: {
      decide: isWaiting > 0,
      edit: isAuthor && item.status === Status.REJECTED,
      withdraw:
        (isAuthor || actor.isSuperAdmin) && item.status !== Status.WITHDRAWN,
      delete: isDeletable > 0,
    },
  };
};

/** A file is as visible as its announcement; before saving, only to its owner */
const getAttachment = async (userId: string, attachmentId: string) => {
  const actor = await getActor(userId);
  const attachment = await prisma.announcementAttachment.findFirst({
    where: {
      id: attachmentId,
      OR: [
        { announcementId: null, uploadedById: userId },
        { announcement: openableBy(actor) },
      ],
    },
  });
  if (!attachment) throw AppError.notFound("File not found");
  return attachment;
};

// ---------- Deciding ----------

/** Decisions, resubmissions and withdrawals of one announcement run one by one */
const lockAnnouncement = (tx: Tx, id: string) =>
  tx.$queryRaw`SELECT "id" FROM "announcements" WHERE "id" = ${id} FOR UPDATE`;

const decide = async (
  userId: string,
  id: string,
  { revision, remarks }: IDecideAnnouncement,
  isApproved: boolean,
) => {
  const actor = await getActor(userId);
  if (
    !(await prisma.announcement.count({
      where: { AND: [{ id }, openableBy(actor)] },
    }))
  ) {
    throw AppError.notFound("Announcement not found");
  }

  const notified: string[] = [];
  const result = await prisma.$transaction(async (tx) => {
    await lockAnnouncement(tx, id);

    const announcement = await tx.announcement.findFirst({
      where: { AND: [{ id }, waitingFor(actor)] },
      select: {
        id: true,
        title: true,
        excerpt: true,
        scope: true,
        admissionSession: true,
        disciplineId: true,
        schoolId: true,
        authorId: true,
        revision: true,
        approvals: {
          where: { decision: { in: [Decision.PENDING, Decision.WAITING] } },
          orderBy: { step: "asc" },
        },
      },
    });
    const [current, ...later] = announcement?.approvals ?? [];

    if (!announcement || !current) {
      throw AppError.conflict("This announcement is not waiting for you");
    }
    // Nobody may approve a text they have not seen
    if (announcement.revision !== revision) {
      throw AppError.conflict(
        "The announcement was changed in the meantime. Read it again first",
      );
    }

    notified.push(...(await settleApproval(tx, id)));

    const decision = {
      decidedById: userId,
      decidedAt: new Date(),
      remarks: remarks || null,
    };

    if (!isApproved) {
      await tx.announcementApproval.update({
        where: { id: current.id },
        data: { ...decision, decision: Decision.REJECTED },
      });
      await tx.announcementApproval.updateMany({
        where: { id: { in: later.map((step) => step.id) } },
        data: { decision: Decision.SKIPPED },
      });
      await tx.announcement.update({
        where: { id },
        data: { status: Status.REJECTED },
      });
      notified.push(
        ...(await notifyAnnouncementDecided(tx, announcement, false, remarks)),
      );
      return { id, status: Status.REJECTED };
    }

    // A super admin who stands in for a dean is not asked a second time
    const authority = decidesAs(actor, current);
    const next = later.find((step) => !outranks(authority, step.level));
    const covered = later.filter((step) => !next || step.step < next.step);

    await tx.announcementApproval.updateMany({
      where: { id: { in: [current, ...covered].map((step) => step.id) } },
      data: { ...decision, decision: Decision.APPROVED },
    });

    if (next) {
      await tx.announcementApproval.update({
        where: { id: next.id },
        data: { decision: Decision.PENDING },
      });
      // Also moves updatedAt, which orders the queue of the next approver
      await tx.announcement.update({
        where: { id },
        data: { updatedAt: new Date() },
      });
      notified.push(...(await notifyApprovalNeeded(tx, announcement, next)));
      return { id, status: Status.PENDING_APPROVAL };
    }

    await tx.announcement.update({
      where: { id },
      data: { status: Status.PUBLISHED, publishedAt: new Date() },
    });
    notified.push(
      ...(await notifyAnnouncementDecided(tx, announcement, true)),
      ...(await notifyAnnouncementPublished(tx, announcement, [
        announcement.authorId,
        userId,
      ])),
    );
    return { id, status: Status.PUBLISHED };
  }, TX_OPTIONS);

  await announceNotifications(notified);
  return result;
};

const approveAnnouncement = (
  userId: string,
  id: string,
  payload: IDecideAnnouncement,
) => decide(userId, id, payload, true);

const rejectAnnouncement = (
  userId: string,
  id: string,
  payload: IDecideAnnouncement,
) => decide(userId, id, payload, false);

/** The author, or the super admin. It leaves every feed and stays on record. */
const withdrawAnnouncement = async (userId: string, id: string) => {
  const { isSuperAdmin } = await getActor(userId);
  const where = { id, ...(!isSuperAdmin && { authorId: userId }) };

  if (!(await prisma.announcement.count({ where }))) {
    throw AppError.notFound("Announcement not found");
  }

  const notified: string[] = [];
  const result = await prisma.$transaction(async (tx) => {
    await lockAnnouncement(tx, id);

    const { count } = await tx.announcement.updateMany({
      where: { ...where, status: { not: Status.WITHDRAWN } },
      data: { status: Status.WITHDRAWN },
    });
    if (!count) {
      throw AppError.conflict("This announcement was already withdrawn");
    }
    await tx.announcementApproval.updateMany({
      where: {
        announcementId: id,
        decision: { in: [Decision.PENDING, Decision.WAITING] },
      },
      data: { decision: Decision.SKIPPED },
    });
    notified.push(...(await removeAnnouncementNotifications(tx, id)));
    return { id, status: Status.WITHDRAWN };
  }, TX_OPTIONS);

  await announceNotifications(notified);
  return result;
};

/** For good, with its approvals, notifications and files. See deletableBy. */
const deleteAnnouncement = async (userId: string, id: string) => {
  const actor = await getActor(userId);
  const count = (where: Prisma.AnnouncementWhereInput) =>
    prisma.announcement.count({ where: { AND: [{ id }, where] } });

  if (!(await count(openableBy(actor)))) {
    throw AppError.notFound("Announcement not found");
  }
  if (!(await count(deletableBy(actor)))) {
    throw AppError.forbidden(
      "You can only delete announcements that you or the staff posted to your own discipline or school",
    );
  }

  const { files, notified } = await prisma.$transaction(async (tx) => {
    await lockAnnouncement(tx, id);

    const files = await tx.announcementAttachment.findMany({
      where: { announcementId: id },
      select: { kind: true, filePublicId: true },
    });
    const notified = await removeAnnouncementNotifications(tx, id);
    // Checked again: it may have been edited or deleted in the meantime
    const deleted = await tx.announcement.deleteMany({
      where: { AND: [{ id }, deletableBy(actor)] },
    });
    if (!deleted.count) {
      throw AppError.conflict("This announcement was changed or already deleted");
    }
    return { files, notified };
  }, TX_OPTIONS);

  await Promise.all([
    announceNotifications(notified),
    removeStoredFiles(files),
  ]);
  return { id };
};

export const announcementServices = {
  assertCanPost,
  createAnnouncement,
  resubmitAnnouncement,
  uploadAttachment,
  getOptions,
  getApprovalRoute,
  getFeed,
  getMyAnnouncements,
  getApprovals,
  getAnnouncement,
  getAttachment,
  approveAnnouncement,
  rejectAnnouncement,
  withdrawAnnouncement,
  deleteAnnouncement,
};
