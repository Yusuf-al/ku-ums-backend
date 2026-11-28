/*
  Warnings:

  - You are about to drop the column `employeeNumber` on the `teachers` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[employeeOId]` on the table `teachers` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `district` to the `teachers` table without a default value. This is not possible if the table is not empty.
  - Added the required column `employeeOId` to the `teachers` table without a default value. This is not possible if the table is not empty.
  - Added the required column `fatherName` to the `teachers` table without a default value. This is not possible if the table is not empty.
  - Added the required column `motherName` to the `teachers` table without a default value. This is not possible if the table is not empty.
  - Added the required column `upazilla` to the `teachers` table without a default value. This is not possible if the table is not empty.

*/
-- DropIndex
DROP INDEX "teachers_employeeNumber_key";

-- AlterTable
ALTER TABLE "teachers" DROP COLUMN "employeeNumber",
ADD COLUMN     "address" TEXT,
ADD COLUMN     "district" TEXT NOT NULL,
ADD COLUMN     "employeeOId" VARCHAR(40) NOT NULL,
ADD COLUMN     "fatherName" TEXT NOT NULL,
ADD COLUMN     "motherName" TEXT NOT NULL,
ADD COLUMN     "upazilla" TEXT NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "teachers_employeeOId_key" ON "teachers"("employeeOId");
