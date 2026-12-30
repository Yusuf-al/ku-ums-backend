import httpStatus from "http-status";
import {
  PaymentAttemptStatus,
  Prisma,
  TermPayment,
  TermPaymentStatus,
} from "../../../generated/prisma/client";
import config from "../../config";
import AppError from "../../errors/AppError";
import { prisma } from "../../lib/prisma";
import { DisciplineScope } from "../../utils/disciplineScope";
import {
  buildPaginationMeta,
  calculatePagination,
} from "../../utils/paginationHelper";
import {
  ACTIVE_REGISTRATION_STATUSES,
  ACTIVE_TERM_STATUSES,
} from "../../utils/termLifecycle";
import {
  createGatewaySession,
  findPaymentOf,
  isGatewayReady,
  isPaidStatus,
  validatePayment,
} from "./payment.gateway";
import {
  IFeeItem,
  IManagedPayment,
  IMyPayment,
  IPaymentCourse,
  ITermPayment,
  ITermPaymentQuery,
  PaymentClient,
  PaymentOutcome,
} from "./payment.interface";
import { makePaymentCode } from "./payment.lifecycle";

/** Completing a term makes it no longer current */
const activeTerm = {
  isCurrent: true,
  completedAt: null,
  status: { in: ACTIVE_TERM_STATUSES },
} satisfies Prisma.AcademicTermWhereInput;

const toPayment = (payment: TermPayment): ITermPayment => ({
  id: payment.id,
  slipNo: payment.slipNo,
  status: payment.status,
  termName: payment.termName,
  academicSession: payment.academicSession,
  academicYear: payment.academicYear,
  academicTerm: payment.academicTerm,
  studentId: payment.studentUid,
  studentName: payment.studentName,
  disciplineName: payment.disciplineName,
  admissionSession: payment.admissionSession,
  credits: Number(payment.credits),
  courses: payment.courses as unknown as IPaymentCourse[],
  feeItems: payment.feeItems as unknown as IFeeItem[],
  amount: Number(payment.amount),
  paidAt: payment.paidAt,
  method: payment.method,
  transactionId: payment.transactionId,
});

const toManagedPayment = (payment: TermPayment): IManagedPayment => ({
  ...toPayment(payment),
  needsReview: payment.needsReview,
});

/** Every app and page asks this first, so one setting on the server hides it all */
const getConfig = () => ({
  enabled: config.payment.enabled,
  canPayOnline: config.payment.enabled && isGatewayReady(),
});

/* ---------- Student ---------- */

const getMyCurrentPayment = async (
  studentId: string,
): Promise<IMyPayment | null> => {
  const payment = await prisma.termPayment.findFirst({
    where: { studentId, archivedAt: null, term: activeTerm },
    include: { registration: { select: { status: true } } },
  });

  return payment
    ? {
        ...toPayment(payment),
        registrationStatus: payment.registration?.status ?? null,
      }
    : null;
};

/** All terms, completed ones too */
const getMySlips = async (studentId: string) => {
  const payments = await prisma.termPayment.findMany({
    where: { studentId, status: TermPaymentStatus.PAID },
    orderBy: { paidAt: "desc" },
  });
  return payments.map(toPayment);
};

/** The default of 5 seconds is too short when the database is far from the server */
const TX_OPTIONS = { maxWait: 10_000, timeout: 30_000 };

const callbackUrl =
  (client: PaymentClient) =>
  (event: "success" | "fail" | "cancel" | "ipn"): string =>
    `${config.payment.api_url}/api/v1/payment/${
      event === "ipn" ? "ipn" : `callback/${event}?client=${client}`
    }`;

/** Opens the payment page of the student's own bill. The amount is never sent by the client */
const startPayment = async (studentId: string, client: PaymentClient) => {
  if (!isGatewayReady()) {
    throw new AppError(
      httpStatus.SERVICE_UNAVAILABLE,
      "Online payment is not set up yet. Contact your discipline office",
    );
  }

  const payment = await prisma.termPayment.findFirst({
    where: { studentId, archivedAt: null, term: activeTerm },
    include: {
      registration: { select: { status: true } },
      attempts: { where: { status: PaymentAttemptStatus.INITIATED } },
      student: {
        select: {
          address: true,
          district: true,
          user: { select: { name: true, email: true, phone: true } },
        },
      },
    },
  });

  if (!payment) {
    throw AppError.notFound("You have no term fee to pay");
  }
  if (payment.status === TermPaymentStatus.PAID) {
    throw AppError.conflict("You have already paid the fee of this term");
  }
  if (
    !payment.registration ||
    !ACTIVE_REGISTRATION_STATUSES.includes(payment.registration.status)
  ) {
    throw AppError.conflict(
      "Your registration is not active, so there is nothing to pay",
    );
  }

  // The student may have paid and closed the page too early. Never ask twice
  for (const { tranId } of payment.attempts) {
    const paid = await findPaymentOf(tranId);
    if (paid?.val_id && (await settlePayment(paid.val_id, tranId)) === "paid") {
      throw AppError.conflict(
        "Your earlier payment has just been confirmed. You do not need to pay again",
      );
    }
  }

  const { user, address, district } = payment.student;
  const { tranId } = await prisma.termPaymentAttempt.create({
    data: { paymentId: payment.id, tranId: makePaymentCode("T") },
  });

  const paymentUrl = await createGatewaySession({
    tranId,
    amount: Number(payment.amount),
    callbackUrl: callbackUrl(client),
    customer: {
      name: user.name,
      email: user.email,
      phone: user.phone,
      address: address || district || "Khulna University",
    },
  });
  return { paymentUrl };
};

/**
 * For the list of registration requests: registration id -> its bill.
 * null while the module is off, so that list stays as it was.
 */
const getPaymentsOfRegistrations = async (registrationIds: string[]) => {
  if (!config.payment.enabled) return null;

  const payments = await prisma.termPayment.findMany({
    where: { registrationId: { in: registrationIds } },
  });
  return new Map(
    payments.map((payment): [string | null, IManagedPayment] => [
      payment.registrationId,
      toManagedPayment(payment),
    ]),
  );
};

/* ---------- Gateway ---------- */

/**
 * Marks a bill as paid. The success page, the IPN and startPayment can all report the
 * same payment, at the same moment, so it must be safe to run more than once.
 */
const settlePayment = async (
  valId: string,
  expectedTranId?: string,
): Promise<PaymentOutcome> => {
  const paid = await validatePayment(valId);
  const { tran_id: tranId } = paid;
  if (
    !isPaidStatus(paid.status) ||
    !tranId ||
    (expectedTranId && tranId !== expectedTranId)
  ) {
    return "failed";
  }

  return prisma.$transaction(async (tx) => {
    const attempt = await tx.termPaymentAttempt.findUnique({
      where: { tranId },
      select: { id: true, paymentId: true },
    });
    if (!attempt) return "failed";

    await tx.$queryRaw`SELECT "id" FROM "term_payments" WHERE "id" = ${attempt.paymentId} FOR UPDATE`;
    const payment = await tx.termPayment.findUniqueOrThrow({
      where: { id: attempt.paymentId },
      include: { attempts: { where: { id: attempt.id } } },
    });

    if (
      paid.currency !== "BDT" ||
      Number(paid.amount) !== Number(payment.amount)
    ) {
      console.error(
        `Payment ${tranId}: got ${paid.amount} ${paid.currency}, expected ${payment.amount} BDT`,
      );
      return "failed";
    }

    const known = payment.attempts[0]?.status;
    if (
      known === PaymentAttemptStatus.SUCCESS ||
      known === PaymentAttemptStatus.DUPLICATE
    ) {
      return "paid";
    }

    const isSecond = payment.status === TermPaymentStatus.PAID;
    const method = paid.card_type?.slice(0, 100);
    await tx.termPaymentAttempt.update({
      where: { id: attempt.id },
      data: {
        status: isSecond
          ? PaymentAttemptStatus.DUPLICATE
          : PaymentAttemptStatus.SUCCESS,
        valId: valId.slice(0, 100),
        method,
      },
    });

    if (isSecond) {
      console.error(
        `Payment ${tranId}: bill ${payment.slipNo} was already paid, refund it`,
      );
      await tx.termPayment.update({
        where: { id: payment.id },
        data: { needsReview: true },
      });
      return "paid";
    }

    await tx.termPayment.update({
      where: { id: payment.id },
      data: {
        status: TermPaymentStatus.PAID,
        paidAt: new Date(),
        method,
        transactionId: (paid.bank_tran_id || tranId).slice(0, 100),
        needsReview: String(paid.risk_level) === "1",
      },
    });
    return "paid";
  }, TX_OPTIONS);
};

/** Anyone can call this address, so it can never undo or confirm a payment */
const closeAttempt = async (
  tranId: string | undefined,
  outcome: "failed" | "cancelled",
): Promise<PaymentOutcome> => {
  if (tranId) {
    await prisma.termPaymentAttempt.updateMany({
      where: { tranId, status: PaymentAttemptStatus.INITIATED },
      data: {
        status:
          outcome === "failed"
            ? PaymentAttemptStatus.FAILED
            : PaymentAttemptStatus.CANCELLED,
      },
    });
  }
  return outcome;
};

/* ---------- Staff and super admin ---------- */

/** Paid ones, and unpaid ones of registrations that still count */
const managedPayments = (
  scope: DisciplineScope,
  termId: string,
): Prisma.TermPaymentWhereInput => ({
  termId,
  archivedAt: null,
  ...(scope && { student: { disciplineId: scope } }),
  OR: [
    { status: TermPaymentStatus.PAID },
    { registration: { status: { in: ACTIVE_REGISTRATION_STATUSES } } },
  ],
});

/** The current term only: which term is never part of the request */
const getTermPayments = async (
  query: ITermPaymentQuery,
  scope: DisciplineScope,
) => {
  const pagination = calculatePagination(query);
  const term = await prisma.academicTerm.findFirst({
    where: activeTerm,
    select: { id: true, name: true, academicSession: true },
  });

  if (!term) {
    return {
      data: {
        term: null,
        summary: { paid: 0, unpaid: 0, collected: 0 },
        admissionSessions: [],
        payments: [],
      },
      meta: buildPaginationMeta(0, pagination),
    };
  }

  const inScope = managedPayments(scope, term.id);
  const { searchTerm, admissionSession, academicYear, disciplineId } = query;
  const text = searchTerm?.trim();
  const where: Prisma.TermPaymentWhereInput = {
    AND: [
      inScope,
      // Staff cannot widen or change their discipline: inScope always applies too
      disciplineId ? { student: { disciplineId } } : {},
      admissionSession ? { student: { admissionSession } } : {},
      academicYear ? { academicYear } : {},
      text
        ? {
            student: {
              OR: [
                { studentId: { contains: text, mode: "insensitive" } },
                { user: { name: { contains: text, mode: "insensitive" } } },
              ],
            },
          }
        : {},
    ],
  };

  const [payments, groups, sessions] = await Promise.all([
    prisma.termPayment.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      skip: pagination.skip,
      take: pagination.limit,
    }),
    prisma.termPayment.groupBy({
      by: ["status"],
      where,
      _count: { _all: true },
      _sum: { amount: true },
    }),
    prisma.student.findMany({
      where: {
        admissionSession: { not: null },
        termPayments: { some: inScope },
      },
      distinct: ["admissionSession"],
      orderBy: { admissionSession: "asc" },
      select: { admissionSession: true },
    }),
  ]);

  const paid = groups.find((g) => g.status === TermPaymentStatus.PAID);
  const unpaid = groups.find((g) => g.status === TermPaymentStatus.UNPAID);
  const paidCount = paid?._count._all ?? 0;
  const unpaidCount = unpaid?._count._all ?? 0;

  return {
    data: {
      term,
      summary: {
        paid: paidCount,
        unpaid: unpaidCount,
        collected: Number(paid?._sum.amount ?? 0),
      },
      admissionSessions: sessions.map((s) => s.admissionSession as string),
      payments: payments.map(toManagedPayment),
    },
    meta: buildPaginationMeta(paidCount + unpaidCount, pagination),
  };
};

export const paymentService = {
  getPaymentsOfRegistrations,
  getConfig,
  getMyCurrentPayment,
  getMySlips,
  startPayment,
  settlePayment,
  closeAttempt,
  getTermPayments,
};
