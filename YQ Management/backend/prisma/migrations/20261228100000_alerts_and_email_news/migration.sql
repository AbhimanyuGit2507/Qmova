-- AlterTable
ALTER TABLE "SlaPolicy" ADD COLUMN     "isDefault" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "repeatMins" INTEGER;

-- CreateTable
CREATE TABLE "TeamAlertSettings" (
    "userId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "choices" JSONB NOT NULL DEFAULT '{}',
    "locationIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "reportHour" INTEGER NOT NULL DEFAULT 7,
    "quietFrom" INTEGER,
    "quietTo" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TeamAlertSettings_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "TeamAlert" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "locationId" TEXT,
    "visitId" TEXT,
    "dedupeKey" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "path" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "daily" BOOLEAN NOT NULL DEFAULT false,
    "sendAfter" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "TeamAlert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingSettings" (
    "tenantId" TEXT NOT NULL,
    "collect" BOOLEAN NOT NULL DEFAULT false,
    "optInText" TEXT,
    "confirmFirst" BOOLEAN NOT NULL DEFAULT true,
    "maxPerWeek" INTEGER NOT NULL DEFAULT 2,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "statusReason" TEXT,
    "statusAt" TIMESTAMP(3),
    "approvedAt" TIMESTAMP(3),
    "monthlyLimit" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingSettings_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "MarketingContact" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "customerId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "source" TEXT NOT NULL,
    "consentText" TEXT,
    "consentAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "confirmSentAt" TIMESTAMP(3),
    "unsubscribedAt" TIMESTAMP(3),
    "lastEmailedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingContact_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingConsentEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "wording" TEXT,
    "ip" TEXT,
    "userAgent" TEXT,
    "userId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketingConsentEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingCampaign" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "name" TEXT NOT NULL,
    "subject" TEXT NOT NULL DEFAULT '',
    "preheader" TEXT,
    "blocks" JSONB NOT NULL DEFAULT '[]',
    "audience" JSONB NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "statusReason" TEXT,
    "scheduledAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "recipients" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingDelivery" (
    "id" TEXT NOT NULL,
    "campaignId" TEXT NOT NULL,
    "tenantId" TEXT,
    "contactId" TEXT,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "error" TEXT,
    "messageId" TEXT,
    "claimedAt" TIMESTAMP(3),
    "sentAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "openedAt" TIMESTAMP(3),
    "clickedAt" TIMESTAMP(3),
    "stoppedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketingDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketingPlatform" (
    "id" TEXT NOT NULL DEFAULT 'platform',
    "paused" BOOLEAN NOT NULL DEFAULT false,
    "pausedReason" TEXT,
    "pausedAt" TIMESTAMP(3),
    "reviewTrials" BOOLEAN NOT NULL DEFAULT true,
    "quotaShare" INTEGER NOT NULL DEFAULT 70,
    "configSetReady" BOOLEAN NOT NULL DEFAULT false,
    "lastEventAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MarketingPlatform_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TeamAlertSettings_tenantId_idx" ON "TeamAlertSettings"("tenantId");

-- CreateIndex
CREATE INDEX "TeamAlert_status_sendAfter_idx" ON "TeamAlert"("status", "sendAfter");

-- CreateIndex
CREATE INDEX "TeamAlert_userId_createdAt_idx" ON "TeamAlert"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "TeamAlert_tenantId_createdAt_idx" ON "TeamAlert"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "TeamAlert_userId_dedupeKey_key" ON "TeamAlert"("userId", "dedupeKey");

-- CreateIndex
CREATE INDEX "MarketingContact_tenantId_status_idx" ON "MarketingContact"("tenantId", "status");

-- CreateIndex
CREATE INDEX "MarketingContact_customerId_idx" ON "MarketingContact"("customerId");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingContact_tenantId_email_key" ON "MarketingContact"("tenantId", "email");

-- CreateIndex
CREATE INDEX "MarketingConsentEvent_contactId_createdAt_idx" ON "MarketingConsentEvent"("contactId", "createdAt");

-- CreateIndex
CREATE INDEX "MarketingConsentEvent_tenantId_idx" ON "MarketingConsentEvent"("tenantId");

-- CreateIndex
CREATE INDEX "MarketingCampaign_tenantId_createdAt_idx" ON "MarketingCampaign"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "MarketingCampaign_status_scheduledAt_idx" ON "MarketingCampaign"("status", "scheduledAt");

-- CreateIndex
CREATE INDEX "MarketingDelivery_campaignId_status_idx" ON "MarketingDelivery"("campaignId", "status");

-- CreateIndex
CREATE INDEX "MarketingDelivery_messageId_idx" ON "MarketingDelivery"("messageId");

-- CreateIndex
CREATE INDEX "MarketingDelivery_tenantId_sentAt_idx" ON "MarketingDelivery"("tenantId", "sentAt");

-- CreateIndex
CREATE INDEX "MarketingDelivery_email_idx" ON "MarketingDelivery"("email");

-- CreateIndex
CREATE UNIQUE INDEX "MarketingDelivery_campaignId_email_key" ON "MarketingDelivery"("campaignId", "email");

-- AddForeignKey
ALTER TABLE "TeamAlertSettings" ADD CONSTRAINT "TeamAlertSettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamAlertSettings" ADD CONSTRAINT "TeamAlertSettings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamAlert" ADD CONSTRAINT "TeamAlert_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TeamAlert" ADD CONSTRAINT "TeamAlert_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingSettings" ADD CONSTRAINT "MarketingSettings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingContact" ADD CONSTRAINT "MarketingContact_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingConsentEvent" ADD CONSTRAINT "MarketingConsentEvent_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "MarketingContact"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingConsentEvent" ADD CONSTRAINT "MarketingConsentEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingCampaign" ADD CONSTRAINT "MarketingCampaign_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingDelivery" ADD CONSTRAINT "MarketingDelivery_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "MarketingCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketingDelivery" ADD CONSTRAINT "MarketingDelivery_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Row rules for the new tables.
DO $$
BEGIN
  PERFORM set_config('lock_timeout', '15s', true);
  PERFORM app_apply_tenant_policies();
END
$$;

-- Email news is part of every plan above Basic. A plan where somebody already
-- chose is left alone.
UPDATE "Plan"
SET "features" = COALESCE("features", '{}'::jsonb) || jsonb_build_object('emailMarketing', UPPER("type") <> 'BASIC')
WHERE UPPER("type") IN ('TRIAL', 'BASIC', 'GROWTH', 'PLUS', 'ENTERPRISE')
  AND jsonb_typeof(COALESCE("features", '{}'::jsonb)) = 'object'
  AND NOT (COALESCE("features", '{}'::jsonb) ? 'emailMarketing');

UPDATE "Plan"
SET "limits" = "limits" || jsonb_build_object('marketingEmailsPerMonth',
  CASE UPPER("type") WHEN 'TRIAL' THEN 100 WHEN 'GROWTH' THEN 2000 WHEN 'PLUS' THEN 10000 ELSE 50000 END)
WHERE UPPER("type") IN ('TRIAL', 'GROWTH', 'PLUS', 'ENTERPRISE')
  AND jsonb_typeof("limits") = 'object'
  AND NOT ("limits" ? 'marketingEmailsPerMonth');
