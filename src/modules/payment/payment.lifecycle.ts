import { randomBytes } from "crypto";
import { Prisma, TermPaymentStatus } from "../../../generated/prisma/client";
import config from "../../config";
import AppError from "../../errors/AppError";
import { calculateFees } from "./payment.fees";

// Where payments touch registration, approval and completing a term. Each function
// does nothing while the module is off, so its tables do not even have to exist.

type Tx = Prisma.TransactionClient;

/** Slip number and transaction id. The gateway allows 30 characters */
export const makePaymentCode = (prefix: string) =>
  `${prefix}${Date.now().toString(36)}${randomBytes(5).toString("hex")}`.toUpperCase();

/** Part of registering: there is never a new registration without its bill */
export const createTermBill = async (tx: Tx, registrationId: string) => {
  if (!config.payment.enabled) return;

  const registration = await tx.studentTermRegistration.findUniqueOrThrow({
    where: { id: registrationId },
    select: {
      studentId: true,
      academicTermId: true,
      academicYear: true,
      academicRegTerm: true,
      academicTerm: { select: { name: true, academicSession: true } },
      student: {
        select: {
          studentId: true,
          admissionSession: true,
          user: { select: { name: true } },
          discipline: { select: { name: true } },
        },
      },
      courses: {
        select: {
          offeredCourse: {
            select: {
              course: {
                select: { courseCode: true, title: true, credit: true },
              },
            },
          },
        },
      },
    },
  });
  const { student, academicTerm } = registration;

  const courses = registration.courses.map(({ offeredCourse: { course } }) => ({
    courseCode: course.courseCode,
    title: course.title,
    credits: Number(course.credit),
  }));
  const credits =
    Math.round(courses.reduce((sum, c) => sum + c.credits, 0) * 100) / 100;

  await tx.termPayment.create({
    data: {
      slipNo: makePaymentCode("KU"),
      studentId: registration.studentId,
      termId: registration.academicTermId,
      registrationId,
      termName: academicTerm.name,
      academicSession: academicTerm.academicSession,
      academicYear: registration.academicYear,
      academicTerm: registration.academicRegTerm,
      studentUid: student.studentId,
      studentName: student.user.name,
      disciplineName: student.discipline.name,
      admissionSession: student.admissionSession,
      credits,
      courses,
      ...calculateFees(credits),
    } as unknown as Prisma.TermPaymentUncheckedCreateInput, // typed JSON columns
  });
};

/** Registrations from before the module was switched on have no bill and pass */
export const assertTermFeePaid = async (tx: Tx, registrationIds: string[]) => {
  const { enabled, required_for_approval } = config.payment;
  if (!enabled || !required_for_approval) return;

  const unpaid = await tx.termPayment.count({
    where: {
      registrationId: { in: registrationIds },
      status: TermPaymentStatus.UNPAID,
    },
  });
  if (unpaid > 0) {
    throw AppError.conflict(
      `${unpaid} selected student(s) have not paid the term fee yet`,
    );
  }
};

export const countPaymentSlips = async (tx: Tx, termId: string) =>
  config.payment.enabled
    ? tx.termPayment.count({
        where: { termId, status: TermPaymentStatus.PAID },
      })
    : null;

/**
 * Hidden from staff and super admin, never deleted. Unpaid bills are kept as well:
 * the gateway can still report a payment that was made just before.
 */
export const archiveTermPayments = async (tx: Tx, termId: string) => {
  if (!config.payment.enabled) return;

  await tx.termPayment.updateMany({
    where: { termId, archivedAt: null },
    data: { archivedAt: new Date() },
  });
};
