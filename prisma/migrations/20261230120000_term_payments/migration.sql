-- Only new tables and types: nothing that exists is changed
-- CreateEnum
CREATE TYPE "TermPaymentStatus" AS ENUM ('UNPAID', 'PAID');

-- CreateEnum
CREATE TYPE "PaymentAttemptStatus" AS ENUM ('INITIATED', 'SUCCESS', 'FAILED', 'CANCELLED', 'DUPLICATE');

-- CreateTable
CREATE TABLE "term_payments" (
    "id" TEXT NOT NULL,
    "slipNo" VARCHAR(30) NOT NULL,
    "studentId" TEXT NOT NULL,
    "termId" TEXT,
    "registrationId" TEXT,
    "termName" VARCHAR(100) NOT NULL,
    "academicSession" VARCHAR(20) NOT NULL,
    "academicYear" VARCHAR(20) NOT NULL,
    "academicTerm" VARCHAR(20) NOT NULL,
    "studentUid" VARCHAR(40) NOT NULL,
    "studentName" VARCHAR(150) NOT NULL,
    "disciplineName" VARCHAR(150) NOT NULL,
    "admissionSession" TEXT,
    "credits" DECIMAL(6,2) NOT NULL,
    "courses" JSONB NOT NULL,
    "feeItems" JSONB NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "status" "TermPaymentStatus" NOT NULL DEFAULT 'UNPAID',
    "paidAt" TIMESTAMPTZ(3),
    "method" VARCHAR(100),
    "transactionId" VARCHAR(100),
    "needsReview" BOOLEAN NOT NULL DEFAULT false,
    "archivedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "term_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "term_payment_attempts" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "tranId" VARCHAR(30) NOT NULL,
    "status" "PaymentAttemptStatus" NOT NULL DEFAULT 'INITIATED',
    "valId" VARCHAR(100),
    "method" VARCHAR(100),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "term_payment_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "term_payments_slipNo_key" ON "term_payments"("slipNo");

-- CreateIndex
CREATE UNIQUE INDEX "term_payments_registrationId_key" ON "term_payments"("registrationId");

-- CreateIndex
CREATE INDEX "term_payments_termId_archivedAt_status_idx" ON "term_payments"("termId", "archivedAt", "status");

-- CreateIndex
CREATE UNIQUE INDEX "term_payments_studentId_termId_key" ON "term_payments"("studentId", "termId");

-- CreateIndex
CREATE UNIQUE INDEX "term_payment_attempts_tranId_key" ON "term_payment_attempts"("tranId");

-- CreateIndex
CREATE INDEX "term_payment_attempts_paymentId_status_idx" ON "term_payment_attempts"("paymentId", "status");

-- AddForeignKey
ALTER TABLE "term_payments" ADD CONSTRAINT "term_payments_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "term_payments" ADD CONSTRAINT "term_payments_termId_fkey" FOREIGN KEY ("termId") REFERENCES "academic_terms"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "term_payments" ADD CONSTRAINT "term_payments_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "student_term_registrations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "term_payment_attempts" ADD CONSTRAINT "term_payment_attempts_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "term_payments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
