/**
 * Moves data written by the two older ciphers onto their current first secret
 * (ENCRYPTION_KEY / EMAIL_ENCRYPTION_KEY, see src/crypto/secret-ring.ts), so an
 * old JWT_SECRET can be dropped from LEGACY_ENCRYPTION_SECRETS.
 *
 * Covers Customer name/email/phone, Visit notes/formResponses ("ENC:" values
 * written in strict privacy mode), webhook signing secrets and
 * tenant_email_settings SMTP settings.
 *
 * Idempotent: values the first secret can already read are skipped. A value no
 * secret can read is reported and left alone. Prints counts and ids only.
 *
 *   docker exec yq-backend-1 node dist/ops/reencrypt-legacy-secrets.js --dry-run
 *   docker exec yq-backend-1 node dist/ops/reencrypt-legacy-secrets.js --yes
 */
import 'dotenv/config';
import {
  decryptSmtpConfig,
  encryptSmtpConfig,
} from '../email/email-crypto.util';
import { encrypt, tryDecrypt } from '../utils/encryption.util';
import { assertMayWrite, connect, describeTarget } from './ops-db';

const BATCH = 200;
const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');

/** Runs `fn` with only the first secret available. */
function withFirstSecretOnly<T>(dedicated: string, fn: () => T): T {
  const saved = { ...process.env };
  try {
    process.env.JWT_SECRET = saved[dedicated] || saved.JWT_SECRET;
    process.env.LEGACY_ENCRYPTION_SECRETS = '';
    return fn();
  } finally {
    process.env.JWT_SECRET = saved.JWT_SECRET;
    process.env.LEGACY_ENCRYPTION_SECRETS =
      saved.LEGACY_ENCRYPTION_SECRETS ?? '';
  }
}

/** New stored value, undefined when nothing to do. Throws when unreadable. */
function movePii(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.startsWith('ENC:')) return undefined;
  if (withFirstSecretOnly('ENCRYPTION_KEY', () => tryDecrypt(value)) !== null) {
    return undefined;
  }
  const plain = tryDecrypt(value);
  if (plain === null) throw new Error('unreadable');
  return encrypt(plain);
}

function moveSmtp(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  if (
    withFirstSecretOnly('EMAIL_ENCRYPTION_KEY', () => decryptSmtpConfig(value))
  ) {
    return undefined;
  }
  const config = decryptSmtpConfig(value);
  if (!config) throw new Error('unreadable');
  return encryptSmtpConfig(config);
}

type Row = { id: string } & Record<string, unknown>;

async function main() {
  console.log(`Target: ${describeTarget()} (${DRY_RUN ? 'DRY RUN' : 'WRITE'})`);
  assertMayWrite(args);
  const prisma = connect();
  let unreadable = 0;

  const run = async (
    label: string,
    columns: string[],
    move: (value: unknown) => string | undefined,
    page: (cursor?: string) => Promise<Row[]>,
    save: (id: string, data: Record<string, string>) => Promise<unknown>,
  ) => {
    let scanned = 0;
    let changed = 0;
    let cursor: string | undefined;
    for (;;) {
      const rows = await page(cursor);
      if (rows.length === 0) break;
      cursor = rows[rows.length - 1].id;
      for (const row of rows) {
        scanned++;
        const data: Record<string, string> = {};
        for (const column of columns) {
          try {
            const next = move(row[column]);
            if (next !== undefined) data[column] = next;
          } catch {
            unreadable++;
            console.error(
              `  ! ${label} ${row.id}.${column}: no secret can read it`,
            );
          }
        }
        if (Object.keys(data).length === 0) continue;
        changed++;
        if (!DRY_RUN) await save(row.id, data);
      }
    }
    console.log(
      `${label.padEnd(20)} scanned=${scanned} ${DRY_RUN ? 'needsWork' : 'rewritten'}=${changed}`,
    );
  };

  const paging = (cursor?: string) => ({
    orderBy: { id: 'asc' as const },
    take: BATCH,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  });

  try {
    await run(
      'Customer',
      ['name', 'email', 'phone'],
      movePii,
      (cursor) =>
        prisma.customer.findMany({
          select: { id: true, name: true, email: true, phone: true },
          ...paging(cursor),
        }),
      (id, data) => prisma.customer.update({ where: { id }, data }),
    );
    await run(
      'Visit',
      ['notes', 'formResponses'],
      movePii,
      (cursor) =>
        prisma.visit.findMany({
          select: { id: true, notes: true, formResponses: true },
          ...paging(cursor),
        }),
      (id, data) => prisma.visit.update({ where: { id }, data }),
    );
    await run(
      'WebhookEndpoint',
      ['secret'],
      movePii,
      (cursor) =>
        prisma.webhookEndpoint.findMany({
          select: { id: true, secret: true },
          ...paging(cursor),
        }),
      (id, data) => prisma.webhookEndpoint.update({ where: { id }, data }),
    );
    // Keyed by tenant and one row each, so a single page is enough.
    await run(
      'TenantEmailSettings',
      ['smtpConfigEncrypted'],
      moveSmtp,
      async (cursor) =>
        cursor
          ? []
          : (
              await prisma.tenantEmailSettings.findMany({
                select: { tenantId: true, smtpConfigEncrypted: true },
              })
            ).map(({ tenantId, ...rest }) => ({ id: tenantId, ...rest })),
      (tenantId, data) =>
        prisma.tenantEmailSettings.update({ where: { tenantId }, data }),
    );
  } finally {
    await prisma.$disconnect();
  }
  if (DRY_RUN) console.log('Dry run: nothing was written.');
  if (unreadable > 0) {
    console.error(
      `${unreadable} value(s) could not be read. Keep the old secret.`,
    );
    process.exitCode = 2;
  }
}

main().catch((e: unknown) => {
  console.error('Re-encryption failed:', (e as Error).message);
  process.exit(1);
});
