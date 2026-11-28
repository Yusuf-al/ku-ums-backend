-- CreateEnum
CREATE TYPE "TermRegistrationStatus" AS ENUM ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "student_term_registration_courses" (
    "id" TEXT NOT NULL,
    "registrationId" TEXT NOT NULL,
    "offeredCourseId" TEXT NOT NULL,
    "registeredAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "student_term_registration_courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_term_registrations" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "academicTermId" TEXT NOT NULL,
    "status" "TermRegistrationStatus" NOT NULL DEFAULT 'DRAFT',
    "registeredAt" TIMESTAMPTZ(3),
    "approvedAt" TIMESTAMPTZ(3),
    "remarks" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "student_term_registrations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "student_term_registration_courses_offeredCourseId_idx" ON "student_term_registration_courses"("offeredCourseId");

-- CreateIndex
CREATE UNIQUE INDEX "student_term_registration_courses_registrationId_offeredCou_key" ON "student_term_registration_courses"("registrationId", "offeredCourseId");

-- CreateIndex
CREATE INDEX "student_term_registrations_academicTermId_status_idx" ON "student_term_registrations"("academicTermId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "student_term_registrations_studentId_academicTermId_key" ON "student_term_registrations"("studentId", "academicTermId");

-- AddForeignKey
ALTER TABLE "student_term_registration_courses" ADD CONSTRAINT "student_term_registration_courses_registrationId_fkey" FOREIGN KEY ("registrationId") REFERENCES "student_term_registrations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_term_registration_courses" ADD CONSTRAINT "student_term_registration_courses_offeredCourseId_fkey" FOREIGN KEY ("offeredCourseId") REFERENCES "offered_courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_term_registrations" ADD CONSTRAINT "student_term_registrations_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_term_registrations" ADD CONSTRAINT "student_term_registrations_academicTermId_fkey" FOREIGN KEY ("academicTermId") REFERENCES "academic_terms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
