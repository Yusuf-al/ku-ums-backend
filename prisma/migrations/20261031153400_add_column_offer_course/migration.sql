/*
  Warnings:

  - Added the required column `academicTerm` to the `offered_courses` table without a default value. This is not possible if the table is not empty.
  - Added the required column `academicYear` to the `offered_courses` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "offered_courses" ADD COLUMN     "academicTerm" TEXT NOT NULL,
ADD COLUMN     "academicYear" TEXT NOT NULL;
