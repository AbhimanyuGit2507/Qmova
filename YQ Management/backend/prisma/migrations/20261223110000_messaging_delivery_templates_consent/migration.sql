-- AlterTable
ALTER TABLE "Tenant" ALTER COLUMN "whatsappProvider" SET DEFAULT 'META_CLOUD';

-- CreateTable
CREATE TABLE "OutboundMessage" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'WHATSAPP',
    "provider" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "eventType" TEXT,
    "ticketId" TEXT,
    "body" TEXT,
    "templateName" TEXT,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "providerMessageId" TEXT,
    "errorCode" TEXT,
    "errorReason" TEXT,
    "billable" BOOLEAN,
    "pricingCategory" TEXT,
    "billedAt" TIMESTAMP(3),
    "fallbackEmail" TEXT,
    "fallbackSubject" TEXT,
    "emailedAt" TIMESTAMP(3),
    "heldForReply" BOOLEAN NOT NULL DEFAULT false,
    "sentAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "readAt" TIMESTAMP(3),
    "failedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OutboundMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MetaMessageTemplate" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "wabaId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "language" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "metaTemplateId" TEXT,
    "rejectedReason" TEXT,
    "submittedAt" TIMESTAMP(3),
    "lastSyncedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MetaMessageTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MessagingOptOut" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MessagingOptOut_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReminderDispatch" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "reminderType" TEXT NOT NULL,
    "scheduledFor" TIMESTAMP(3) NOT NULL,
    "sent" BOOLEAN NOT NULL DEFAULT true,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReminderDispatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "OutboundMessage_providerMessageId_idx" ON "OutboundMessage"("providerMessageId");

-- CreateIndex
CREATE INDEX "OutboundMessage_tenantId_createdAt_idx" ON "OutboundMessage"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "OutboundMessage_tenantId_billable_billedAt_idx" ON "OutboundMessage"("tenantId", "billable", "billedAt");

-- CreateIndex
CREATE INDEX "OutboundMessage_tenantId_recipient_heldForReply_idx" ON "OutboundMessage"("tenantId", "recipient", "heldForReply");

-- CreateIndex
CREATE INDEX "MetaMessageTemplate_wabaId_name_idx" ON "MetaMessageTemplate"("wabaId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "MetaMessageTemplate_tenantId_wabaId_name_language_key" ON "MetaMessageTemplate"("tenantId", "wabaId", "name", "language");

-- CreateIndex
CREATE UNIQUE INDEX "MessagingOptOut_tenantId_phone_key" ON "MessagingOptOut"("tenantId", "phone");

-- CreateIndex
CREATE INDEX "ReminderDispatch_tenantId_idx" ON "ReminderDispatch"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "ReminderDispatch_entityId_reminderType_scheduledFor_key" ON "ReminderDispatch"("entityId", "reminderType", "scheduledFor");

-- AddForeignKey
ALTER TABLE "OutboundMessage" ADD CONSTRAINT "OutboundMessage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MetaMessageTemplate" ADD CONSTRAINT "MetaMessageTemplate_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MessagingOptOut" ADD CONSTRAINT "MessagingOptOut_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReminderDispatch" ADD CONSTRAINT "ReminderDispatch_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Same tenant row-level-security backstop as 20261206900000_tenant_rls_backstop.
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['OutboundMessage', 'MetaMessageTemplate', 'MessagingOptOut', 'ReminderDispatch'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I
         USING (app_tenant_visible("tenantId"))
         WITH CHECK (app_tenant_visible("tenantId"))',
      t
    );
  END LOOP;
END
$$;

-- Reminders already sent for upcoming bookings must not go out again after deploy.
INSERT INTO "ReminderDispatch" ("id", "tenantId", "entityId", "reminderType", "scheduledFor")
SELECT gen_random_uuid()::text, v."tenantId", COALESCE(v."appointmentId", v."id"), r.kind, v."scheduledTime"
FROM "Visit" v
CROSS JOIN (VALUES ('24h'), ('2h')) AS r(kind)
WHERE v."scheduledTime" > now()
  AND jsonb_typeof(v."metadata") = 'object'
  AND v."metadata"->'remindersSent' @> to_jsonb(r.kind)
ON CONFLICT DO NOTHING;

INSERT INTO "ReminderDispatch" ("id", "tenantId", "entityId", "reminderType", "scheduledFor")
SELECT gen_random_uuid()::text, a."tenantId", a."id", r.kind, a."scheduledStart"
FROM "Appointment" a
CROSS JOIN (VALUES ('24h', 'SENT_24H'), ('2h', 'SENT_2H')) AS r(kind, marker)
WHERE a."scheduledStart" > now()
  AND a."reminderStatus" LIKE '%' || r.marker || '%'
ON CONFLICT DO NOTHING;
