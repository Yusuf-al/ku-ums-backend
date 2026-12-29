-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('ANNOUNCEMENT_APPROVAL_NEEDED', 'ANNOUNCEMENT_APPROVED', 'ANNOUNCEMENT_REJECTED', 'ANNOUNCEMENT_PUBLISHED', 'RESULTS_FINALIZED', 'RESULTS_SUBMITTED', 'RESULTS_PUBLISHED', 'ASSESSMENT_CREATED', 'ASSESSMENT_UPDATED', 'EXAM_ROUTINE_PUBLISHED', 'EXAM_ROUTINE_CHANGED', 'REGISTRATION_OPENED', 'REGISTRATION_APPROVED', 'REGISTRATION_REJECTED');

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "message" VARCHAR(500) NOT NULL,
    "link" VARCHAR(255) NOT NULL,
    "entityId" TEXT,
    "isRead" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notifications_userId_createdAt_idx" ON "notifications"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "notifications_userId_isRead_idx" ON "notifications"("userId", "isRead");

-- CreateIndex
CREATE INDEX "notifications_entityId_type_idx" ON "notifications"("entityId", "type");

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
