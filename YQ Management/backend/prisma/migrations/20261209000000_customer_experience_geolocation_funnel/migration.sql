-- Customer Experience, Geolocation, Per-Location/Per-Service Slugs, Flow Form Schema, and Portal Funnel Telemetry

ALTER TABLE "Location"
  ADD COLUMN IF NOT EXISTS "slug" TEXT,
  ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "checkinRadiusMeters" INTEGER;

CREATE INDEX IF NOT EXISTS "Location_tenantId_slug_idx" ON "Location"("tenantId", "slug");

ALTER TABLE "Service"
  ADD COLUMN IF NOT EXISTS "slug" TEXT;

CREATE INDEX IF NOT EXISTS "Service_tenantId_slug_idx" ON "Service"("tenantId", "slug");

ALTER TABLE "FlowStepTemplate"
  ADD COLUMN IF NOT EXISTS "formConfig" JSONB;

CREATE TABLE IF NOT EXISTS "PortalEvent" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "locationId" TEXT,
  "serviceId" TEXT,
  "sessionId" TEXT NOT NULL,
  "eventType" TEXT NOT NULL,
  "path" TEXT,
  "source" TEXT,
  "deviceType" TEXT,
  "hasGeolocation" BOOLEAN NOT NULL DEFAULT false,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "PortalEvent_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PortalEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "PortalEvent_tenantId_eventType_createdAt_idx"
  ON "PortalEvent"("tenantId", "eventType", "createdAt");

CREATE INDEX IF NOT EXISTS "PortalEvent_tenantId_sessionId_idx"
  ON "PortalEvent"("tenantId", "sessionId");

