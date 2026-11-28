-- CreateEnum
CREATE TYPE "AssignmentStatus" AS ENUM ('PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- AlterTable
ALTER TABLE "course_assessment_components" ADD COLUMN     "status" "AssignmentStatus" NOT NULL DEFAULT 'PLANNED';
