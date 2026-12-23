-- Read-only review of who can do what, and of plans nobody paid for.
--   docker exec -i yq-postgres psql -X -U postgres -d yq_queue < scripts/sql/security-review.sql
-- It changes nothing: the whole file runs in a read-only transaction.
\set ON_ERROR_STOP on
\pset null '-'
BEGIN TRANSACTION READ ONLY;

\echo '== 1. Super admins. You should recognise every line.'
SELECT u.email, t.subdomain,
       u.password IS NOT NULL AS has_password, u."googleId" IS NOT NULL AS google,
       (SELECT max(s."lastActiveAt") FROM "UserSession" s WHERE s."userId" = u.id) AS last_active
FROM "User" u JOIN "Tenant" t ON t.id = u."tenantId"
WHERE u.role = 'SUPER_ADMIN' ORDER BY u.email;

\echo '== 2. Super admin rights given through a membership. Expected: none you do not know.'
SELECT u.email, t.subdomain, m.status, m."createdAt"::date AS created
FROM "Membership" m JOIN "User" u ON u.id = m."userId" JOIN "Tenant" t ON t.id = m."tenantId"
WHERE m.role = 'SUPER_ADMIN' ORDER BY m."createdAt";

\echo '== 3. Super admin invitations. Expected: none.'
SELECT i.id, i.email, t.subdomain, i."usedCount", i."maxUses", i."expiresAt", i."createdAt"
FROM "Invitation" i JOIN "Tenant" t ON t.id = i."tenantId"
WHERE i.role = 'SUPER_ADMIN' ORDER BY i."createdAt";

\echo '== 4. Open owner and admin invitations that can still be used.'
SELECT i.id, i.email, i.role, t.subdomain, i."usedCount", i."maxUses", i."expiresAt"
FROM "Invitation" i JOIN "Tenant" t ON t.id = i."tenantId"
WHERE i.role IN ('OWNER', 'ADMIN') AND NOT i.used AND i."usedCount" < i."maxUses"
  AND (i."expiresAt" IS NULL OR i."expiresAt" > now())
ORDER BY i."createdAt";

\echo '== 5. Active paid plans without any completed payment. Expected: only ones you gave away.'
SELECT t.name, t.subdomain, p.name AS plan, p.price, p.currency, s."createdAt"::date AS since,
       s."currentPeriodEnd"::date AS until,
       (SELECT string_agg(DISTINCT x.status, ', ') FROM "Transaction" x WHERE x."tenantId" = s."tenantId") AS payment_attempts
FROM "Subscription" s JOIN "Plan" p ON p.id = s."planId" JOIN "Tenant" t ON t.id = s."tenantId"
WHERE s.status = 'ACTIVE' AND p.price > 0
  AND NOT EXISTS (SELECT 1 FROM "Transaction" x WHERE x."tenantId" = s."tenantId" AND x.status = 'COMPLETE' AND x.amount > 0)
ORDER BY s."createdAt";

\echo '== 6. Database users. Only the owner should be a superuser.'
SELECT rolname, rolsuper, rolbypassrls, rolcanlogin FROM pg_roles WHERE rolname NOT LIKE 'pg\_%' ORDER BY 1;

\echo '== 7. API keys and webhook addresses in use.'
SELECT t.subdomain, k.name, k.prefix, k.scopes, k."lastUsedAt" FROM "ApiKey" k JOIN "Tenant" t ON t.id = k."tenantId"
WHERE k."revokedAt" IS NULL ORDER BY 1;
SELECT t.subdomain, w.url, w.active, w."createdAt"::date AS created FROM "WebhookEndpoint" w JOIN "Tenant" t ON t.id = w."tenantId" ORDER BY 1;
ROLLBACK;
