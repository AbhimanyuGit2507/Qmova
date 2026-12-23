-- Tenant row-level security for EVERY table with a tenant column.
--
-- Extends 20261206900000_tenant_rls_backstop (21 tables) to all of them, and
-- leaves behind a function so later migrations can cover their new tables:
--
--   SELECT app_apply_tenant_policies();
--
-- (scripts/check-rls.js fails CI when a migration forgets.)
--
-- Inert for the current setup: policies are skipped for superusers and table
-- owners, and rows stay visible to callers that do not set app.tenant_id.
-- FORCE is deliberately not used.

-- Same rules as before plus one switch, off by default. With
--   ALTER ROLE qmova_app SET app.rls_strict = 'on';
-- a caller that sets neither app.tenant_id nor app.bypass_rls sees no rows.
-- It is a role setting so it can be turned off again without a deploy.
CREATE OR REPLACE FUNCTION app_tenant_visible(row_tenant_id text)
RETURNS boolean
LANGUAGE sql
STABLE
PARALLEL SAFE
AS $$
  SELECT (COALESCE(current_setting('app.tenant_id', true), '') = ''
          AND COALESCE(current_setting('app.rls_strict', true), '') <> 'on')
      OR COALESCE(current_setting('app.bypass_rls', true), '') = 'on'
      OR row_tenant_id = current_setting('app.tenant_id', true)
$$;

CREATE OR REPLACE FUNCTION app_apply_tenant_policies()
RETURNS integer
LANGUAGE plpgsql
AS $$
DECLARE
  r record;
  applied integer := 0;
  read_rule text;
BEGIN
  FOR r IN
    SELECT c.table_name, c.column_name
    FROM information_schema.columns c
    JOIN information_schema.tables t
      ON t.table_schema = c.table_schema AND t.table_name = c.table_name
    WHERE c.table_schema = current_schema()
      AND t.table_type = 'BASE TABLE'
      AND c.column_name IN ('tenantId', 'tenant_id')
      AND NOT EXISTS (
        SELECT 1 FROM pg_policies p
        WHERE p.schemaname = c.table_schema AND p.tablename = c.table_name
      )
    ORDER BY c.table_name
  LOOP
    -- In these tables a NULL tenant marks rows shared with every business.
    -- Anyone may read those; only a caller without a tenant may write them.
    -- Elsewhere (logs, sales enquiries) NULL means platform-only: stay hidden.
    read_rule := format('app_tenant_visible(%I)', r.column_name);
    IF r.table_name IN ('BlueprintFlow', 'WhatsAppTemplate', 'suppressed_emails') THEN
      read_rule := format('%I IS NULL OR %s', r.column_name, read_rule);
    END IF;
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', r.table_name);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (%s) WITH CHECK (app_tenant_visible(%I))',
      r.table_name, read_rule, r.column_name
    );
    applied := applied + 1;
  END LOOP;
  RETURN applied;
END
$$;

-- ENABLE ROW LEVEL SECURITY needs a brief exclusive lock per table. Give up
-- rather than queue behind a long query and stall the live site.
DO $$
BEGIN
  PERFORM set_config('lock_timeout', '15s', true);
  PERFORM app_apply_tenant_policies();
END
$$;
