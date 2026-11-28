/*
  Warnings:

  - Added the required column `dateOfBirth` to the `staff_profiles` table without a default value. This is not possible if the table is not empty.
  - Added the required column `district` to the `staff_profiles` table without a default value. This is not possible if the table is not empty.
  - Added the required column `fatherName` to the `staff_profiles` table without a default value. This is not possible if the table is not empty.
  - Added the required column `motherName` to the `staff_profiles` table without a default value. This is not possible if the table is not empty.
  - Added the required column `upazilla` to the `staff_profiles` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "staff_profiles" ADD COLUMN     "address" TEXT,
ADD COLUMN     "dateOfBirth" TIMESTAMP(3) NOT NULL,
ADD COLUMN     "district" TEXT NOT NULL,
ADD COLUMN     "fatherName" TEXT NOT NULL,
ADD COLUMN     "motherName" TEXT NOT NULL,
ADD COLUMN     "upazilla" TEXT NOT NULL;
