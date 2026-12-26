/*
  Warnings:

  - You are about to drop the column `weightPercentage` on the `course_assessment_components` table. All the data in the column will be lost.

*/
-- CreateEnum
CREATE TYPE "AssessmentSection" AS ENUM ('SECTION_1', 'SECTION_2');

-- AlterEnum
ALTER TYPE "AssessmentType" ADD VALUE 'VIVA';

-- AlterTable
ALTER TABLE "course_assessment_components" DROP COLUMN "weightPercentage",
ADD COLUMN     "section" "AssessmentSection";
