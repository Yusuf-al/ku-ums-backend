-- CreateEnum
CREATE TYPE "ClassChangeStatus" AS ENUM ('CANCELLED', 'MOVED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'CLASS_CANCELLED';
ALTER TYPE "NotificationType" ADD VALUE 'CLASS_MOVED';
ALTER TYPE "NotificationType" ADD VALUE 'CLASS_RESTORED';

-- AlterTable
ALTER TABLE "chat_group_members" ADD COLUMN     "mutedUntil" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "pushedAt" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "class_changes" (
    "id" TEXT NOT NULL,
    "classScheduleId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "status" "ClassChangeStatus" NOT NULL,
    "newDate" DATE,
    "newStartTime" TEXT,
    "newEndTime" TEXT,
    "newClassroomId" TEXT,
    "note" VARCHAR(200),
    "changedByTeacherId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "class_changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_devices" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "token" VARCHAR(255) NOT NULL,
    "messageTone" VARCHAR(20),
    "alertTone" VARCHAR(20),
    "vibrate" BOOLEAN NOT NULL DEFAULT true,
    "mutedKinds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tokenVersion" INTEGER NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "push_devices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "class_changes_newDate_idx" ON "class_changes"("newDate");

-- CreateIndex
CREATE UNIQUE INDEX "class_changes_classScheduleId_date_key" ON "class_changes"("classScheduleId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "class_changes_classScheduleId_newDate_key" ON "class_changes"("classScheduleId", "newDate");

-- CreateIndex
CREATE UNIQUE INDEX "push_devices_token_key" ON "push_devices"("token");

-- CreateIndex
CREATE INDEX "push_devices_userId_idx" ON "push_devices"("userId");

-- AddForeignKey
ALTER TABLE "class_changes" ADD CONSTRAINT "class_changes_classScheduleId_fkey" FOREIGN KEY ("classScheduleId") REFERENCES "class_schedules"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "class_changes" ADD CONSTRAINT "class_changes_newClassroomId_fkey" FOREIGN KEY ("newClassroomId") REFERENCES "classrooms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_devices" ADD CONSTRAINT "push_devices_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
