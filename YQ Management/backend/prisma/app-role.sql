-- Creates or updates the restricted role the app can run as. Idempotent.
-- Run through scripts/db-app-role.sh, which supplies :app_user and :app_password.
\set ON_ERROR_STOP on

SELECT format('CREATE ROLE %I', :'app_user')
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = :'app_user') \gexec

ALTER ROLE :"app_user" LOGIN NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE NOREPLICATION
  PASSWORD :'app_password';

GRANT USAGE ON SCHEMA public TO :"app_user";
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO :"app_user";
GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public TO :"app_user";
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO :"app_user";
-- Migration history belongs to the owner.
REVOKE INSERT, UPDATE, DELETE ON "_prisma_migrations" FROM :"app_user";

-- Tables created by later migrations (run by this same owner) are covered too.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO :"app_user";
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT, UPDATE ON SEQUENCES TO :"app_user";

SELECT rolname, rolsuper, rolbypassrls,
       (SELECT count(*) FROM pg_tables t WHERE t.schemaname = 'public' AND t.tableowner = rolname) AS owned_tables
FROM pg_roles WHERE rolname = :'app_user';
