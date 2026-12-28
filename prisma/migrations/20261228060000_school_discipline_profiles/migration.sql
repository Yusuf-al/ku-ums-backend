-- AlterTable
ALTER TABLE "disciplines" ADD COLUMN     "overview" JSONB;

-- AlterTable
ALTER TABLE "schools" ADD COLUMN     "location" VARCHAR(255);
