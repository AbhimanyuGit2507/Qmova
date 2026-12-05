/**
 * Encrypts existing plaintext values of the columns listed in
 * src/crypto/field-crypto.ts (ENCRYPTED_COLUMNS), and optionally re-encrypts
 * values written with an older key (--rotate).
 *
 * Idempotent: values that are already encrypted (and, with --rotate, already
 * under the active key) are skipped, so it is safe to re-run or to resume.
 *
 * Usage (from backend/, needs DATABASE_URL and FIELD_ENCRYPTION_KEY[S]):
 *   npx tsx scripts/encrypt-existing-fields.ts --dry-run   # counts only, writes nothing
 *   npx tsx scripts/encrypt-existing-fields.ts --yes       # encrypt plaintext (--yes is required to write)
 *   npx tsx scripts/encrypt-existing-fields.ts --yes --rotate   # also move old-key values to the active key
 *   npx tsx scripts/encrypt-existing-fields.ts --model=ClinicalNote   # one model only
 *   npx tsx scripts/encrypt-existing-fields.ts --schema=other         # non-default Postgres schema
 *
 * Output is counts only: no value is ever printed. Take a database backup
 * first; run it while traffic is low (a row edited during the run is
 * re-encrypted from the version this script read).
 */
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  ENCRYPTED_COLUMNS,
  SECRET_PROPERTY,
  getFieldCipher,
  isEncrypted,
} from '../src/crypto';

// eslint-disable-next-line @typescript-eslint/no-require-imports
require('dotenv').config({ quiet: true });

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const ROTATE = args.includes('--rotate');
const ONLY_MODEL = args.find((a) => a.startsWith('--model='))?.split('=')[1];
const SCHEMA = args.find((a) => a.startsWith('--schema='))?.split('=')[1];
const BATCH = 200;

const delegateName = (model: string) =>
  model.charAt(0).toLowerCase() + model.slice(1);

interface Counts {
  scanned: number;
  needsWork: number;
  written: number;
  failed: number;
}

async function main() {
  const cipher = getFieldCipher();
  if (!cipher.enabled && !DRY_RUN) {
    console.error(
      'No FIELD_ENCRYPTION_KEY(S) configured: nothing to encrypt with. Aborting.',
    );
    process.exit(1);
  }
  console.log(
    `Field encryption backfill (${DRY_RUN ? 'DRY RUN' : 'WRITE'}${ROTATE ? ', rotate' : ''}); ` +
      `key configured: ${cipher.enabled}, active key id: ${cipher.activeKeyId ?? 'none'}`,
  );

  // Say where we are pointed (never the password) and require --yes to write.
  let target = 'unknown database';
  try {
    const u = new URL(process.env.DATABASE_URL ?? '');
    target = `${u.hostname}${u.port ? `:${u.port}` : ''}${u.pathname}`;
  } catch {
    /* DATABASE_URL missing or not a URL: the connection below will fail */
  }
  console.log(`Target: ${target}${SCHEMA ? ` (schema ${SCHEMA})` : ''}`);
  if (!DRY_RUN && !args.includes('--yes')) {
    console.error(
      'Refusing to write without --yes. Run with --dry-run first, take a backup, then re-run with --yes.',
    );
    process.exit(1);
  }

  const prisma = new PrismaClient({
    adapter: new PrismaPg(
      new Pool({ connectionString: process.env.DATABASE_URL }),
      SCHEMA ? { schema: SCHEMA } : undefined,
    ),
  });

  const models = Object.keys(ENCRYPTED_COLUMNS).filter(
    (m) => !ONLY_MODEL || m === ONLY_MODEL,
  );
  if (models.length === 0) {
    console.error(`Unknown model "${ONLY_MODEL}".`);
    process.exit(1);
  }

  const totals: Record<string, Counts> = {};
  try {
    for (const model of models) {
      const cols = ENCRYPTED_COLUMNS[model];
      const delegate = (prisma as any)[delegateName(model)];
      const counts: Counts = {
        scanned: 0,
        needsWork: 0,
        written: 0,
        failed: 0,
      };
      totals[model] = counts;
      const select: Record<string, true> = { id: true };
      for (const c of Object.keys(cols)) select[c] = true;

      let cursor: string | undefined;
      for (;;) {
        const rows: any[] = await delegate.findMany({
          select,
          orderBy: { id: 'asc' },
          take: BATCH,
          ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        });
        if (rows.length === 0) break;
        cursor = rows[rows.length - 1].id;

        for (const row of rows) {
          counts.scanned++;
          const data: Record<string, unknown> = {};

          for (const [col, kind] of Object.entries(cols)) {
            const value = row[col];
            if (value === null || value === undefined) continue;
            const context = `${model}.${col}`;
            try {
              if (kind === 'string') {
                if (
                  typeof value === 'string' &&
                  cipher.needsWrite(value, { rotate: ROTATE })
                ) {
                  data[col] = cipher.rotate(value, context);
                }
              } else if (kind === 'json') {
                if (!isEncrypted(value)) {
                  if (cipher.enabled)
                    data[col] = cipher.encryptJson(value, context);
                } else if (cipher.needsWrite(value, { rotate: ROTATE })) {
                  data[col] = cipher.rotate(value, context);
                }
              } else if (
                value &&
                typeof value === 'object' &&
                !Array.isArray(value)
              ) {
                const next: Record<string, unknown> = { ...value };
                let changed = false;
                for (const [k, v] of Object.entries(next)) {
                  if (
                    typeof v === 'string' &&
                    SECRET_PROPERTY.test(k) &&
                    cipher.needsWrite(v, { rotate: ROTATE })
                  ) {
                    next[k] = cipher.rotate(v, `${context}.${k}`);
                    changed = true;
                  }
                }
                if (changed) data[col] = next;
              }
            } catch {
              counts.failed++;
              console.error(
                `  ! ${model} ${row.id}.${col}: could not read/convert the value (skipped)`,
              );
            }
          }

          if (Object.keys(data).length === 0) continue;
          counts.needsWork++;
          if (DRY_RUN) continue;
          try {
            await delegate.update({ where: { id: row.id }, data });
            counts.written++;
          } catch {
            counts.failed++;
            console.error(`  ! ${model} ${row.id}: update failed (skipped)`);
          }
        }
      }
      console.log(
        `${model.padEnd(18)} scanned=${counts.scanned} needsWork=${counts.needsWork} ` +
          `written=${counts.written} failed=${counts.failed}`,
      );
    }
  } finally {
    await prisma.$disconnect();
  }

  const failed = Object.values(totals).reduce((n, c) => n + c.failed, 0);
  if (DRY_RUN) console.log('Dry run: nothing was written.');
  if (failed > 0) process.exitCode = 2;
}

main().catch((e) => {
  console.error('Backfill failed:', (e as Error).message);
  process.exit(1);
});
