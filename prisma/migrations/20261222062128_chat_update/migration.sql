-- AlterTable
ALTER TABLE "chat_messages" ADD COLUMN     "fileMimeType" TEXT,
ADD COLUMN     "filePublicId" TEXT,
ADD COLUMN     "fileResourceType" TEXT,
ADD COLUMN     "fileSize" INTEGER;
