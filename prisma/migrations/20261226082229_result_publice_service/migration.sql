-- CreateEnum
CREATE TYPE "ResultReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'RETURNED');

-- CreateEnum
CREATE TYPE "DisciplineResultStatus" AS ENUM ('SUBMITTED', 'RETURNED');

-- DropForeignKey
ALTER TABLE "chat_groups" DROP CONSTRAINT "chat_groups_offeredCourseId_fkey";

-- DropForeignKey
ALTER TABLE "student_course_results" DROP CONSTRAINT "student_course_results_offeredCourseId_fkey";

-- AlterTable
ALTER TABLE "academic_terms" ADD COLUMN     "completedAt" TIMESTAMPTZ(3),
ADD COLUMN     "resultsPublishedAt" TIMESTAMPTZ(3),
ADD COLUMN     "resultsPublishedById" TEXT;

-- AlterTable
ALTER TABLE "chat_groups" ALTER COLUMN "offeredCourseId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "student_course_results" ADD COLUMN     "assessmentBreakdown" JSONB,
ADD COLUMN     "courseCode" VARCHAR(30),
ADD COLUMN     "courseCredit" DECIMAL(4,2),
ADD COLUMN     "courseTitle" VARCHAR(200),
ADD COLUMN     "returnRemarks" VARCHAR(500),
ALTER COLUMN "offeredCourseId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "student_term_enrollments" ADD COLUMN     "reviewRemarks" VARCHAR(500),
ADD COLUMN     "reviewStatus" "ResultReviewStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "reviewedAt" TIMESTAMPTZ(3),
ADD COLUMN     "reviewedById" TEXT;

-- CreateTable
CREATE TABLE "discipline_term_results" (
    "id" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "disciplineId" TEXT NOT NULL,
    "status" "DisciplineResultStatus" NOT NULL,
    "submittedById" TEXT,
    "submittedAt" TIMESTAMPTZ(3),
    "returnedById" TEXT,
    "returnedAt" TIMESTAMPTZ(3),
    "remarks" VARCHAR(500),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "discipline_term_results_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "discipline_term_results_disciplineId_idx" ON "discipline_term_results"("disciplineId");

-- CreateIndex
CREATE UNIQUE INDEX "discipline_term_results_termId_disciplineId_key" ON "discipline_term_results"("termId", "disciplineId");

-- AddForeignKey
ALTER TABLE "chat_groups" ADD CONSTRAINT "chat_groups_offeredCourseId_fkey" FOREIGN KEY ("offeredCourseId") REFERENCES "offered_courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discipline_term_results" ADD CONSTRAINT "discipline_term_results_termId_fkey" FOREIGN KEY ("termId") REFERENCES "academic_terms"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discipline_term_results" ADD CONSTRAINT "discipline_term_results_disciplineId_fkey" FOREIGN KEY ("disciplineId") REFERENCES "disciplines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_course_results" ADD CONSTRAINT "student_course_results_offeredCourseId_fkey" FOREIGN KEY ("offeredCourseId") REFERENCES "offered_courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;
