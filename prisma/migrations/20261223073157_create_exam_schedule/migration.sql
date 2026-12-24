-- CreateEnum
CREATE TYPE "ExamType" AS ENUM ('MIDTERM', 'FINAL', 'QUIZ', 'LAB', 'VIVA', 'IMPROVEMENT', 'RETAKE', 'OTHER');

-- CreateEnum
CREATE TYPE "ExamScheduleStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AcademicCalendarDayType" AS ENUM ('HOLIDAY', 'NON_EXAM_DAY', 'EXAM_DAY', 'BLOCKED');

-- CreateTable
CREATE TABLE "academic_calendar_days" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "type" "AcademicCalendarDayType" NOT NULL,
    "title" VARCHAR(150),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "academic_calendar_days_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_rooms" (
    "id" TEXT NOT NULL,
    "buildingNumber" VARCHAR(50) NOT NULL,
    "roomNumber" VARCHAR(50) NOT NULL,
    "capacity" INTEGER NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "exam_rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_sessions" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "examDate" DATE NOT NULL,
    "startTime" TIMESTAMPTZ(3) NOT NULL,
    "endTime" TIMESTAMPTZ(3) NOT NULL,
    "status" "ExamScheduleStatus" NOT NULL DEFAULT 'DRAFT',
    "title" VARCHAR(150),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "exam_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "exam_session_courses" (
    "id" TEXT NOT NULL,
    "examSessionId" TEXT NOT NULL,
    "offeredCourseId" TEXT NOT NULL,
    "examType" "ExamType" NOT NULL DEFAULT 'FINAL',

    CONSTRAINT "exam_session_courses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "academic_calendar_days_date_key" ON "academic_calendar_days"("date");

-- CreateIndex
CREATE UNIQUE INDEX "exam_rooms_buildingNumber_roomNumber_key" ON "exam_rooms"("buildingNumber", "roomNumber");

-- CreateIndex
CREATE INDEX "exam_sessions_roomId_examDate_idx" ON "exam_sessions"("roomId", "examDate");

-- CreateIndex
CREATE INDEX "exam_sessions_examDate_startTime_endTime_idx" ON "exam_sessions"("examDate", "startTime", "endTime");

-- CreateIndex
CREATE INDEX "exam_session_courses_offeredCourseId_idx" ON "exam_session_courses"("offeredCourseId");

-- CreateIndex
CREATE UNIQUE INDEX "exam_session_courses_examSessionId_offeredCourseId_key" ON "exam_session_courses"("examSessionId", "offeredCourseId");

-- CreateIndex
CREATE UNIQUE INDEX "exam_session_courses_offeredCourseId_examType_examSessionId_key" ON "exam_session_courses"("offeredCourseId", "examType", "examSessionId");

-- AddForeignKey
ALTER TABLE "exam_sessions" ADD CONSTRAINT "exam_sessions_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "exam_rooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_session_courses" ADD CONSTRAINT "exam_session_courses_examSessionId_fkey" FOREIGN KEY ("examSessionId") REFERENCES "exam_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "exam_session_courses" ADD CONSTRAINT "exam_session_courses_offeredCourseId_fkey" FOREIGN KEY ("offeredCourseId") REFERENCES "offered_courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
