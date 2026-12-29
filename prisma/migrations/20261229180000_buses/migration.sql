-- CreateEnum
CREATE TYPE "BusDeviceStatus" AS ENUM ('UNBOUND', 'PENDING_APPROVAL', 'APPROVED', 'REVOKED');

-- CreateTable
CREATE TABLE "buses" (
    "id" TEXT NOT NULL,
    "busId" VARCHAR(30) NOT NULL,
    "registrationNumber" VARCHAR(40) NOT NULL,
    "route" VARCHAR(300) NOT NULL,
    "passkey" TEXT NOT NULL,
    "driverOneName" VARCHAR(100) NOT NULL,
    "driverOnePhone" VARCHAR(20) NOT NULL,
    "driverTwoName" VARCHAR(100),
    "driverTwoPhone" VARCHAR(20),
    "staffOneName" VARCHAR(100) NOT NULL,
    "staffOnePhone" VARCHAR(20) NOT NULL,
    "staffTwoName" VARCHAR(100),
    "staffTwoPhone" VARCHAR(20),
    "deviceUniqueId" VARCHAR(128),
    "deviceStatus" "BusDeviceStatus" NOT NULL DEFAULT 'UNBOUND',
    "deviceApprovedAt" TIMESTAMPTZ(3),
    "pendingDeviceId" VARCHAR(128),
    "pendingDeviceName" VARCHAR(100),
    "pendingRequestedAt" TIMESTAMPTZ(3),
    "lastLatitude" DOUBLE PRECISION,
    "lastLongitude" DOUBLE PRECISION,
    "lastSpeed" DOUBLE PRECISION,
    "lastHeading" DOUBLE PRECISION,
    "lastUpdatedAt" TIMESTAMPTZ(3),
    "isTrackingActive" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMPTZ(3),
    "lastLoginAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "buses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "buses_busId_key" ON "buses"("busId");

-- CreateIndex
CREATE UNIQUE INDEX "buses_registrationNumber_key" ON "buses"("registrationNumber");

-- CreateIndex
CREATE UNIQUE INDEX "buses_deviceUniqueId_key" ON "buses"("deviceUniqueId");

-- CreateIndex
CREATE INDEX "buses_isActive_isTrackingActive_idx" ON "buses"("isActive", "isTrackingActive");

-- CreateIndex
CREATE INDEX "buses_deviceStatus_idx" ON "buses"("deviceStatus");
