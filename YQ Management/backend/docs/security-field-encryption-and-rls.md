# Field encryption and tenant row-level security

Two defence-in-depth controls. Neither replaces the existing `where: { tenantId }`
filters or access checks.

## A. Field encryption (AES-256-GCM)

Code: `src/crypto/` (`field-cipher.ts`, `key-provider.ts`, `field-crypto.ts`).

### Format

`enc:v1:<keyId>:<iv>:<tag>:<ciphertext>` (iv, tag, ciphertext are base64url).

- Random 12-byte IV per value.
- The column (for example `ClinicalNote.diagnosis`) is bound in as GCM associated
  data, so a ciphertext copied into another column fails to decrypt.
- Encrypt with the first key of the ring; decrypt with any key of the ring.
- Anything not starting with `enc:v1:` is legacy plaintext and is returned as is on
  read, so nothing breaks before the backfill.
- Encrypting an already-encrypted value is a no-op (writes are idempotent).
- Not bound to the row or tenant (the id is not known on create). A ciphertext could
  be moved between rows of the same column by someone with database write access.

### Configuration

| Variable | Meaning |
| --- | --- |
| `FIELD_ENCRYPTION_KEYS` | `id1:base64key,id2:base64key`. First = active. Each key is 32 bytes (base64, base64url or 64 hex chars). Key ids: `[A-Za-z0-9_-]{1,32}`. |
| `FIELD_ENCRYPTION_KEY` | A single key (id `k1`). Used only when `FIELD_ENCRYPTION_KEYS` is empty. |
| `REQUIRE_FIELD_ENCRYPTION=true` | In production, refuse to boot when no valid key is configured. |

Generate a key: `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`

**No key configured:** the app still runs. New values are stored as plaintext and one
warning is logged ("stored as PLAINTEXT"). A startup warning is also printed by the env
check. Set `REQUIRE_FIELD_ENCRYPTION=true` to make that fatal in production. A malformed
key is always reported by the env check (fatal in production), and the message never
contains the key.

If the database holds `enc:v1:` values and the key is missing (or the key id is gone),
reading throws `FieldCryptoError` for that value instead of returning ciphertext.
In staff visit lists a bad clinical row is logged and shown empty rather than failing
the whole list.

### Rotation

1. Generate a new key; put it FIRST: `FIELD_ENCRYPTION_KEYS=new:<k2>,old:<k1>`; deploy.
   New writes use `new`; old values still decrypt.
2. `npx tsx scripts/encrypt-existing-fields.ts --dry-run --rotate` then
   `... --yes --rotate` to re-encrypt old-key values.
3. When the dry run reports `needsWork=0`, remove `old` from the ring.

### KMS

`KeyProvider` (in `key-provider.ts`) is the extension point: it loads keys once in
`init()` and then answers synchronously. `EnvKeyProvider` is implemented. `KmsKeyProvider`
is a documented **stub** (the AWS KMS SDK is not installed in this repo, so no real KMS
provider exists yet). To add one, install `@aws-sdk/client-kms`, implement `init()` to
decrypt wrapped data keys into the ring, and call `configureFieldCrypto(provider)` at boot.

### Covered fields

| Model.column | Kind |
| --- | --- |
| `Tenant.metaCloudToken` | text |
| `Tenant.aiConfig` | JSON object: only string properties whose name ends in key/token/secret/password (for example `geminiKey`, `groqKey`, `apiKey`); `enabled`, quotas etc. stay readable |
| `PaymentProvider.privateKey` | text |
| `SsoConnection.clientSecret` | text |
| `GoogleIntegration.accessToken`, `.refreshToken` | text |
| `ClinicalNote.symptoms`, `.diagnosis`, `.plan` | text |
| `Prescription.notes` | text |
| `Prescription.medications` | JSON, stored as one encrypted JSON string |

Registry: `ENCRYPTED_COLUMNS` in `src/crypto/field-crypto.ts`. None of these columns is
filtered, sorted or searched on (checked with grep). Do not add a column that is.

Not covered: `ClinicalNote.vitals` (JSON), `PatientMedicalProfile.*`, customer PII
(`Customer` name/email/phone already have the separate strict-privacy-mode vault),
`TenantEmailSettings.smtpConfigEncrypted` (has its own encryption), `WebhookEndpoint.secret`,
audit logs, backups, and anything written outside the listed sites.

### Why call sites and not a Prisma client extension

Most services use the base `PrismaService` client, not `extendedClient`, and several secrets
are read through nested `include`s (`location.googleIntegration`, `visit.clinicalNotes`),
which a query extension does not see. An extension would therefore miss reads and could
silently leave ciphertext in a token that is then sent to Meta or Google. Decrypt-at-use and
encrypt-at-write at an enumerated list of sites is easier to verify. The sites:

- `Tenant.metaCloudToken`: written in `tenant.service.ts` (`updateTenant`) and
  `whatsapp-gateway.service.ts` (embedded signup); read (decrypted) in
  `whatsapp-gateway.service.ts` (send, health, test message) and `whatsapp-meta.service.ts`
  (every `Bearer` header).
- `Tenant.aiConfig`: written in `tenant.service.ts` (`updateTenant`) and
  `copilot.service.ts` (`updateTenantQuota`); read (decrypted) in `ai-setup.service.ts`.
  `whatsapp.service.ts` and the copilot usage list read only non-secret properties.
- `PaymentProvider.privateKey`: written in `billing-config.service.ts` (seed); read in
  `ozow.provider.ts` (checkout and notification verification).
- `GoogleIntegration`: written in `auth.service.ts` (two upserts) and `google.service.ts`
  (two token refresh writes); read (decrypted) in `google.service.ts`
  (`getAuthenticatedClient`, `disconnectIntegration`, `getSettings`).
- Clinical records: `visit-clinical.service.ts` (all reads and writes) and the staff list in
  `visit-query.service.ts` (`include: clinicalNotes, prescriptions`).

Gotchas: `updateTenant`, `getTenantById` and `exportData` return the full tenant row, so those responses now
carry ciphertext for these columns (they used to return the plaintext token). Re-saving
such a value is safe because encryption is idempotent. A new place that reads or writes one
of these columns must use `decryptFields` / `encryptFields` (or `decryptColumn` / `encryptColumn`).

### Backfill

`backend/scripts/encrypt-existing-fields.ts` (run from `backend/`; needs `DATABASE_URL`
and a key):

```
npx tsx scripts/encrypt-existing-fields.ts --dry-run          # counts only, writes nothing
npx tsx scripts/encrypt-existing-fields.ts --yes              # encrypt plaintext rows
npx tsx scripts/encrypt-existing-fields.ts --yes --rotate     # also move old-key rows to the active key
npx tsx scripts/encrypt-existing-fields.ts --model=Tenant     # one model
npx tsx scripts/encrypt-existing-fields.ts --schema=name      # non-default Postgres schema
```

It prints the target database (no password) and per-model counts only, never values. It
refuses to write without `--yes`. It is idempotent and resumable. Take a backup first, and
configure the key on the running app BEFORE backfilling (otherwise the app cannot read what
the script wrote).

## B. Tenant row-level security (backstop)

Migration: `prisma/migrations/20261206900000_tenant_rls_backstop/migration.sql`.
Helper: `src/prisma/with-tenant.ts` (`withTenant`, `withRlsBypass`).

### What it does

Enables RLS and creates policy `tenant_isolation` on: `Visit`, `VisitStep`,
`VisitStepEvent`, `Customer`, `Appointment`, `Service`, `Queue`, `Location`, `Staff`,
`Resource`, `ClinicalNote`, `Prescription`, `PatientMedicalProfile`, `BookingPayment`,
`Transaction`, `VisitInvoice`, `Invoice`, `TenantPaymentAccount`, `GoogleIntegration`,
`AuditLog`, `ApiKey` (a table or `tenantId` column that does not exist is skipped with a
notice). A row is visible/writable when `app_tenant_visible("tenantId")` is true, i.e. when:

1. `app.tenant_id` is unset or empty (caller has not opted in: **nothing changes**),
2. `app.bypass_rls = 'on'` (transaction-local escape hatch for cross-tenant jobs), or
3. `"tenantId" = current_setting('app.tenant_id', true)`.

`withTenant(prisma, tenantId, fn)` runs `fn(tx)` in an interactive transaction that starts
with `set_config('app.tenant_id', $1, true)` (transaction-local, cannot leak across pooled
connections). It rejects an empty tenant id. Use `tx` for every query inside `fn`.

Currently used by: `src/developer/public-api.controller.ts` (both endpoints) and the
unauthenticated TV-display reads `getTenantRecentlyCalledTokens` / `getTenantUpcomingTokens`
in `src/tenant/tenant.service.ts`. Cost: one extra statement plus a held connection for the
duration of the read.

### What it does NOT do (read this)

- **The policies only constrain callers that set `app.tenant_id`.** Every other query path
  (almost the whole app) is unchanged and unprotected by RLS. Rule 1 means a caller that
  forgets to opt in is not blocked.
- **They only bite for a role that is subject to RLS.** Superusers, roles with `BYPASSRLS`
  and the table owner skip policies (the owner too unless `FORCE ROW LEVEL SECURITY`). If the
  app connects as the owner or a superuser (the local dev database does, as `postgres`),
  the policies have no effect at all. This was verified locally only with a throwaway
  non-owner role; it is not enforced in any real environment until the checklist below is done.
- `app.bypass_rls` is a convention, not a boundary: any code that can run SQL can set it.
- `AuditLog` rows with a NULL `tenantId` are hidden from opted-in callers.

### Ops checklist (do NOT run FORCE as part of the migration)

1. Create a dedicated runtime role that is not a superuser, not `BYPASSRLS`, and does not own the tables:
   ```sql
   CREATE ROLE qmova_app LOGIN PASSWORD '<secret>' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
   GRANT USAGE ON SCHEMA public TO qmova_app;
   GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO qmova_app;
   GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO qmova_app;
   ALTER DEFAULT PRIVILEGES IN SCHEMA public
     GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO qmova_app;
   ```
2. Keep migrations running as the owner (`prisma migrate deploy` with the owner's `DATABASE_URL`);
   point the app's `DATABASE_URL` at `qmova_app`. Cron jobs and workers that run in the app
   process use the app role; that is fine while rule 1 is in place (they set no tenant).
3. Verify a non-owner role is really restricted:
   ```sql
   SELECT rolname, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user;  -- both false
   SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'Visit';
   ```
4. Optional, only if the app must ever connect as the table owner: force RLS for owners too
   (one statement per table; do it in a maintenance window, then run the app's smoke tests):
   ```sql
   ALTER TABLE "Visit" FORCE ROW LEVEL SECURITY;  -- repeat per table in the list above
   ```
   Undo with `ALTER TABLE "Visit" NO FORCE ROW LEVEL SECURITY;`.
5. Smoke test inside one transaction as `qmova_app`:
   `BEGIN; SELECT set_config('app.tenant_id','<tenant A>',true); SELECT count(*) FROM "Visit" WHERE "tenantId" = '<tenant B>'; ROLLBACK;` must return 0.
6. Roll back entirely: `ALTER TABLE "<t>" DISABLE ROW LEVEL SECURITY;` per table (policies can stay).

Tightening later (not done): drop rule 1 from `app_tenant_visible` so a missing tenant
setting returns no rows, after every code path runs under `withTenant` or `withRlsBypass`.
