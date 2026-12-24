/*
  Warnings:

  - A unique constraint covering the columns `[offeredCourseId,examType]` on the table `exam_session_courses` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "exam_session_courses_examSessionId_offeredCourseId_key";

-- DropIndex
DROP INDEX "exam_session_courses_offeredCourseId_examType_examSessionId_key";

-- DropIndex
DROP INDEX "exam_session_courses_offeredCourseId_idx";

-- CreateIndex
CREATE INDEX "exam_session_courses_examSessionId_idx" ON "exam_session_courses"("examSessionId");

-- CreateIndex
CREATE UNIQUE INDEX "exam_session_courses_offeredCourseId_examType_key" ON "exam_session_courses"("offeredCourseId", "examType");
