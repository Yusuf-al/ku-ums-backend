import {
  Prisma,
  ProfileChangeRequest,
  ProfileChangeRequestStatus,
} from "../../../generated/prisma/client";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import {
  buildPaginationMeta,
  calculatePagination,
} from "../../utils/paginationHelper";
import {
  findProfileScope,
  IProfileViewer,
  ProfileKind,
  requireDiscipline,
} from "../../utils/profileAccess";
import {
  assertEmailIsFree,
  diffProfile,
  findOwner,
  lockUser,
  saveChanges,
} from "./profile.changes";
import {
  IApplyChangeRequest,
  IChangeRequestDTO,
  IChangeRequestQuery,
  ICreateChangeRequest,
  IProfileChange,
} from "./profile.interface";

const Status = ProfileChangeRequestStatus;

/** Waiting for staff: a person can have one of these at a time */
const OPEN_STATUSES: ProfileChangeRequestStatus[] = [
  Status.PENDING,
  Status.APPROVED,
];

const asJson = (changes: IProfileChange[]) =>
  changes as unknown as Prisma.InputJsonValue;

/** Requests of the discipline's own students and teachers */
const inDiscipline = (
  disciplineId: string,
): Prisma.ProfileChangeRequestWhereInput => ({
  user: {
    OR: [{ student: { disciplineId } }, { teacher: { disciplineId } }],
  },
});

const toDTOs = async (
  requests: ProfileChangeRequest[],
): Promise<IChangeRequestDTO[]> => {
  const ids = requests.flatMap((r) => [r.reviewedById, r.completedById]);
  const users = await prisma.user.findMany({
    where: { id: { in: ids.filter((id) => id !== null) } },
    select: { id: true, name: true },
  });
  const names = new Map(users.map((user) => [user.id, user.name]));

  return requests.map((r) => ({
    id: r.id,
    status: r.status,
    reason: r.reason,
    changes: r.changes as unknown as IProfileChange[],
    appliedChanges: r.appliedChanges as unknown as IProfileChange[] | null,
    reviewedBy: names.get(r.reviewedById ?? "") ?? null,
    reviewedAt: r.reviewedAt,
    reviewRemarks: r.reviewRemarks,
    completedBy: names.get(r.completedById ?? "") ?? null,
    completedAt: r.completedAt,
    createdAt: r.createdAt,
  }));
};

/** The request staff still have to deal with, if there is one */
export const getOpenRequest = async (userId: string) => {
  const request = await prisma.profileChangeRequest.findFirst({
    where: { userId, status: { in: OPEN_STATUSES } },
    orderBy: { createdAt: "desc" },
  });
  return request ? ((await toDTOs([request]))[0] ?? null) : null;
};

// ---------- Student / teacher ----------

const createRequest = async (userId: string, payload: ICreateChangeRequest) => {
  const request = await prisma.$transaction(async (tx) => {
    await lockUser(tx, userId); // two quick submits must not both pass the check

    const open = await tx.profileChangeRequest.count({
      where: { userId, status: { in: OPEN_STATUSES } },
    });
    if (open) {
      throw AppError.conflict(
        "You already have an open change request. Wait for it or cancel it first",
      );
    }

    const owner = await findOwner(tx, userId);
    const changes = diffProfile(owner, payload.changes);
    await assertEmailIsFree(tx, owner, changes);

    return tx.profileChangeRequest.create({
      data: { userId, reason: payload.reason, changes: asJson(changes) },
    });
  });

  return (await toDTOs([request]))[0];
};

const getMyRequests = async (userId: string) =>
  toDTOs(
    await prisma.profileChangeRequest.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  );

const cancelRequest = async (userId: string, requestId: string) => {
  const { count } = await prisma.profileChangeRequest.updateMany({
    where: { id: requestId, userId, status: Status.PENDING },
    data: { status: Status.CANCELLED },
  });
  if (!count) {
    throw AppError.conflict("Only your own pending request can be cancelled");
  }
  return { id: requestId, status: Status.CANCELLED };
};

// ---------- Discipline staff ----------

const getDisciplineRequests = async (
  staff: IProfileViewer,
  query: IChangeRequestQuery,
) => {
  const { page, limit, skip } = calculatePagination(query);
  const statuses =
    query.status === "OPEN"
      ? OPEN_STATUSES
      : Object.values(Status).filter((s) => s === query.status);
  const where: Prisma.ProfileChangeRequestWhereInput = {
    ...inDiscipline(requireDiscipline(staff)),
    ...(statuses.length && { status: { in: statuses } }),
  };

  const [requests, total] = await Promise.all([
    prisma.profileChangeRequest.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: "desc" },
      include: {
        user: {
          select: {
            uid: true,
            name: true,
            role: true,
            profileImage: true,
            student: { select: { id: true } },
            teacher: { select: { id: true } },
          },
        },
      },
    }),
    prisma.profileChangeRequest.count({ where }),
  ]);
  const dtos = await toDTOs(requests);

  return {
    data: dtos.map((dto, i) => {
      const { student, teacher, ...user } = requests[i]!.user;
      return {
        ...dto,
        requester: { ...user, profileId: (student ?? teacher)?.id ?? null },
      };
    }),
    meta: buildPaginationMeta(total, { page, limit }),
  };
};

/**
 * Moves a request on if it is still in an expected status. The status is part of
 * the update itself, so of two staff members deciding at once only one succeeds.
 */
const decide = async (
  staff: IProfileViewer,
  requestId: string,
  from: ProfileChangeRequestStatus[],
  to: ProfileChangeRequestStatus,
  remarks?: string,
) => {
  const where = {
    id: requestId,
    ...inDiscipline(requireDiscipline(staff)),
  };
  // Another discipline's request is "not found", not "forbidden"
  if (!(await prisma.profileChangeRequest.count({ where }))) {
    throw AppError.notFound("Change request not found in your discipline");
  }

  const { count } = await prisma.profileChangeRequest.updateMany({
    where: { ...where, status: { in: from } },
    data: {
      status: to,
      reviewedById: staff.id,
      reviewedAt: new Date(),
      reviewRemarks: remarks || null,
    },
  });
  if (!count) {
    throw AppError.conflict("This request has already been dealt with");
  }
  return { id: requestId, status: to };
};

const approveRequest = (
  staff: IProfileViewer,
  requestId: string,
  remarks?: string,
) => decide(staff, requestId, [Status.PENDING], Status.APPROVED, remarks);

/** An approved request can still be rejected as long as nothing was edited */
const rejectRequest = (
  staff: IProfileViewer,
  requestId: string,
  remarks: string,
) => decide(staff, requestId, OPEN_STATUSES, Status.REJECTED, remarks);

/**
 * The only way staff can edit a student or teacher: one save per approved
 * request, and only the fields the owner asked for. Staff may correct a value.
 */
const applyRequest = async (
  staff: IProfileViewer,
  kind: Exclude<ProfileKind, "staff">,
  profileId: string,
  payload: IApplyChangeRequest,
) => {
  const disciplineId = requireDiscipline(staff);
  const scope = await findProfileScope(kind, profileId);
  if (!scope) throw AppError.notFound("Profile not found");

  return prisma.$transaction(async (tx) => {
    await lockUser(tx, scope.userId);
    await tx.$queryRaw`SELECT "id" FROM "profile_change_requests" WHERE "id" = ${payload.requestId} FOR UPDATE`;

    const owner = await findOwner(tx, scope.userId);
    if (owner.disciplineId !== disciplineId) {
      throw AppError.forbidden("You can only edit profiles of your discipline");
    }

    const request = await tx.profileChangeRequest.findFirst({
      where: { id: payload.requestId, userId: owner.userId },
    });
    if (request?.status !== Status.APPROVED) {
      throw AppError.forbidden(
        "This profile can only be edited with an approved change request",
      );
    }

    const changes = diffProfile(owner, payload.changes);
    const requested = new Set(
      (request.changes as unknown as IProfileChange[]).map((c) => c.field),
    );
    const extra = changes.filter((change) => !requested.has(change.field));
    if (extra.length) {
      throw AppError.forbidden(
        `The change request does not cover: ${extra.map((c) => c.field).join(", ")}`,
      );
    }

    await saveChanges(tx, owner, changes);
    await tx.profileChangeRequest.update({
      where: { id: request.id },
      data: {
        status: Status.COMPLETED,
        appliedChanges: asJson(changes),
        completedById: staff.id,
        completedAt: new Date(),
      },
    });

    return { id: request.id, status: Status.COMPLETED, applied: changes };
  });
};

export const profileChangeRequestService = {
  createRequest,
  getMyRequests,
  cancelRequest,
  getDisciplineRequests,
  approveRequest,
  rejectRequest,
  applyRequest,
};
