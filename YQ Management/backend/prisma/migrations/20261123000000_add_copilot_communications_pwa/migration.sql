-- AlterTable Tenant
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "communicationConfig" JSONB DEFAULT '{}';

-- AlterTable Location
ALTER TABLE "Location" ADD COLUMN IF NOT EXISTS "communicationConfig" JSONB DEFAULT '{}';

-- AlterTable Service
ALTER TABLE "Service" ADD COLUMN IF NOT EXISTS "communicationConfig" JSONB DEFAULT '{}';

-- CreateTable copilot_threads
CREATE TABLE IF NOT EXISTS "copilot_threads" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "route_context" TEXT,
    "title" TEXT,
    "onboarding_draft" JSONB DEFAULT '{}',
    "onboarding_step" TEXT DEFAULT 'intake',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "copilot_threads_pkey" PRIMARY KEY ("id")
);

-- CreateTable copilot_messages
CREATE TABLE IF NOT EXISTS "copilot_messages" (
    "id" TEXT NOT NULL,
    "thread_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "content" JSONB NOT NULL,
    "model_used" TEXT,
    "tier" INTEGER,
    "input_tokens" INTEGER NOT NULL DEFAULT 0,
    "cached_input_tokens" INTEGER NOT NULL DEFAULT 0,
    "output_tokens" INTEGER NOT NULL DEFAULT 0,
    "estimated_cost_usd" DECIMAL(10,8) NOT NULL DEFAULT 0,
    "accessed_pii" BOOLEAN NOT NULL DEFAULT false,
    "accessed_entity_types" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "data_access_reason" TEXT,
    "latency_ms" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "copilot_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable copilot_action_drafts
CREATE TABLE IF NOT EXISTS "copilot_action_drafts" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "thread_id" TEXT NOT NULL,
    "created_by" TEXT NOT NULL,
    "tool_name" TEXT NOT NULL,
    "entity_type" TEXT,
    "entity_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "before_snapshot" JSONB,
    "proposed_patch" JSONB NOT NULL,
    "diff_summary" JSONB NOT NULL,
    "impact_analysis" JSONB,
    "applied_at" TIMESTAMP(3),
    "undone_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "copilot_action_drafts_pkey" PRIMARY KEY ("id")
);

-- CreateTable tenant_knowledge_chunks
CREATE TABLE IF NOT EXISTS "tenant_knowledge_chunks" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "source_type" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "location_id" TEXT,
    "rating" SMALLINT,
    "content" TEXT NOT NULL,
    "metadata" JSONB DEFAULT '{}',
    "embedding" JSONB,
    "question_embedding" JSONB,
    "embedding_model" TEXT DEFAULT 'text-embedding-004',
    "embedding_v2" JSONB,
    "embedding_model_v2" TEXT,
    "content_tsv" tsvector GENERATED ALWAYS AS (to_tsvector('english', coalesce("content", ''))) STORED,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_knowledge_chunks_pkey" PRIMARY KEY ("id")
);

-- CreateTable copilot_anomalies
CREATE TABLE IF NOT EXISTS "copilot_anomalies" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "location_id" TEXT,
    "service_id" TEXT,
    "metric" TEXT NOT NULL,
    "current_value" DECIMAL(65,30),
    "baseline_value" DECIMAL(65,30),
    "z_score" DECIMAL(65,30),
    "severity" TEXT NOT NULL,
    "suggested_action" TEXT,
    "deep_link_route" TEXT,
    "acknowledged_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "copilot_anomalies_pkey" PRIMARY KEY ("id")
);

-- CreateTable push_subscriptions
CREATE TABLE IF NOT EXISTS "push_subscriptions" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "ticket_id" TEXT,
    "customer_phone" TEXT,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "user_agent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable tenant_email_settings
CREATE TABLE IF NOT EXISTS "tenant_email_settings" (
    "tenant_id" TEXT NOT NULL,
    "sender_mode" TEXT NOT NULL DEFAULT 'DEFAULT',
    "display_name" TEXT NOT NULL,
    "reply_to_email" TEXT NOT NULL,
    "custom_domain" TEXT,
    "custom_from_email" TEXT,
    "ses_verification_status" TEXT NOT NULL DEFAULT 'NOT_STARTED',
    "dns_records" JSONB DEFAULT '[]',
    "smtp_config_encrypted" TEXT,
    "brand_color" TEXT DEFAULT '#4E8C3E',
    "accent_color" TEXT DEFAULT '#D16838',
    "logo_url" TEXT,
    "footer_address" TEXT,
    "google_review_url" TEXT,
    "template_overrides" JSONB DEFAULT '{}',
    "is_email_paused" BOOLEAN NOT NULL DEFAULT false,
    "bounce_rate_24h" DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenant_email_settings_pkey" PRIMARY KEY ("tenant_id")
);

-- CreateTable suppressed_emails
CREATE TABLE IF NOT EXISTS "suppressed_emails" (
    "email" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "tenant_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "suppressed_emails_pkey" PRIMARY KEY ("email")
);

-- CreateTable notification_logs
CREATE TABLE IF NOT EXISTS "notification_logs" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "ticket_id" TEXT,
    "event_type" TEXT NOT NULL,
    "channel" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "provider_message_id" TEXT,
    "estimated_cost_usd" DECIMAL(10,6) NOT NULL DEFAULT 0,
    "error_code" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "copilot_threads_tenant_id_user_id_idx" ON "copilot_threads"("tenant_id", "user_id");
CREATE INDEX IF NOT EXISTS "copilot_messages_thread_id_created_at_idx" ON "copilot_messages"("thread_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "copilot_action_drafts_tenant_id_status_idx" ON "copilot_action_drafts"("tenant_id", "status");
CREATE INDEX IF NOT EXISTS "copilot_action_drafts_entity_type_entity_id_idx" ON "copilot_action_drafts"("entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "tenant_knowledge_chunks_tenant_id_source_type_idx" ON "tenant_knowledge_chunks"("tenant_id", "source_type");
CREATE INDEX IF NOT EXISTS "tenant_knowledge_chunks_content_tsv_idx" ON "tenant_knowledge_chunks" USING GIN ("content_tsv");
CREATE INDEX IF NOT EXISTS "copilot_anomalies_tenant_id_created_at_idx" ON "copilot_anomalies"("tenant_id", "created_at" DESC);
CREATE UNIQUE INDEX IF NOT EXISTS "push_subscriptions_endpoint_key" ON "push_subscriptions"("endpoint");
CREATE INDEX IF NOT EXISTS "push_subscriptions_tenant_id_ticket_id_idx" ON "push_subscriptions"("tenant_id", "ticket_id");
CREATE INDEX IF NOT EXISTS "notification_logs_tenant_id_created_at_idx" ON "notification_logs"("tenant_id", "created_at" DESC);

-- AddForeignKey
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'copilot_messages_thread_id_fkey') THEN
        ALTER TABLE "copilot_messages" ADD CONSTRAINT "copilot_messages_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "copilot_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'copilot_action_drafts_thread_id_fkey') THEN
        ALTER TABLE "copilot_action_drafts" ADD CONSTRAINT "copilot_action_drafts_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "copilot_threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'push_subscriptions_tenant_id_fkey') THEN
        ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'tenant_email_settings_tenant_id_fkey') THEN
        ALTER TABLE "tenant_email_settings" ADD CONSTRAINT "tenant_email_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'notification_logs_tenant_id_fkey') THEN
        ALTER TABLE "notification_logs" ADD CONSTRAINT "notification_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
