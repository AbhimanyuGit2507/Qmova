import { Logger } from '@nestjs/common';
import { FieldCipher } from './field-cipher';
import { EnvKeyProvider, KeyProvider } from './key-provider';

/**
 * Process-wide field cipher plus the registry of encrypted columns.
 *
 * Why a module-level singleton and not an injected service: the secrets are
 * read in many services (and in scripts) that are built by hand in unit
 * tests; adding a constructor dependency to each of them would be a wide,
 * risky change. Decrypt-at-use / encrypt-at-write sites call the helpers below.
 */

let cipher: FieldCipher | undefined;
let provider: KeyProvider | undefined;

/** Replaces the key source (e.g. a KMS-backed provider). Call before serving. */
export function configureFieldCrypto(next: KeyProvider): FieldCipher {
  provider = next;
  cipher = new FieldCipher(next, process.env.FIELD_ENCRYPTION_WRITES === 'off');
  return cipher;
}

/** The shared cipher; built lazily from the environment on first use. */
export function getFieldCipher(): FieldCipher {
  if (!cipher) {
    // May throw KeyConfigError for a malformed key: failing closed is intended.
    configureFieldCrypto(new EnvKeyProvider(process.env));
  }
  return cipher!;
}

/** Test helper: forget the cached cipher so the next call re-reads the env. */
export function resetFieldCrypto(): void {
  cipher = undefined;
  provider = undefined;
}

/** Loads keys (needed by async providers such as KMS) and logs the state once. */
export async function initFieldCrypto(): Promise<FieldCipher> {
  const c = getFieldCipher();
  await provider!.init();
  const log = new Logger('FieldCrypto');
  if (c.enabled) {
    log.log(
      `Field encryption enabled (provider=${provider!.name}, active key=${c.activeKeyId}, ring size=${provider!.listKeyIds().length}).`,
    );
  } else {
    log.log(
      'Field encryption is OFF (no FIELD_ENCRYPTION_KEY(S)); sensitive fields are stored as plaintext.',
    );
  }
  return c;
}

// ── Column registry ──────────────────────────────────────────────────────

/**
 * string  : a text column, encrypted as a whole.
 * json    : a Json column, stored as one envelope string (JSON string value).
 * secrets : a Json object; only string properties that look like credentials
 *           (apiKey, geminiKey, token, secret...) are encrypted, so the rest
 *           of the object stays readable.
 */
export type ColumnKind = 'string' | 'json' | 'secrets';

/**
 * Every encrypted column. None of these is filtered, sorted or searched on
 * (checked with grep when this was added); keep it that way, or leave the
 * column out. Prisma model name -> column -> kind.
 */
export const ENCRYPTED_COLUMNS: Record<string, Record<string, ColumnKind>> = {
  Tenant: { metaCloudToken: 'string', aiConfig: 'secrets' },
  PaymentProvider: { privateKey: 'string' },
  GoogleIntegration: { accessToken: 'string', refreshToken: 'string' },
  ClinicalNote: {
    symptoms: 'string',
    diagnosis: 'string',
    plan: 'string',
    vitals: 'json',
  },
  VisitRecord: { data: 'json', rows: 'json' },
  PatientMedicalProfile: { details: 'json' },
  ClinicalRecordVersion: { snapshot: 'json' },
  Prescription: { notes: 'string', medications: 'json' },
  SsoConnection: { clientSecret: 'string' },
  // A sent prescription is as private as the saved one.
  OutboundMessage: { body: 'string' },
  // What a guest may not eat says something about their health.
  SeatingGuest: { diet: 'string' },
};

/** Properties of a "secrets" object that are credentials. */
export const SECRET_PROPERTY = /(key|token|secret|password)$/i;

const ctx = (model: string, column: string) => `${model}.${column}`;

type Row = Record<string, unknown>;

function mapSecrets(
  obj: unknown,
  context: string,
  fn: (v: string, c: string) => string,
): unknown {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj;
  const out: Row = { ...(obj as Row) };
  for (const [k, v] of Object.entries(out)) {
    if (typeof v === 'string' && v !== '' && SECRET_PROPERTY.test(k)) {
      out[k] = fn(v, `${context}.${k}`);
    }
  }
  return out;
}

/** Returns a copy of a write payload with the model's secret columns encrypted. */
export function encryptFields<T extends object>(model: string, data: T): T {
  const cols = ENCRYPTED_COLUMNS[model];
  if (!cols || !data) return data;
  const c = getFieldCipher();
  const out: Row = { ...(data as Row) };
  for (const [col, kind] of Object.entries(cols)) {
    const v = out[col];
    if (v === undefined || v === null) continue;
    const context = ctx(model, col);
    if (kind === 'string') {
      if (typeof v === 'string') out[col] = c.encrypt(v, context);
    } else if (kind === 'json') {
      out[col] = c.encryptJson(v, context);
    } else if (c.enabled) {
      out[col] = mapSecrets(v, context, (s, cx) => c.encrypt(s, cx));
    }
  }
  return out as T;
}

/** Returns a copy of a record with the model's secret columns decrypted. */
export function decryptFields<T extends object | null | undefined>(
  model: string,
  record: T,
): T {
  const cols = ENCRYPTED_COLUMNS[model];
  if (!cols || !record) return record;
  const c = getFieldCipher();
  const out: Row = { ...(record as Row) };
  for (const [col, kind] of Object.entries(cols)) {
    const v = out[col];
    if (v === undefined || v === null) continue;
    const context = ctx(model, col);
    if (kind === 'string') {
      if (typeof v === 'string') out[col] = c.decrypt(v, context);
    } else if (kind === 'json') {
      out[col] = c.decryptJson(v, context);
    } else {
      out[col] = mapSecrets(v, context, (s, cx) => c.decrypt(s, cx));
    }
  }
  return out as T;
}

export const decryptMany = <T extends object>(model: string, rows: T[]): T[] =>
  rows.map((r) => decryptFields(model, r));

/**
 * Like decryptFields, but for list views: a row that cannot be decrypted
 * (tampered, wrong key) is logged and returned with its encrypted columns set
 * to null instead of failing the whole list.
 */
export function decryptFieldsLenient<T extends object>(
  model: string,
  record: T,
): T {
  try {
    return decryptFields(model, record);
  } catch (e) {
    new Logger('FieldCrypto').error(
      `Could not decrypt a ${model} record in a list: ${(e as Error).message}`,
    );
    const out: Row = { ...(record as Row) };
    for (const col of Object.keys(ENCRYPTED_COLUMNS[model] ?? {})) {
      if (col in out) out[col] = null;
    }
    return out as T;
  }
}

// ── Single-value helpers for secrets read or written at one site ─────────

/** Encrypts one value for a registered column, e.g. ('Tenant', 'metaCloudToken'). */
export function encryptColumn(
  model: string,
  column: string,
  value: string | null | undefined,
): string | null | undefined {
  return getFieldCipher().encrypt(value, ctx(model, column));
}

/** Decrypts one value read from a registered column (plaintext passes through). */
export function decryptColumn(
  model: string,
  column: string,
  value: string | null | undefined,
): string | null | undefined {
  return getFieldCipher().decrypt(value, ctx(model, column));
}
