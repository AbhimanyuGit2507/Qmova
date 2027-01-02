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
| `FIELD_ENCRYPTION_WRITES=off` | Reads encrypted values, writes plain ones. `scripts/secure-server.sh` uses it while both copies of the app get the key. |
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
2. `npx tsx src/ops/encrypt-existing-fields.ts --dry-run --rotate` then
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
| `ClinicalNote.vitals` | JSON, stored as one encrypted JSON string |
| `VisitRecord.data`, `.rows` | JSON, stored as one encrypted JSON string |
| `PatientMedicalProfile.details` | JSON, stored as one encrypted JSON string |
| `ClinicalRecordVersion.snapshot` | JSON, stored as one encrypted JSON string |
| `Prescription.notes` | text |
| `Prescription.medications` | JSON, stored as one encrypted JSON string |
| `OutboundMessage.body` | text, cleared 30 days after sending |
| `SeatingGuest.diet` | text, cleared 30 days after the event |

Registry: `ENCRYPTED_COLUMNS` in `src/crypto/field-crypto.ts`. None of these columns is
filtered, sorted or searched on (checked with grep). Do not add a column that is.

Not covered: customer PII
(`Customer` name/email/phone already have the separate strict-privacy-mode vault),
`TenantEmailSettings.smtpConfigEncrypted` and `WebhookEndpoint.secret` (both use the older
ciphers, see "Older ciphers"),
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
  `copilot.service.ts` (`updateTenantQuota`); read (decrypted) in
  `ai-quota.ts`.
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

### Older ciphers and JWT_SECRET

Customer details in strict privacy mode, webhook signing secrets (`ENC:` values) and SMTP
settings use separate ciphers whose key is `ENCRYPTION_KEY` / `EMAIL_ENCRYPTION_KEY`, or
`JWT_SECRET` when those are empty. `src/crypto/secret-ring.ts` lets them also read values
written with `JWT_SECRET` or any of `LEGACY_ENCRYPTION_SECRETS`, and
`src/ops/reencrypt-legacy-secrets.ts` moves them to the current key, so `JWT_SECRET` can be
rotated without losing data. Kiosk links are also signed with `JWT_SECRET` and must be
opened again after a rotation. Steps: `docs/GO_LIVE_RUNBOOK.md`.

### Backfill

`backend/src/ops/encrypt-existing-fields.ts` (run from `backend/`; needs `DATABASE_URL`
and a key):

```
npx tsx src/ops/encrypt-existing-fields.ts --dry-run          # counts only, writes nothing
npx tsx src/ops/encrypt-existing-fields.ts --yes              # encrypt plaintext rows
npx tsx src/ops/encrypt-existing-fields.ts --yes --rotate     # also move old-key rows to the active key
npx tsx src/ops/encrypt-existing-fields.ts --model=Tenant     # one model
npx tsx src/ops/encrypt-existing-fields.ts --schema=name      # non-default Postgres schema
```

It prints the target database (no password) and per-model counts only, never values. It
refuses to write without `--yes`. It is idempotent and resumable. Take a backup first, and
configure the key on the running app BEFORE backfilling (otherwise the app cannot read what
the script wrote).

In production `scripts/secure-server.sh` does all of this after a deploy: it makes the key,
lets every copy read before one writes, encrypts what is stored and then requires the key.

## B. Tenant row-level security (backstop)

Migrations: `20261206900000_tenant_rls_backstop`, `20261223130000_tenant_rls_all_tables`.
Helper: `src/prisma/with-tenant.ts` (`withTenant`, `withRlsBypass`).

### What it does

`app_apply_tenant_policies()` enables RLS and the policy `tenant_isolation` on every table
with a `tenantId` or `tenant_id` column. A migration that adds such a table must end with
`SELECT app_apply_tenant_policies();`; `scripts/check-rls.js` fails CI otherwise. A row is
visible/writable when `app_tenant_visible("tenantId")` is true, i.e. when:

1. `app.tenant_id` is unset or empty (caller has not opted in: **nothing changes**), unless
   `app.rls_strict = 'on'`,
2. `app.bypass_rls = 'on'` (transaction-local escape hatch for cross-tenant jobs), or
3. `"tenantId" = current_setting('app.tenant_id', true)`.

Rows without a tenant can be read by everyone only in `BlueprintFlow`, `WhatsAppTemplate` and
`suppressed_emails`, which hold shared defaults.

`withTenant(prisma, tenantId, fn)` runs `fn(tx)` in an interactive transaction that starts
with `set_config('app.tenant_id', $1, true)` (transaction-local, cannot leak across pooled
connections). It rejects an empty tenant id. Use `tx` for every query inside `fn`.

Currently used by: `src/developer/public-api.service.ts` (all reads) and the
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

### Running as a restricted user

`scripts/db-app-role.sh` creates a role that is not a superuser, does not own the tables and
cannot bypass RLS. With `APP_DB_USER`/`APP_DB_PASSWORD` in `.env` the app uses it, while
migrations keep running as the owner. Steps and undo: `docs/GO_LIVE_RUNBOOK.md`, section 8.

Measured on scratch databases with the end-to-end suites:

| Connection | Result |
| --- | --- |
| table owner (as today) | 45 of 50 pass; the 5 failures are older and unrelated |
| restricted role | the same 45 pass, the same 5 fail |
| restricted role, `app.rls_strict = 'on'` | 1 passes, 49 fail |

CI runs the end-to-end tests as the restricted role, so a query that needs owner rights is
caught there. Switching to the role is therefore safe as far as tested, and gives real
protection to the code that uses `withTenant`.

**Full isolation is far away.** The third line shows why: nearly every query runs without
saying which tenant it is for. Strict mode needs every request to run under `withTenant` and
every cross-tenant job under `withRlsBypass` first. A workable order: public endpoints without
sign-in, then payments, then clinical records, then the rest, one module at a time, running
its tests with `ALTER ROLE qmova_app SET app.rls_strict = 'on'` on a scratch database. Do not
turn it on in production before the whole suite passes that way.
