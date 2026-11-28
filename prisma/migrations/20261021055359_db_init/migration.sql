-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('STUDENT', 'TEACHER', 'STAFF');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'SUSPENDED', 'DELETED');

-- CreateEnum
CREATE TYPE "ProfileStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "EmploymentStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'RESIGNED', 'TERMINATED');

-- CreateEnum
CREATE TYPE "TermStatus" AS ENUM ('PLANNED', 'REGISTRATION_OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "CourseStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "OrganizationStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "OfferedCourseStatus" AS ENUM ('PLANNED', 'OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RoomType" AS ENUM ('CLASSROOM', 'CONFERENCE_ROOM', 'TEACHER_ROOM', 'OFFICE', 'LABORATORY', 'AUDITORIUM', 'SEMINAR_ROOM', 'LIBRARY', 'OTHER');

-- CreateEnum
CREATE TYPE "RoomStatus" AS ENUM ('AVAILABLE', 'OCCUPIED', 'UNDER_MAINTENANCE', 'UNAVAILABLE');

-- CreateEnum
CREATE TYPE "AcademicStanding" AS ENUM ('GOOD_STANDING', 'PROBATION', 'SUSPENDED', 'GRADUATED');

-- CreateEnum
CREATE TYPE "EnrollmentStatus" AS ENUM ('REGISTERED', 'IN_PROGRESS', 'COMPLETED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "AssessmentType" AS ENUM ('CONTINUOUS_ASSESSMENT', 'ATTENDANCE', 'MIDTERM', 'FINAL_EXAM', 'QUIZ', 'ASSIGNMENT', 'PRESENTATION', 'LAB', 'OTHER');

-- CreateEnum
CREATE TYPE "DesignationType" AS ENUM ('PROFESSOR', 'ASSOCIATE_PROFESSOR', 'ASSISTANT_PROFESSOR', 'LECTURER', 'GUEST_LECTURER');

-- CreateEnum
CREATE TYPE "PreviousExamType" AS ENUM ('SSC', 'DAKHIL', 'HSC', 'ALIM', 'O_LEVEL', 'A_LEVEL', 'DIPLOMA');

-- CreateTable
CREATE TABLE "course_assessment_components" (
    "id" TEXT NOT NULL,
    "offeredCourseId" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "type" "AssessmentType" NOT NULL,
    "maxMarks" DECIMAL(6,2) NOT NULL,
    "weightPercentage" DECIMAL(5,2) NOT NULL,
    "isRequired" BOOLEAN NOT NULL DEFAULT true,
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "course_assessment_components_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_assessment_marks" (
    "id" TEXT NOT NULL,
    "studentCourseResultId" TEXT NOT NULL,
    "assessmentComponentId" TEXT NOT NULL,
    "marksObtained" DECIMAL(6,2),
    "remarks" VARCHAR(500),
    "evaluatedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "course_assessment_marks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "offered_course_instructors" (
    "id" TEXT NOT NULL,
    "offeredCourseId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "isLeadInstructor" BOOLEAN NOT NULL DEFAULT false,
    "assignedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "offered_course_instructors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_buildings" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "floors" INTEGER NOT NULL,
    "location" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "academic_buildings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_terms" (
    "id" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "termNo" INTEGER NOT NULL,
    "session" VARCHAR(20) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "registrationStart" DATE,
    "registrationEnd" DATE,
    "status" "TermStatus" NOT NULL DEFAULT 'PLANNED',
    "isCurrent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "academic_terms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "classrooms" (
    "id" TEXT NOT NULL,
    "roomNo" VARCHAR(30) NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "roomType" "RoomType" NOT NULL DEFAULT 'CLASSROOM',
    "floorNo" INTEGER NOT NULL,
    "capacity" INTEGER,
    "status" "RoomStatus" NOT NULL DEFAULT 'AVAILABLE',
    "academicBuildingId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "classrooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "courses" (
    "id" TEXT NOT NULL,
    "courseCode" VARCHAR(30) NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "credit" DECIMAL(4,2) NOT NULL,
    "isOffered" BOOLEAN NOT NULL DEFAULT false,
    "status" "CourseStatus" NOT NULL DEFAULT 'ACTIVE',
    "disciplineId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "disciplines" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "description" TEXT,
    "email" VARCHAR(255),
    "phone" VARCHAR(30),
    "status" "OrganizationStatus" NOT NULL DEFAULT 'ACTIVE',
    "schoolId" TEXT NOT NULL,
    "headId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "disciplines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "offered_courses" (
    "id" TEXT NOT NULL,
    "disciplineId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "instructorIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "capacity" INTEGER,
    "status" "OfferedCourseStatus" NOT NULL DEFAULT 'PLANNED',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "offered_courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "schools" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "code" VARCHAR(30) NOT NULL,
    "description" TEXT,
    "email" VARCHAR(255),
    "phone" VARCHAR(30),
    "status" "OrganizationStatus" NOT NULL DEFAULT 'ACTIVE',
    "deanId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "schools_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "employeeNumber" VARCHAR(40) NOT NULL,
    "jobTitle" VARCHAR(120) NOT NULL,
    "joiningDate" DATE,
    "employmentStatus" "EmploymentStatus" NOT NULL DEFAULT 'ACTIVE',
    "schoolId" TEXT NOT NULL,
    "disciplineId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "staff_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_academic_profiles" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "cumulativeGpa" DECIMAL(4,2) NOT NULL DEFAULT 0,
    "totalCreditsAttempted" DECIMAL(7,2) NOT NULL DEFAULT 0,
    "totalCreditsEarned" DECIMAL(7,2) NOT NULL DEFAULT 0,
    "academicStanding" "AcademicStanding" NOT NULL DEFAULT 'GOOD_STANDING',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "student_academic_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_course_results" (
    "id" TEXT NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "offeredCourseId" TEXT NOT NULL,
    "totalMarks" DECIMAL(6,2),
    "gradePoint" DECIMAL(4,2),
    "letterGrade" VARCHAR(5),
    "creditsEarned" DECIMAL(5,2),
    "isFinalized" BOOLEAN NOT NULL DEFAULT false,
    "finalizedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "student_course_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_past_academic_profiles" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "examName" "PreviousExamType" NOT NULL,
    "passingYear" INTEGER NOT NULL,
    "gpa" DECIMAL(4,2) NOT NULL,
    "board" VARCHAR(100),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "student_past_academic_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_term_enrollments" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "status" "EnrollmentStatus" NOT NULL DEFAULT 'REGISTERED',
    "termGpa" DECIMAL(4,2),
    "cumulativeGpa" DECIMAL(4,2),
    "creditsAttempted" DECIMAL(7,2),
    "creditsEarned" DECIMAL(7,2),
    "resultPublishedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "student_term_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "students" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "studentId" VARCHAR(40) NOT NULL,
    "disciplineId" TEXT NOT NULL,
    "fatherName" TEXT NOT NULL,
    "motherName" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "upazilla" TEXT NOT NULL,
    "address" TEXT,
    "dateOfBirth" DATE NOT NULL,
    "admissionDate" DATE NOT NULL,
    "status" "ProfileStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teachers" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "employeeNumber" VARCHAR(40) NOT NULL,
    "designation" "DesignationType",
    "joiningDate" DATE,
    "employmentStatus" "EmploymentStatus" NOT NULL DEFAULT 'ACTIVE',
    "officeLocation" VARCHAR(150),
    "schoolId" TEXT NOT NULL,
    "disciplineId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "teachers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "passwordHash" VARCHAR(255) NOT NULL,
    "phone" VARCHAR(30) NOT NULL,
    "profileImage" VARCHAR(500) NOT NULL DEFAULT 'https://jeffjbutler.com//wp-content/uploads/2018/01/default-user.png',
    "role" "UserRole" NOT NULL,
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "isEmailVerified" BOOLEAN NOT NULL DEFAULT false,
    "isPhoneVerified" BOOLEAN NOT NULL DEFAULT false,
    "isFirstPasswordChanged" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "course_assessment_components_offeredCourseId_type_idx" ON "course_assessment_components"("offeredCourseId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "course_assessment_components_offeredCourseId_name_key" ON "course_assessment_components"("offeredCourseId", "name");

-- CreateIndex
CREATE INDEX "course_assessment_marks_assessmentComponentId_idx" ON "course_assessment_marks"("assessmentComponentId");

-- CreateIndex
CREATE UNIQUE INDEX "course_assessment_marks_studentCourseResultId_assessmentCom_key" ON "course_assessment_marks"("studentCourseResultId", "assessmentComponentId");

-- CreateIndex
CREATE INDEX "offered_course_instructors_teacherId_idx" ON "offered_course_instructors"("teacherId");

-- CreateIndex
CREATE UNIQUE INDEX "offered_course_instructors_offeredCourseId_teacherId_key" ON "offered_course_instructors"("offeredCourseId", "teacherId");

-- CreateIndex
CREATE UNIQUE INDEX "academic_buildings_code_key" ON "academic_buildings"("code");

-- CreateIndex
CREATE INDEX "academic_buildings_name_idx" ON "academic_buildings"("name");

-- CreateIndex
CREATE INDEX "academic_terms_year_termNo_idx" ON "academic_terms"("year", "termNo");

-- CreateIndex
CREATE INDEX "academic_terms_session_idx" ON "academic_terms"("session");

-- CreateIndex
CREATE INDEX "academic_terms_status_idx" ON "academic_terms"("status");

-- CreateIndex
CREATE UNIQUE INDEX "academic_terms_year_termNo_session_key" ON "academic_terms"("year", "termNo", "session");

-- CreateIndex
CREATE INDEX "classrooms_academicBuildingId_roomType_idx" ON "classrooms"("academicBuildingId", "roomType");

-- CreateIndex
CREATE INDEX "classrooms_status_idx" ON "classrooms"("status");

-- CreateIndex
CREATE UNIQUE INDEX "classrooms_academicBuildingId_roomNo_key" ON "classrooms"("academicBuildingId", "roomNo");

-- CreateIndex
CREATE INDEX "courses_title_idx" ON "courses"("title");

-- CreateIndex
CREATE INDEX "courses_isOffered_idx" ON "courses"("isOffered");

-- CreateIndex
CREATE UNIQUE INDEX "disciplines_headId_key" ON "disciplines"("headId");

-- CreateIndex
CREATE INDEX "disciplines_schoolId_status_idx" ON "disciplines"("schoolId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "disciplines_schoolId_name_key" ON "disciplines"("schoolId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "disciplines_schoolId_code_key" ON "disciplines"("schoolId", "code");

-- CreateIndex
CREATE INDEX "offered_courses_disciplineId_termId_idx" ON "offered_courses"("disciplineId", "termId");

-- CreateIndex
CREATE INDEX "offered_courses_termId_status_idx" ON "offered_courses"("termId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "offered_courses_courseId_termId_key" ON "offered_courses"("courseId", "termId");

-- CreateIndex
CREATE UNIQUE INDEX "schools_code_key" ON "schools"("code");

-- CreateIndex
CREATE UNIQUE INDEX "schools_deanId_key" ON "schools"("deanId");

-- CreateIndex
CREATE INDEX "schools_status_idx" ON "schools"("status");

-- CreateIndex
CREATE UNIQUE INDEX "staff_profiles_userId_key" ON "staff_profiles"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "staff_profiles_employeeNumber_key" ON "staff_profiles"("employeeNumber");

-- CreateIndex
CREATE INDEX "staff_profiles_schoolId_employmentStatus_idx" ON "staff_profiles"("schoolId", "employmentStatus");

-- CreateIndex
CREATE INDEX "staff_profiles_disciplineId_employmentStatus_idx" ON "staff_profiles"("disciplineId", "employmentStatus");

-- CreateIndex
CREATE UNIQUE INDEX "student_academic_profiles_studentId_key" ON "student_academic_profiles"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "student_course_results_enrollmentId_offeredCourseId_key" ON "student_course_results"("enrollmentId", "offeredCourseId");

-- CreateIndex
CREATE INDEX "student_past_academic_profiles_studentId_idx" ON "student_past_academic_profiles"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "student_past_academic_profiles_studentId_examName_passingYe_key" ON "student_past_academic_profiles"("studentId", "examName", "passingYear");

-- CreateIndex
CREATE INDEX "student_term_enrollments_termId_status_idx" ON "student_term_enrollments"("termId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "student_term_enrollments_studentId_termId_key" ON "student_term_enrollments"("studentId", "termId");

-- CreateIndex
CREATE UNIQUE INDEX "students_userId_key" ON "students"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "students_studentId_key" ON "students"("studentId");

-- CreateIndex
CREATE INDEX "students_status_idx" ON "students"("status");

-- CreateIndex
CREATE INDEX "students_admissionDate_idx" ON "students"("admissionDate");

-- CreateIndex
CREATE UNIQUE INDEX "teachers_userId_key" ON "teachers"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "teachers_employeeNumber_key" ON "teachers"("employeeNumber");

-- CreateIndex
CREATE INDEX "teachers_schoolId_employmentStatus_idx" ON "teachers"("schoolId", "employmentStatus");

-- CreateIndex
CREATE INDEX "teachers_disciplineId_employmentStatus_idx" ON "teachers"("disciplineId", "employmentStatus");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_role_status_idx" ON "users"("role", "status");

-- AddForeignKey
ALTER TABLE "course_assessment_components" ADD CONSTRAINT "course_assessment_components_offeredCourseId_fkey" FOREIGN KEY ("offeredCourseId") REFERENCES "offered_courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_assessment_marks" ADD CONSTRAINT "course_assessment_marks_studentCourseResultId_fkey" FOREIGN KEY ("studentCourseResultId") REFERENCES "student_course_results"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_assessment_marks" ADD CONSTRAINT "course_assessment_marks_assessmentComponentId_fkey" FOREIGN KEY ("assessmentComponentId") REFERENCES "course_assessment_components"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offered_course_instructors" ADD CONSTRAINT "offered_course_instructors_offeredCourseId_fkey" FOREIGN KEY ("offeredCourseId") REFERENCES "offered_courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offered_course_instructors" ADD CONSTRAINT "offered_course_instructors_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "teachers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classrooms" ADD CONSTRAINT "classrooms_academicBuildingId_fkey" FOREIGN KEY ("academicBuildingId") REFERENCES "academic_buildings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_disciplineId_fkey" FOREIGN KEY ("disciplineId") REFERENCES "disciplines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disciplines" ADD CONSTRAINT "disciplines_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "disciplines" ADD CONSTRAINT "disciplines_headId_fkey" FOREIGN KEY ("headId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offered_courses" ADD CONSTRAINT "offered_courses_disciplineId_fkey" FOREIGN KEY ("disciplineId") REFERENCES "disciplines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offered_courses" ADD CONSTRAINT "offered_courses_termId_fkey" FOREIGN KEY ("termId") REFERENCES "academic_terms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offered_courses" ADD CONSTRAINT "offered_courses_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schools" ADD CONSTRAINT "schools_deanId_fkey" FOREIGN KEY ("deanId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_disciplineId_fkey" FOREIGN KEY ("disciplineId") REFERENCES "disciplines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_academic_profiles" ADD CONSTRAINT "student_academic_profiles_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_course_results" ADD CONSTRAINT "student_course_results_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "student_term_enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_course_results" ADD CONSTRAINT "student_course_results_offeredCourseId_fkey" FOREIGN KEY ("offeredCourseId") REFERENCES "offered_courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_past_academic_profiles" ADD CONSTRAINT "student_past_academic_profiles_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_term_enrollments" ADD CONSTRAINT "student_term_enrollments_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_term_enrollments" ADD CONSTRAINT "student_term_enrollments_termId_fkey" FOREIGN KEY ("termId") REFERENCES "academic_terms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_disciplineId_fkey" FOREIGN KEY ("disciplineId") REFERENCES "disciplines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "students" ADD CONSTRAINT "students_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teachers" ADD CONSTRAINT "teachers_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teachers" ADD CONSTRAINT "teachers_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teachers" ADD CONSTRAINT "teachers_disciplineId_fkey" FOREIGN KEY ("disciplineId") REFERENCES "disciplines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
