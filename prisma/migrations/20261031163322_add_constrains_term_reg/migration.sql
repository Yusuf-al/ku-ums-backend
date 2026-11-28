/*
  Warnings:

  - A unique constraint covering the columns `[academicYear,academicRegTerm]` on the table `student_term_registrations` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `academicRegTerm` to the `student_term_registrations` table without a default value. This is not possible if the table is not empty.
  - Added the required column `academicYear` to the `student_term_registrations` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "student_term_registrations" ADD COLUMN     "academicRegTerm" TEXT NOT NULL,
ADD COLUMN     "academicYear" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "student_term_registrations_academicYear_academicRegTerm_key" ON "student_term_registrations"("academicYear", "academicRegTerm");
