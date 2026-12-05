-- Two-way Google Calendar sync.
-- Outbound: appointment -> Google event link. Inbound: busy Google events become
-- BlockOff rows (source GOOGLE) keyed by event id; GoogleCalendarWatch holds the
-- push channel and the incremental sync token per location.

ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "googleEventId" TEXT;
ALTER TABLE "Appointment" ADD COLUMN IF NOT EXISTS "googleEventCalendarId" TEXT;
CREATE INDEX IF NOT EXISTS "Appointment_googleEventId_idx" ON "Appointment"("googleEventId");

DO $$ BEGIN
  CREATE TYPE "BlockOffSource" AS ENUM ('MANUAL', 'GOOGLE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE "BlockOff" ADD COLUMN IF NOT EXISTS "source" "BlockOffSource" NOT NULL DEFAULT 'MANUAL';
ALTER TABLE "BlockOff" ADD COLUMN IF NOT EXISTS "externalId" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "BlockOff_locationId_source_externalId_key"
  ON "BlockOff"("locationId", "source", "externalId");

CREATE TABLE IF NOT EXISTS "GoogleCalendarWatch" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "integrationId" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "calendarId" TEXT NOT NULL,
    "channelId" TEXT,
    "channelTokenHash" TEXT,
    "resourceId" TEXT,
    "expiration" TIMESTAMP(3),
    "syncToken" TEXT,
    "lastSyncedAt" TIMESTAMP(3),
    "lastFullSyncAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GoogleCalendarWatch_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "GoogleCalendarWatch_locationId_key" ON "GoogleCalendarWatch"("locationId");
CREATE UNIQUE INDEX IF NOT EXISTS "GoogleCalendarWatch_channelId_key" ON "GoogleCalendarWatch"("channelId");
CREATE INDEX IF NOT EXISTS "GoogleCalendarWatch_tenantId_idx" ON "GoogleCalendarWatch"("tenantId");
CREATE INDEX IF NOT EXISTS "GoogleCalendarWatch_integrationId_idx" ON "GoogleCalendarWatch"("integrationId");
CREATE INDEX IF NOT EXISTS "GoogleCalendarWatch_expiration_idx" ON "GoogleCalendarWatch"("expiration");

DO $$ BEGIN
  ALTER TABLE "GoogleCalendarWatch" ADD CONSTRAINT "GoogleCalendarWatch_integrationId_fkey"
    FOREIGN KEY ("integrationId") REFERENCES "GoogleIntegration"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE "GoogleCalendarWatch" ADD CONSTRAINT "GoogleCalendarWatch_locationId_fkey"
    FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Carry over event ids stored by the previous implementation in formData.
UPDATE "Appointment"
   SET "googleEventId" = "formData"->>'googleEventId'
 WHERE "googleEventId" IS NULL
   AND "formData" IS NOT NULL
   AND jsonb_typeof("formData") = 'object'
   AND "formData"->>'googleEventId' IS NOT NULL;
