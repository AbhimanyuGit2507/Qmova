-- CreateEnum
CREATE TYPE "BookingChargeKind" AS ENUM ('DEPOSIT', 'CANCELLATION_FEE', 'NO_SHOW_FEE', 'REFUND', 'ADJUSTMENT');

-- CreateEnum
CREATE TYPE "BookingChargeStatus" AS ENUM ('PENDING', 'COLLECTED', 'WAIVED', 'REFUNDED', 'FAILED');

-- CreateEnum
CREATE TYPE "CancellationFeeType" AS ENUM ('PERCENT', 'FIXED');

-- CreateEnum
CREATE TYPE "WaitlistStatus" AS ENUM ('WAITING', 'OFFERED', 'BOOKED', 'CANCELLED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "WaitlistOfferStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SeriesFrequency" AS ENUM ('DAILY', 'WEEKLY', 'MONTHLY');

-- CreateEnum
CREATE TYPE "SeriesStatus" AS ENUM ('ACTIVE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SeriesItemStatus" AS ENUM ('CREATED', 'SKIPPED_CONFLICT');

-- CreateTable
CREATE TABLE "CancellationPolicy" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "serviceId" TEXT,
    "freeCancelWindowHours" INTEGER NOT NULL DEFAULT 24,
    "lateCancelFeeType" "CancellationFeeType" NOT NULL DEFAULT 'PERCENT',
    "lateCancelFeeValue" INTEGER NOT NULL DEFAULT 0,
    "noShowFeeType" "CancellationFeeType" NOT NULL DEFAULT 'PERCENT',
    "noShowFeeValue" INTEGER NOT NULL DEFAULT 0,
    "depositPercent" INTEGER NOT NULL DEFAULT 0,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CancellationPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookingCharge" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "appointmentId" TEXT,
    "visitId" TEXT,
    "customerId" TEXT,
    "kind" "BookingChargeKind" NOT NULL,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'ZAR',
    "status" "BookingChargeStatus" NOT NULL DEFAULT 'PENDING',
    "reason" TEXT,
    "createdBy" TEXT,
    "bookingPaymentId" TEXT,
    "collectionMethod" TEXT,
    "collectedAt" TIMESTAMP(3),
    "collectedBy" TEXT,
    "waivedAt" TIMESTAMP(3),
    "waivedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BookingCharge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BookingChargeEvent" (
    "id" TEXT NOT NULL,
    "chargeId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "fromStatus" "BookingChargeStatus",
    "toStatus" "BookingChargeStatus" NOT NULL,
    "actorId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BookingChargeEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WaitlistEntry" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "staffId" TEXT,
    "customerId" TEXT NOT NULL,
    "windowStart" TIMESTAMP(3),
    "windowEnd" TIMESTAMP(3),
    "status" "WaitlistStatus" NOT NULL DEFAULT 'WAITING',
    "notes" TEXT,
    "createdBy" TEXT,
    "bookedAppointmentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WaitlistEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WaitlistOffer" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "sourceAppointmentId" TEXT,
    "serviceId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "staffId" TEXT,
    "slotStart" TIMESTAMP(3) NOT NULL,
    "slotEnd" TIMESTAMP(3) NOT NULL,
    "status" "WaitlistOfferStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "resultingAppointmentId" TEXT,
    "notifiedAt" TIMESTAMP(3),
    "respondedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WaitlistOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppointmentSeries" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "staffId" TEXT,
    "customerId" TEXT,
    "frequency" "SeriesFrequency" NOT NULL,
    "interval" INTEGER NOT NULL DEFAULT 1,
    "weekdays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "occurrences" INTEGER,
    "until" TIMESTAMP(3),
    "firstStart" TIMESTAMP(3) NOT NULL,
    "durationMins" INTEGER NOT NULL,
    "timezone" TEXT NOT NULL,
    "status" "SeriesStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppointmentSeries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AppointmentSeriesItem" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "seriesId" TEXT NOT NULL,
    "occurrenceIndex" INTEGER NOT NULL,
    "scheduledStart" TIMESTAMP(3) NOT NULL,
    "appointmentId" TEXT,
    "status" "SeriesItemStatus" NOT NULL,
    "skipReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppointmentSeriesItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CancellationPolicy_tenantId_idx" ON "CancellationPolicy"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "CancellationPolicy_tenantId_serviceId_key" ON "CancellationPolicy"("tenantId", "serviceId");

-- At most one business-default policy (serviceId IS NULL) per business.
-- The unique index above does not cover NULLs, so a partial index does.
CREATE UNIQUE INDEX "CancellationPolicy_tenant_default_key" ON "CancellationPolicy"("tenantId") WHERE "serviceId" IS NULL;

-- CreateIndex
CREATE INDEX "BookingCharge_tenantId_status_idx" ON "BookingCharge"("tenantId", "status");

-- CreateIndex
CREATE INDEX "BookingCharge_tenantId_appointmentId_idx" ON "BookingCharge"("tenantId", "appointmentId");

-- CreateIndex
CREATE INDEX "BookingCharge_tenantId_customerId_idx" ON "BookingCharge"("tenantId", "customerId");

-- CreateIndex
CREATE INDEX "BookingCharge_visitId_idx" ON "BookingCharge"("visitId");

-- A booking can only ever carry one automatic cancellation or no-show fee,
-- so a retry or a second code path cannot double-bill it.
CREATE UNIQUE INDEX "BookingCharge_one_fee_per_appointment_key" ON "BookingCharge"("appointmentId", "kind") WHERE "appointmentId" IS NOT NULL AND "kind" IN ('CANCELLATION_FEE', 'NO_SHOW_FEE');

-- CreateIndex
CREATE INDEX "BookingChargeEvent_chargeId_idx" ON "BookingChargeEvent"("chargeId");

-- CreateIndex
CREATE INDEX "BookingChargeEvent_tenantId_idx" ON "BookingChargeEvent"("tenantId");

-- CreateIndex
CREATE INDEX "WaitlistEntry_tenantId_status_serviceId_locationId_idx" ON "WaitlistEntry"("tenantId", "status", "serviceId", "locationId");

-- CreateIndex
CREATE INDEX "WaitlistEntry_customerId_idx" ON "WaitlistEntry"("customerId");

-- CreateIndex
CREATE INDEX "WaitlistOffer_tenantId_status_idx" ON "WaitlistOffer"("tenantId", "status");

-- CreateIndex
CREATE INDEX "WaitlistOffer_status_expiresAt_idx" ON "WaitlistOffer"("status", "expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "WaitlistOffer_sourceAppointmentId_entryId_key" ON "WaitlistOffer"("sourceAppointmentId", "entryId");

-- CreateIndex
CREATE INDEX "AppointmentSeries_tenantId_status_idx" ON "AppointmentSeries"("tenantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AppointmentSeriesItem_appointmentId_key" ON "AppointmentSeriesItem"("appointmentId");

-- CreateIndex
CREATE INDEX "AppointmentSeriesItem_tenantId_idx" ON "AppointmentSeriesItem"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "AppointmentSeriesItem_seriesId_occurrenceIndex_key" ON "AppointmentSeriesItem"("seriesId", "occurrenceIndex");

-- AddForeignKey
ALTER TABLE "CancellationPolicy" ADD CONSTRAINT "CancellationPolicy_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingCharge" ADD CONSTRAINT "BookingCharge_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingChargeEvent" ADD CONSTRAINT "BookingChargeEvent_chargeId_fkey" FOREIGN KEY ("chargeId") REFERENCES "BookingCharge"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaitlistEntry" ADD CONSTRAINT "WaitlistEntry_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaitlistOffer" ADD CONSTRAINT "WaitlistOffer_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WaitlistOffer" ADD CONSTRAINT "WaitlistOffer_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "WaitlistEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentSeries" ADD CONSTRAINT "AppointmentSeries_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AppointmentSeriesItem" ADD CONSTRAINT "AppointmentSeriesItem_seriesId_fkey" FOREIGN KEY ("seriesId") REFERENCES "AppointmentSeries"("id") ON DELETE CASCADE ON UPDATE CASCADE;
