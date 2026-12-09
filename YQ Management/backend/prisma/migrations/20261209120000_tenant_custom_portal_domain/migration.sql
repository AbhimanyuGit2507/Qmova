-- Pure White-Label Portal & Custom Booking Domain fields on Tenant

ALTER TABLE "Tenant"
  ADD COLUMN IF NOT EXISTS "customPortalDomain" TEXT,
  ADD COLUMN IF NOT EXISTS "customPortalDomainStatus" TEXT NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS "customPortalDomainToken" TEXT,
  ADD COLUMN IF NOT EXISTS "customPortalDomainVerifiedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "customPortalDomainLastCheckedAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "customPortalDomainError" TEXT,
  ADD COLUMN IF NOT EXISTS "customPortalDomainMeta" JSONB;

CREATE UNIQUE INDEX IF NOT EXISTS "Tenant_customPortalDomain_key"
  ON "Tenant"("customPortalDomain");

CREATE INDEX IF NOT EXISTS "Tenant_customPortalDomainStatus_idx"
  ON "Tenant"("customPortalDomain", "customPortalDomainStatus");

