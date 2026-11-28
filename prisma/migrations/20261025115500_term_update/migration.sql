/*
  Warnings:

  - You are about to drop the column `session` on the `academic_terms` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[year,termNo,academicSession]` on the table `academic_terms` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `academicSession` to the `academic_terms` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "academic_terms_session_idx";

-- DropIndex
DROP INDEX "academic_terms_year_termNo_session_key";

-- AlterTable
ALTER TABLE "academic_terms" DROP COLUMN "session",
ADD COLUMN     "academicSession" VARCHAR(20) NOT NULL,
ALTER COLUMN "endDate" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "academic_terms_academicSession_idx" ON "academic_terms"("academicSession");

-- CreateIndex
CREATE UNIQUE INDEX "academic_terms_year_termNo_academicSession_key" ON "academic_terms"("year", "termNo", "academicSession");
