-- AlterTable
ALTER TABLE "student_course_results" ADD COLUMN     "attendanceMarksOverride" DECIMAL(4,2),
ADD COLUMN     "attendanceOverriddenAt" TIMESTAMPTZ(3),
ADD COLUMN     "attendanceOverriddenById" TEXT,
ADD COLUMN     "autoAttendanceMarks" DECIMAL(4,2),
ADD COLUMN     "finalExamMarks" DECIMAL(4,2);
