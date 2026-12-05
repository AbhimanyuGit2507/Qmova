-- Per-tenant platform take-rate (bps + fixed minor units + cap).
CREATE TABLE IF NOT EXISTS "TenantTakeRate" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "bps" INTEGER NOT NULL DEFAULT 0,
    "fixedMinor" INTEGER NOT NULL DEFAULT 0,
    "capMinor" INTEGER,
    "updatedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantTakeRate_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "TenantTakeRate_tenantId_key" ON "TenantTakeRate"("tenantId");

DO $$ BEGIN
  ALTER TABLE "TenantTakeRate" ADD CONSTRAINT "TenantTakeRate_tenantId_fkey"
    FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Fee recorded on the booking charge ledger (additive).
ALTER TABLE "BookingCharge" ADD COLUMN IF NOT EXISTS "platformFeeAmount" INTEGER NOT NULL DEFAULT 0;
