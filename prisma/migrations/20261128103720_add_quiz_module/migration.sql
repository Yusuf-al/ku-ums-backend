/*
  Warnings:

  - You are about to drop the column `offeredCourseId` on the `quizzes` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[assessmentId]` on the table `quizzes` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "quizzes" DROP CONSTRAINT "quizzes_offeredCourseId_fkey";

-- DropIndex
DROP INDEX "quizzes_assessmentId_idx";

-- DropIndex
DROP INDEX "quizzes_offeredCourseId_status_idx";

-- DropIndex
DROP INDEX "quizzes_startAt_endAt_idx";

-- AlterTable
ALTER TABLE "quizzes" DROP COLUMN "offeredCourseId";

-- CreateIndex
CREATE UNIQUE INDEX "quizzes_assessmentId_key" ON "quizzes"("assessmentId");

-- CreateIndex
CREATE INDEX "quizzes_status_startAt_endAt_idx" ON "quizzes"("status", "startAt", "endAt");
