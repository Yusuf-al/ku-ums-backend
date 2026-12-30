import { TermRegistrationStatus } from "../../../generated/prisma/client";

export interface IFeeItem {
  label: string;
  amount: number;
}

export interface IPaymentCourse {
  courseCode: string;
  title: string;
  credits: number;
}

/** A bill, and once it is paid also the payment slip */
export interface ITermPayment {
  id: string;
  slipNo: string;
  status: "UNPAID" | "PAID";
  termName: string;
  academicSession: string;
  academicYear: string;
  academicTerm: string;
  studentId: string;
  studentName: string;
  disciplineName: string;
  admissionSession: string | null;
  credits: number;
  courses: IPaymentCourse[];
  feeItems: IFeeItem[];
  amount: number;
  paidAt: Date | null;
  method: string | null;
  transactionId: string | null;
}

export interface IMyPayment extends ITermPayment {
  registrationStatus: TermRegistrationStatus | null;
}

export interface IManagedPayment extends ITermPayment {
  needsReview: boolean;
}

export interface ITermPaymentQuery {
  page?: string;
  limit?: string;
  searchTerm?: string;
  admissionSession?: string;
  academicYear?: string;
  /** Super admin only. Staff always get their own discipline */
  disciplineId?: string;
}

export type PaymentClient = "web" | "app";

/** What the student is told after coming back from the payment page */
export type PaymentOutcome = "paid" | "failed" | "cancelled" | "pending";
