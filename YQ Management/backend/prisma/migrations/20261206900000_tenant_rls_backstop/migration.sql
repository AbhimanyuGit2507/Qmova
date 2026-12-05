-- Tenant row-level security: a defence-in-depth BACKSTOP, not the primary control.
--
-- The application already scopes every query by tenantId. This migration adds a
-- second, database-level check for callers that opt in by running their
-- queries inside a transaction that sets  app.tenant_id  (see
-- src/prisma/with-tenant.ts):
--
--   SELECT set_config('app.tenant_id', '<tenant id>', true);
--
-- A policy lets a row through when ANY of these holds:
--   1. app.tenant_id is unset or empty  -> the caller has not opted in, so
--      nothing changes for existing code (this is the rollout switch);
--   2. app.bypass_rls = 'on'            -> explicit, transaction-local escape
--      hatch for cross-tenant jobs (see withRlsBypass);
--   3. the row's tenantId equals app.tenant_id.
--
-- IMPORTANT (see docs/security-field-encryption-and-rls.md):
--   * Policies are NOT enforced against superusers, roles with BYPASSRLS, or the
--     table owner (unless FORCE ROW LEVEL SECURITY is set). The application
--     must connect as a plain role for this to bite. This migration does NOT
--     run FORCE and does NOT create or alter roles.
--   * Condition 1 means a caller that forgets to set the tenant is NOT blocked.
--     That is deliberate for the first rollout; tightening it is a later step.
--
-- Safe to re-run: policies are dropped and recreated; tables or tenantId
-- columns that do not exist in an environment are skipped with a notice.

CREATE OR REPLACE FUNCTION app_tenant_visible(row_tenant_id text)
RETURNS boolean
LANGUAGE sql
STABLE
PARALLEL SAFE
AS $$
  SELECT COALESCE(current_setting('app.tenant_id', true), '') = ''
      OR COALESCE(current_setting('app.bypass_rls', true), '') = 'on'
      OR row_tenant_id = current_setting('app.tenant_id', true)
$$;

DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'Visit', 'VisitStep', 'VisitStepEvent', 'Customer', 'Appointment',
    'Service', 'Queue', 'Location', 'Staff', 'Resource',
    'ClinicalNote', 'Prescription', 'PatientMedicalProfile',
    'BookingPayment', 'Transaction', 'VisitInvoice', 'Invoice',
    'TenantPaymentAccount', 'GoogleIntegration',
    'AuditLog', 'ApiKey'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = current_schema()
        AND table_name = t
        AND column_name = 'tenantId'
    ) THEN
      EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
      EXECUTE format(
        'CREATE POLICY tenant_isolation ON %I
           USING (app_tenant_visible("tenantId"))
           WITH CHECK (app_tenant_visible("tenantId"))',
        t
      );
    ELSE
      RAISE NOTICE 'RLS skipped: table % or its tenantId column does not exist', t;
    END IF;
  END LOOP;
END
$$;
