/**
 * Fails when a table that stores a tenant has no row-level-security policy.
 * Run after `prisma migrate deploy`:  DATABASE_URL=... node scripts/check-rls.js
 *
 * Fix a failure by ending your migration with:  SELECT app_apply_tenant_policies();
 */
const { Client } = require('pg');

const MISSING_POLICY = `
  SELECT DISTINCT c.table_name
  FROM information_schema.columns c
  JOIN information_schema.tables t
    ON t.table_schema = c.table_schema AND t.table_name = c.table_name
  JOIN pg_class k ON k.oid = format('%I.%I', c.table_schema, c.table_name)::regclass
  WHERE c.table_schema = 'public'
    AND t.table_type = 'BASE TABLE'
    AND c.column_name IN ('tenantId', 'tenant_id')
    AND NOT (k.relrowsecurity AND EXISTS (
      SELECT 1 FROM pg_policies p
      WHERE p.schemaname = c.table_schema AND p.tablename = c.table_name
        AND p.policyname = 'tenant_isolation'
    ))
  ORDER BY 1`;

async function main() {
  const db = new Client({
    connectionString: process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL,
  });
  await db.connect();
  try {
    const { rows: missing } = await db.query(MISSING_POLICY);
    const { rows: covered } = await db.query(
      `SELECT count(*)::int AS n FROM pg_policies WHERE schemaname = 'public' AND policyname = 'tenant_isolation'`,
    );
    // An empty or unmigrated database would otherwise pass.
    if (covered[0].n === 0) throw new Error('no tenant policies found: run the migrations first');
    if (missing.length > 0) {
      console.error(
        `Tables with a tenant column but no tenant_isolation policy:\n  ${missing
          .map((r) => r.table_name)
          .join('\n  ')}\nEnd your migration with: SELECT app_apply_tenant_policies();`,
      );
      process.exitCode = 1;
      return;
    }
    console.log(`Tenant policies: ${covered[0].n} tables covered, none missing.`);
  } finally {
    await db.end();
  }
}

main().catch((e) => {
  console.error(`RLS check failed: ${e.message}`);
  process.exit(1);
});
