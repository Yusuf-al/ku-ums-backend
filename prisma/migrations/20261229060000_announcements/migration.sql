-- CreateEnum
CREATE TYPE "AnnouncementScope" AS ENUM ('ADMISSION_SESSION', 'DISCIPLINE', 'SCHOOL', 'UNIVERSITY');

-- CreateEnum
CREATE TYPE "AnnouncementStatus" AS ENUM ('PENDING_APPROVAL', 'PUBLISHED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "AnnouncementAuthority" AS ENUM ('STAFF', 'DISCIPLINE_HEAD', 'SCHOOL_DEAN', 'SUPER_ADMIN');

-- CreateEnum
CREATE TYPE "AnnouncementDecision" AS ENUM ('WAITING', 'PENDING', 'APPROVED', 'REJECTED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "AnnouncementAttachmentKind" AS ENUM ('DOCUMENT', 'IMAGE');

-- CreateTable
CREATE TABLE "announcements" (
    "id" TEXT NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "content" TEXT NOT NULL,
    "excerpt" VARCHAR(300) NOT NULL,
    "scope" "AnnouncementScope" NOT NULL,
    "admissionSession" VARCHAR(40),
    "disciplineId" TEXT,
    "schoolId" TEXT,
    "status" "AnnouncementStatus" NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "postedAs" "AnnouncementAuthority" NOT NULL,
    "authorId" TEXT NOT NULL,
    "publishedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement_approvals" (
    "id" TEXT NOT NULL,
    "announcementId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "step" INTEGER NOT NULL,
    "level" "AnnouncementAuthority" NOT NULL,
    "disciplineId" TEXT,
    "schoolId" TEXT,
    "decision" "AnnouncementDecision" NOT NULL,
    "decidedById" TEXT,
    "decidedAt" TIMESTAMPTZ(3),
    "remarks" VARCHAR(500),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "announcement_approvals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcement_attachments" (
    "id" TEXT NOT NULL,
    "announcementId" TEXT,
    "uploadedById" TEXT NOT NULL,
    "kind" "AnnouncementAttachmentKind" NOT NULL,
    "fileUrl" VARCHAR(500) NOT NULL,
    "filePublicId" VARCHAR(255) NOT NULL,
    "fileName" VARCHAR(255) NOT NULL,
    "fileMimeType" VARCHAR(120) NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "announcement_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "announcements_status_scope_publishedAt_idx" ON "announcements"("status", "scope", "publishedAt");

-- CreateIndex
CREATE INDEX "announcements_authorId_status_idx" ON "announcements"("authorId", "status");

-- CreateIndex
CREATE INDEX "announcements_disciplineId_status_idx" ON "announcements"("disciplineId", "status");

-- CreateIndex
CREATE INDEX "announcements_schoolId_status_idx" ON "announcements"("schoolId", "status");

-- CreateIndex
CREATE INDEX "announcement_approvals_decision_level_idx" ON "announcement_approvals"("decision", "level");

-- CreateIndex
CREATE INDEX "announcement_approvals_decidedById_decidedAt_idx" ON "announcement_approvals"("decidedById", "decidedAt");

-- CreateIndex
CREATE UNIQUE INDEX "announcement_approvals_announcementId_revision_step_key" ON "announcement_approvals"("announcementId", "revision", "step");

-- CreateIndex
CREATE INDEX "announcement_attachments_announcementId_idx" ON "announcement_attachments"("announcementId");

-- CreateIndex
CREATE INDEX "announcement_attachments_uploadedById_announcementId_idx" ON "announcement_attachments"("uploadedById", "announcementId");

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_disciplineId_fkey" FOREIGN KEY ("disciplineId") REFERENCES "disciplines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_approvals" ADD CONSTRAINT "announcement_approvals_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_approvals" ADD CONSTRAINT "announcement_approvals_disciplineId_fkey" FOREIGN KEY ("disciplineId") REFERENCES "disciplines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_approvals" ADD CONSTRAINT "announcement_approvals_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_approvals" ADD CONSTRAINT "announcement_approvals_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_attachments" ADD CONSTRAINT "announcement_attachments_announcementId_fkey" FOREIGN KEY ("announcementId") REFERENCES "announcements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcement_attachments" ADD CONSTRAINT "announcement_attachments_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
