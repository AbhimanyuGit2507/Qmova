-- Additive migration: Station staff availability, structured VisitRecord, and VisitAttachment
ALTER TABLE "Staff"
  ADD COLUMN IF NOT EXISTS "availabilityStatus" TEXT NOT NULL DEFAULT 'OFFLINE',
  ADD COLUMN IF NOT EXISTS "stationLabel" TEXT;

CREATE TABLE IF NOT EXISTS "VisitRecord" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "visitId" TEXT NOT NULL,
  "visitStepId" TEXT,
  "customerId" TEXT NOT NULL,
  "templateKey" TEXT NOT NULL,
  "data" JSONB NOT NULL,
  "rows" JSONB,
  "authorUserId" TEXT,
  "authorStaffId" TEXT,
  "isDraft" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "VisitRecord_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "VisitRecord_visitId_templateKey_key" ON "VisitRecord"("visitId", "templateKey");
CREATE INDEX IF NOT EXISTS "VisitRecord_tenantId_visitId_idx" ON "VisitRecord"("tenantId", "visitId");
CREATE INDEX IF NOT EXISTS "VisitRecord_tenantId_customerId_templateKey_idx" ON "VisitRecord"("tenantId", "customerId", "templateKey");

CREATE TABLE IF NOT EXISTS "VisitAttachment" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "locationId" TEXT,
  "visitId" TEXT NOT NULL,
  "visitStepId" TEXT,
  "uploadedByUserId" TEXT,
  "uploadedByStaffId" TEXT,
  "kind" TEXT NOT NULL DEFAULT 'PHOTO',
  "url" TEXT NOT NULL,
  "caption" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VisitAttachment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "VisitAttachment_tenantId_visitId_idx" ON "VisitAttachment"("tenantId", "visitId");

DO $$ BEGIN
  ALTER TABLE "VisitRecord" ADD CONSTRAINT "VisitRecord_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "VisitRecord" ADD CONSTRAINT "VisitRecord_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "VisitRecord" ADD CONSTRAINT "VisitRecord_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "VisitAttachment" ADD CONSTRAINT "VisitAttachment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "VisitAttachment" ADD CONSTRAINT "VisitAttachment_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

