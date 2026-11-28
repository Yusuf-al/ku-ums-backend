/*
  Warnings:

  - A unique constraint covering the columns `[disciplineId,courseId,termId]` on the table `offered_courses` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "offered_courses_courseId_termId_key";

-- CreateIndex
CREATE INDEX "offered_courses_courseId_termId_idx" ON "offered_courses"("courseId", "termId");

-- CreateIndex
CREATE UNIQUE INDEX "offered_courses_disciplineId_courseId_termId_key" ON "offered_courses"("disciplineId", "courseId", "termId");
