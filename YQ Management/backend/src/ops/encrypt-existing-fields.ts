/**
 * Encrypts existing plaintext values of the columns listed in
 * src/crypto/field-crypto.ts (ENCRYPTED_COLUMNS), and optionally re-encrypts
 * values written with an older key (--rotate).
 *
 * Idempotent: values that are already encrypted (and, with --rotate, already
 * under the active key) are skipped, so it is safe to re-run or to resume.
 *
 * In production run the compiled copy inside a backend container, which already
 * has the settings:  docker exec yq-backend-1 node dist/ops/encrypt-existing-fields.js --dry-run
 *
 * Usage (from backend/, needs DATABASE_URL and FIELD_ENCRYPTION_KEY[S]):
 *   npx tsx src/ops/encrypt-existing-fields.ts --dry-run   # counts only, writes nothing
 *   npx tsx src/ops/encrypt-existing-fields.ts --yes       # encrypt plaintext (--yes is required to write)
 *   npx tsx src/ops/encrypt-existing-fields.ts --yes --rotate   # also move old-key values to the active key
 *   npx tsx src/ops/encrypt-existing-fields.ts --yes --decrypt  # undo: write plaintext back (then remove the key)
 *   npx tsx src/ops/encrypt-existing-fields.ts --model=ClinicalNote   # one model only
 *   npx tsx src/ops/encrypt-existing-fields.ts --schema=other         # non-default Postgres schema
 *
 * Output is counts only: no value is ever printed. Take a database backup
 * first. A row edited while the script runs keeps the edit: it is skipped and
 * counted as failed, so run the script again until nothing is left.
 */
import 'dotenv/config';
import {
  ENCRYPTED_COLUMNS,
  SECRET_PROPERTY,
  getFieldCipher,
  isEncrypted,
} from '../crypto';
import { assertMayWrite, connect, describeTarget } from './ops-db';

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const ROTATE = args.includes('--rotate');
const DECRYPT = args.includes('--decrypt');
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
    `Field encryption backfill (${DRY_RUN ? 'DRY RUN' : 'WRITE'}${ROTATE ? ', rotate' : ''}${DECRYPT ? ', back to plaintext' : ''}); ` +
      `key configured: ${cipher.enabled}, active key id: ${cipher.activeKeyId ?? 'none'}`,
  );

  console.log(
    `Target: ${describeTarget()}${SCHEMA ? ` (schema ${SCHEMA})` : ''}`,
  );
  assertMayWrite(args);

  const needsWork = (value: unknown) =>
    DECRYPT ? isEncrypted(value) : cipher.needsWrite(value, { rotate: ROTATE });
  const convert = (value: string, context: string) =>
    DECRYPT ? cipher.decrypt(value, context) : cipher.rotate(value, context);

  const prisma = connect(SCHEMA);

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
                if (typeof value === 'string' && needsWork(value)) {
                  data[col] = convert(value, context);
                }
              } else if (kind === 'json') {
                if (!isEncrypted(value)) {
                  if (cipher.enabled && !DECRYPT)
                    data[col] = cipher.encryptJson(value, context);
                } else if (DECRYPT) {
                  data[col] = cipher.decryptJson(value, context);
                } else if (needsWork(value)) {
                  data[col] = convert(value, context);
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
                    needsWork(v)
                  ) {
                    next[k] = convert(v, `${context}.${k}`);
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
            // Only while the row still holds what was read, or an edit made in
            // between would be replaced by the older value.
            const unchanged = Object.fromEntries(
              Object.keys(data).map((col) => [col, { equals: row[col] }]),
            );
            const { count } = await delegate.updateMany({
              where: { id: row.id, ...unchanged },
              data,
            });
            if (count === 0) throw new Error('changed since it was read');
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
