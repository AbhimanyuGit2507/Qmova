-- Reconcile the migration history with schema.prisma.
--
-- Part of the schema reached databases through `prisma db push`, never a
-- migration, so a database built from migrations alone (shadow DB, fresh
-- install) was missing columns, tables and types that the app uses, and
-- databases built with db push carried objects no migration knew about.
--
-- Every statement below is guarded or idempotent. On a database that
-- already matches the schema (production, existing local DBs) this
-- migration changes nothing. Nothing here drops a table or a column.

-- 1. Objects the app needs that only db push ever created -----------------

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'WhatsappProvider') THEN
    CREATE TYPE "WhatsappProvider" AS ENUM ('EVOLUTION', 'META_CLOUD');
  END IF;
END $$;

ALTER TABLE "BlueprintFlow" ADD COLUMN IF NOT EXISTS "checkinPayMode" TEXT DEFAULT 'COUNTER_ONLY';

ALTER TABLE "BlueprintFlow" ADD COLUMN IF NOT EXISTS "paymentTiming" "PaymentTiming" NOT NULL DEFAULT 'NONE';

ALTER TABLE "BlueprintStep" ADD COLUMN IF NOT EXISTS "allowedStaffRoles" TEXT[] DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "BlueprintStep" ADD COLUMN IF NOT EXISTS "bufferDuration" INTEGER;

ALTER TABLE "BlueprintStep" ADD COLUMN IF NOT EXISTS "category" TEXT;

ALTER TABLE "BlueprintStep" ADD COLUMN IF NOT EXISTS "concurrentSlots" INTEGER;

ALTER TABLE "BlueprintStep" ADD COLUMN IF NOT EXISTS "customerView" JSONB;

ALTER TABLE "BlueprintStep" ADD COLUMN IF NOT EXISTS "expectedDuration" INTEGER;

ALTER TABLE "BlueprintStep" ADD COLUMN IF NOT EXISTS "isSystem" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "BlueprintStep" ADD COLUMN IF NOT EXISTS "notificationRules" JSONB;

DO $$ BEGIN
  IF (SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a
       WHERE a.attrelid = '"BlueprintStep"'::regclass AND a.attname = 'stepPrice' AND NOT a.attisdropped) <> 'integer' THEN
    ALTER TABLE "BlueprintStep" ALTER COLUMN "stepPrice" SET DATA TYPE INTEGER USING round("stepPrice"::numeric)::integer;
  END IF;
END $$;

DO $$ BEGIN
  IF (SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a
       WHERE a.attrelid = '"BookingPayment"'::regclass AND a.attname = 'amount' AND NOT a.attisdropped) <> 'integer' THEN
    ALTER TABLE "BookingPayment" ALTER COLUMN "amount" SET DATA TYPE INTEGER USING round("amount"::numeric)::integer;
  END IF;
END $$;

DO $$ BEGIN
  IF (SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a
       WHERE a.attrelid = '"BookingPayment"'::regclass AND a.attname = 'platformFeeAmount' AND NOT a.attisdropped) <> 'integer' THEN
    ALTER TABLE "BookingPayment" ALTER COLUMN "platformFeeAmount" SET DATA TYPE INTEGER USING round("platformFeeAmount"::numeric)::integer;
  END IF;
END $$;

DO $$ BEGIN
  IF (SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a
       WHERE a.attrelid = '"BookingPayment"'::regclass AND a.attname = 'tenantNetAmount' AND NOT a.attisdropped) <> 'integer' THEN
    ALTER TABLE "BookingPayment" ALTER COLUMN "tenantNetAmount" SET DATA TYPE INTEGER USING round("tenantNetAmount"::numeric)::integer;
  END IF;
END $$;

ALTER TABLE "BookingPayment" ALTER COLUMN "refundedAmount" SET DEFAULT 0;

DO $$ BEGIN
  IF (SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a
       WHERE a.attrelid = '"BookingPayment"'::regclass AND a.attname = 'refundedAmount' AND NOT a.attisdropped) <> 'integer' THEN
    ALTER TABLE "BookingPayment" ALTER COLUMN "refundedAmount" SET DATA TYPE INTEGER USING round("refundedAmount"::numeric)::integer;
  END IF;
END $$;

ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "isBlocked" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "isVip" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "notes" TEXT;

ALTER TABLE "Customer" ADD COLUMN IF NOT EXISTS "preferredLanguage" TEXT NOT NULL DEFAULT 'en';

ALTER TABLE "FlowStepTemplate" ADD COLUMN IF NOT EXISTS "allowedStaffRoles" TEXT[] DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "FlowStepTemplate" ADD COLUMN IF NOT EXISTS "bufferDuration" INTEGER;

ALTER TABLE "FlowStepTemplate" ADD COLUMN IF NOT EXISTS "concurrentSlots" INTEGER;

ALTER TABLE "FlowStepTemplate" ADD COLUMN IF NOT EXISTS "expectedDuration" INTEGER;

ALTER TABLE "FlowStepTemplate" ADD COLUMN IF NOT EXISTS "notificationRules" JSONB;

DO $$ BEGIN
  IF (SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a
       WHERE a.attrelid = '"FlowStepTemplate"'::regclass AND a.attname = 'stepPrice' AND NOT a.attisdropped) <> 'integer' THEN
    ALTER TABLE "FlowStepTemplate" ALTER COLUMN "stepPrice" SET DATA TYPE INTEGER USING round("stepPrice"::numeric)::integer;
  END IF;
END $$;

ALTER TABLE "Invitation" ALTER COLUMN "role" SET DEFAULT 'MANAGER';

DO $$ BEGIN
  IF (SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a
       WHERE a.attrelid = '"Invoice"'::regclass AND a.attname = 'amount' AND NOT a.attisdropped) <> 'integer' THEN
    ALTER TABLE "Invoice" ALTER COLUMN "amount" SET DATA TYPE INTEGER USING round("amount"::numeric)::integer;
  END IF;
END $$;

DO $$ BEGIN
  IF (SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a
       WHERE a.attrelid = '"Plan"'::regclass AND a.attname = 'price' AND NOT a.attisdropped) <> 'integer' THEN
    ALTER TABLE "Plan" ALTER COLUMN "price" SET DATA TYPE INTEGER USING round("price"::numeric)::integer;
  END IF;
END $$;

UPDATE "Plan" SET "annualPrice" = 0 WHERE "annualPrice" IS NULL;

ALTER TABLE "Plan" ALTER COLUMN "annualPrice" SET NOT NULL;

ALTER TABLE "Plan" ALTER COLUMN "annualPrice" SET DEFAULT 0;

DO $$ BEGIN
  IF (SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a
       WHERE a.attrelid = '"Plan"'::regclass AND a.attname = 'annualPrice' AND NOT a.attisdropped) <> 'integer' THEN
    ALTER TABLE "Plan" ALTER COLUMN "annualPrice" SET DATA TYPE INTEGER USING round("annualPrice"::numeric)::integer;
  END IF;
END $$;

DO $$ BEGIN
  IF (SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a
       WHERE a.attrelid = '"Service"'::regclass AND a.attname = 'basePrice' AND NOT a.attisdropped) <> 'integer' THEN
    ALTER TABLE "Service" ALTER COLUMN "basePrice" SET DATA TYPE INTEGER USING round("basePrice"::numeric)::integer;
  END IF;
END $$;

ALTER TABLE "ServiceCatalog" ALTER COLUMN "updatedAt" DROP DEFAULT;

ALTER TABLE "ServiceCatalogItem" ALTER COLUMN "updatedAt" DROP DEFAULT;

ALTER TABLE "ServiceFlow" ALTER COLUMN "serviceId" DROP NOT NULL;

ALTER TABLE "ServiceFlow" ALTER COLUMN "checkinPayMode" SET DEFAULT 'COUNTER_ONLY';

ALTER TABLE "Staff" ADD COLUMN IF NOT EXISTS "deskToken" TEXT;

ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "invoiceCounter" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "invoicePrefix" TEXT NOT NULL DEFAULT 'INV';

ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "metaCloudAccountId" TEXT;

ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "metaCloudPhoneNumberId" TEXT;

ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "metaCloudToken" TEXT;

ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "smsConnected" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "smsProvider" TEXT;

ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "staffViewLayout" JSONB;

ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "taxConfig" JSONB;

ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "whatsappProvider" "WhatsappProvider" NOT NULL DEFAULT 'EVOLUTION';

DO $$ BEGIN
  IF (SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a
       WHERE a.attrelid = '"TenantPaymentAccount"'::regclass AND a.attname = 'platformFeeFixed' AND NOT a.attisdropped) <> 'integer' THEN
    ALTER TABLE "TenantPaymentAccount" ALTER COLUMN "platformFeeFixed" SET DATA TYPE INTEGER USING round("platformFeeFixed"::numeric)::integer;
  END IF;
END $$;

DO $$ BEGIN
  IF (SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a
       WHERE a.attrelid = '"Transaction"'::regclass AND a.attname = 'amount' AND NOT a.attisdropped) <> 'integer' THEN
    ALTER TABLE "Transaction" ALTER COLUMN "amount" SET DATA TYPE INTEGER USING round("amount"::numeric)::integer;
  END IF;
END $$;

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "demoExpiresAt" TIMESTAMP(3);

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "description" TEXT;

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "isDemo" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "name" TEXT;

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "phone" TEXT;

DO $$ BEGIN
  IF (SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a
       WHERE a.attrelid = '"Visit"'::regclass AND a.attname = 'balanceDue' AND NOT a.attisdropped) <> 'integer' THEN
    ALTER TABLE "Visit" ALTER COLUMN "balanceDue" SET DATA TYPE INTEGER USING round("balanceDue"::numeric)::integer;
  END IF;
END $$;

ALTER TABLE "VisitStep" ADD COLUMN IF NOT EXISTS "formData" JSONB;

DO $$ BEGIN
  IF (SELECT format_type(a.atttypid, a.atttypmod) FROM pg_attribute a
       WHERE a.attrelid = '"VisitStep"'::regclass AND a.attname = 'amountCharged' AND NOT a.attisdropped) <> 'integer' THEN
    ALTER TABLE "VisitStep" ALTER COLUMN "amountCharged" SET DATA TYPE INTEGER USING round("amountCharged"::numeric)::integer;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "VisitInvoice" (
    "id" TEXT NOT NULL,
    "invoiceNumber" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "visitId" TEXT,
    "customerId" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'ZAR',
    "subtotal" INTEGER NOT NULL DEFAULT 0,
    "taxLines" JSONB NOT NULL DEFAULT '[]',
    "totalTax" INTEGER NOT NULL DEFAULT 0,
    "total" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "lineItemsSnap" JSONB NOT NULL DEFAULT '[]',
    "notes" TEXT,
    "dueDate" TIMESTAMP(3),
    "issuedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "autoSent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VisitInvoice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ReviewRequest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "visitId" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'SENT',
    "rating" INTEGER,
    "feedback" TEXT,
    "completedAt" TIMESTAMP(3),
    "source" TEXT DEFAULT 'INTERNAL',

    CONSTRAINT "ReviewRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "VisitInvoice_visitId_key" ON "VisitInvoice"("visitId");

CREATE INDEX IF NOT EXISTS "VisitInvoice_tenantId_idx" ON "VisitInvoice"("tenantId");

CREATE INDEX IF NOT EXISTS "VisitInvoice_customerId_idx" ON "VisitInvoice"("customerId");

CREATE INDEX IF NOT EXISTS "ReviewRequest_tenantId_idx" ON "ReviewRequest"("tenantId");

CREATE INDEX IF NOT EXISTS "ReviewRequest_customerId_idx" ON "ReviewRequest"("customerId");

CREATE INDEX IF NOT EXISTS "ReviewRequest_visitId_idx" ON "ReviewRequest"("visitId");

CREATE UNIQUE INDEX IF NOT EXISTS "Staff_deskToken_key" ON "Staff"("deskToken");

CREATE INDEX IF NOT EXISTS "Staff_deskToken_idx" ON "Staff"("deskToken");

CREATE INDEX IF NOT EXISTS "User_isDemo_idx" ON "User"("isDemo");

CREATE INDEX IF NOT EXISTS "Visit_tenantId_createdAt_idx" ON "Visit"("tenantId", "createdAt");

CREATE INDEX IF NOT EXISTS "Visit_tenantId_locationId_createdAt_idx" ON "Visit"("tenantId", "locationId", "createdAt");

CREATE INDEX IF NOT EXISTS "Visit_tenantId_currentState_idx" ON "Visit"("tenantId", "currentState");

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'VisitInvoice_customerId_fkey') THEN
    ALTER TABLE "VisitInvoice" ADD CONSTRAINT "VisitInvoice_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'VisitInvoice_tenantId_fkey') THEN
    ALTER TABLE "VisitInvoice" ADD CONSTRAINT "VisitInvoice_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'VisitInvoice_visitId_fkey') THEN
    ALTER TABLE "VisitInvoice" ADD CONSTRAINT "VisitInvoice_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ReviewRequest_customerId_fkey') THEN
    ALTER TABLE "ReviewRequest" ADD CONSTRAINT "ReviewRequest_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ReviewRequest_tenantId_fkey') THEN
    ALTER TABLE "ReviewRequest" ADD CONSTRAINT "ReviewRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'ReviewRequest_visitId_fkey') THEN
    ALTER TABLE "ReviewRequest" ADD CONSTRAINT "ReviewRequest_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "Visit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;



-- 2. Drift found on databases built before 2026-11-23 ----------------------

-- 20261123000000_add_copilot_communications_pwa was edited after release
-- (pgvector `vector` columns became JSONB). Databases migrated with the
-- first version still have vector columns. Convert them to JSONB arrays,
-- keeping every value.
DO $$
DECLARE c TEXT;
BEGIN
  FOREACH c IN ARRAY ARRAY['embedding', 'question_embedding', 'embedding_v2'] LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
       WHERE table_schema = current_schema() AND table_name = 'tenant_knowledge_chunks'
         AND column_name = c AND udt_name = 'vector'
    ) THEN
      EXECUTE format(
        'ALTER TABLE "tenant_knowledge_chunks" ALTER COLUMN %I DROP NOT NULL, '
        || 'ALTER COLUMN %I SET DATA TYPE JSONB USING to_jsonb(%I::real[])', c, c, c);
    END IF;
  END LOOP;
END $$;

-- The same first version had no full-text index on content_tsv.
CREATE INDEX IF NOT EXISTS "tenant_knowledge_chunks_content_tsv_idx"
  ON "tenant_knowledge_chunks" USING GIN ("content_tsv");

-- "TenantMembership" is a legacy table from an early `db push` that the
-- schema replaced with "Membership". Move it out of the app's schema
-- instead of dropping it, so its rows stay available for review.
DO $$ BEGIN
  IF to_regclass(format('%I.%I', current_schema(), 'TenantMembership')) IS NOT NULL THEN
    CREATE SCHEMA IF NOT EXISTS legacy_backup;
    IF to_regclass('legacy_backup."TenantMembership"') IS NULL THEN
      ALTER TABLE "TenantMembership" SET SCHEMA legacy_backup;
    END IF;
  END IF;
END $$;

-- VisitStep.templateStepId lost its foreign key on some databases. Restore
-- it as declared in the schema. If orphan rows exist the constraint is left
-- NOT VALID (new rows are still checked) instead of failing the deploy.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'VisitStep_templateStepId_fkey') THEN
    ALTER TABLE "VisitStep" ADD CONSTRAINT "VisitStep_templateStepId_fkey"
      FOREIGN KEY ("templateStepId") REFERENCES "FlowStepTemplate"("id")
      ON DELETE CASCADE ON UPDATE CASCADE NOT VALID;
    BEGIN
      ALTER TABLE "VisitStep" VALIDATE CONSTRAINT "VisitStep_templateStepId_fkey";
    EXCEPTION WHEN foreign_key_violation THEN
      RAISE NOTICE 'VisitStep_templateStepId_fkey left NOT VALID: orphan VisitStep rows exist';
    END;
  END IF;
END $$;
