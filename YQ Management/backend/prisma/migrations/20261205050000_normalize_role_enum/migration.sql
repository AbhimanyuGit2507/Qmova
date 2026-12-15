-- Repair: the Role enum reached its current values (SUPER_ADMIN, OWNER,
-- ADMIN, MANAGER, STAFF) through `prisma db push`, never a migration. The
-- migration history alone stops at ADMIN, OPERATOR, SUPER_ADMIN,
-- TENANT_ADMIN, MANAGER, so a fresh database failed at add_membership.
--
-- Databases whose enum already matches the schema (production, existing
-- local DBs) skip this block entirely. Otherwise the type is rebuilt with
-- the schema's values; legacy rows are mapped OPERATOR -> STAFF and
-- TENANT_ADMIN -> OWNER, so no row is lost.
DO $$
DECLARE
  current_labels TEXT[];
  col RECORD;
BEGIN
  SELECT array_agg(e.enumlabel::TEXT ORDER BY e.enumsortorder)
    INTO current_labels
    FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
   WHERE t.typname = 'Role';

  IF current_labels = ARRAY['SUPER_ADMIN','OWNER','ADMIN','MANAGER','STAFF'] THEN
    RETURN;
  END IF;

  CREATE TYPE "Role_new" AS ENUM ('SUPER_ADMIN', 'OWNER', 'ADMIN', 'MANAGER', 'STAFF');

  FOR col IN
    SELECT c.relname AS tbl, a.attname AS colname,
           pg_get_expr(d.adbin, d.adrelid) AS default_expr
      FROM pg_attribute a
      JOIN pg_class c ON c.oid = a.attrelid AND c.relkind = 'r'
      JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = current_schema()
      JOIN pg_type t ON t.oid = a.atttypid AND t.typname = 'Role'
      LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
     WHERE a.attnum > 0 AND NOT a.attisdropped
  LOOP
    EXECUTE format('ALTER TABLE %I ALTER COLUMN %I DROP DEFAULT', col.tbl, col.colname);
    EXECUTE format(
      'ALTER TABLE %I ALTER COLUMN %I TYPE "Role_new" USING (CASE %I::TEXT '
      || 'WHEN ''OPERATOR'' THEN ''STAFF'' WHEN ''TENANT_ADMIN'' THEN ''OWNER'' '
      || 'ELSE %I::TEXT END)::"Role_new"',
      col.tbl, col.colname, col.colname, col.colname);
    IF col.default_expr IS NOT NULL THEN
      EXECUTE format('ALTER TABLE %I ALTER COLUMN %I SET DEFAULT %s', col.tbl, col.colname,
        replace(replace(replace(col.default_expr, '"Role"', '"Role_new"'),
          '''OPERATOR''', '''STAFF'''), '''TENANT_ADMIN''', '''OWNER'''));
    END IF;
  END LOOP;

  DROP TYPE "Role";
  ALTER TYPE "Role_new" RENAME TO "Role";
END $$;
