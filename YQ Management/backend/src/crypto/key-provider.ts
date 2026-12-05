/**
 * Key sources for field encryption.
 *
 * A provider hands the cipher a ring of 32-byte keys. The first key of the
 * ring is the ACTIVE key (used to encrypt); every key in the ring can decrypt,
 * which is what makes rotation possible: add a new key at the front, keep the
 * old one behind it, run the backfill with --rotate, then drop the old key.
 *
 * The cipher is synchronous (it is used inside plain service code), so a
 * provider loads its keys once, in `init()`, and then answers synchronously.
 * A KMS-backed provider fits that shape: `init()` asks the KMS to decrypt the
 * wrapped data key(s) and caches the plaintext keys in memory.
 */

export const KEY_BYTES = 32;

/** Key ids travel inside every envelope, so keep them short and ':'-free. */
export const KEY_ID_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;

export interface FieldKey {
  id: string;
  key: Buffer;
}

export interface KeyProvider {
  /** Short name for logs, e.g. "env" or "aws-kms". */
  readonly name: string;
  /** Load keys (may be async, e.g. a KMS call). Called once before use. */
  init(): Promise<void>;
  /** Whether at least one key is available. */
  hasKeys(): boolean;
  /** The key new values are encrypted with, or undefined when none is set. */
  getActiveKey(): FieldKey | undefined;
  /** Any key of the ring by id (for decrypting older values). */
  getKey(id: string): Buffer | undefined;
  /** Ids of all ring keys, active first. */
  listKeyIds(): string[];
}

export class KeyConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KeyConfigError';
  }
}

/** Accepts base64, base64url or 64 hex characters; must decode to 32 bytes. */
export function decodeKeyMaterial(raw: string, label: string): Buffer {
  const value = raw.trim();
  let buf: Buffer;
  if (/^[0-9a-fA-F]{64}$/.test(value)) {
    buf = Buffer.from(value, 'hex');
  } else if (/^[A-Za-z0-9+/_-]+={0,2}$/.test(value)) {
    buf = Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
  } else {
    throw new KeyConfigError(`${label} is not valid base64 or hex`);
  }
  if (buf.length !== KEY_BYTES) {
    throw new KeyConfigError(
      `${label} must decode to ${KEY_BYTES} bytes (got ${buf.length})`,
    );
  }
  return buf;
}

/**
 * Parses FIELD_ENCRYPTION_KEYS ("id1:base64key,id2:base64key", first = active)
 * or, failing that, FIELD_ENCRYPTION_KEY (one key, id "k1").
 * Throws KeyConfigError on malformed input; returns [] when nothing is set.
 * Never includes key material in error messages.
 */
export function parseKeyRing(env: NodeJS.ProcessEnv): FieldKey[] {
  const ringRaw = env.FIELD_ENCRYPTION_KEYS?.trim();
  if (ringRaw) {
    const ring: FieldKey[] = [];
    for (const part of ringRaw.split(',')) {
      const entry = part.trim();
      if (!entry) continue;
      const sep = entry.indexOf(':');
      if (sep < 1) {
        throw new KeyConfigError(
          'FIELD_ENCRYPTION_KEYS entries must look like "id:base64key"',
        );
      }
      const id = entry.slice(0, sep);
      if (!KEY_ID_PATTERN.test(id)) {
        throw new KeyConfigError(
          `FIELD_ENCRYPTION_KEYS key id "${id}" must match ${KEY_ID_PATTERN}`,
        );
      }
      if (ring.some((k) => k.id === id)) {
        throw new KeyConfigError(
          `FIELD_ENCRYPTION_KEYS has duplicate key id "${id}"`,
        );
      }
      ring.push({
        id,
        key: decodeKeyMaterial(
          entry.slice(sep + 1),
          `FIELD_ENCRYPTION_KEYS key "${id}"`,
        ),
      });
    }
    return ring;
  }

  const single = env.FIELD_ENCRYPTION_KEY?.trim();
  if (single) {
    return [
      { id: 'k1', key: decodeKeyMaterial(single, 'FIELD_ENCRYPTION_KEY') },
    ];
  }
  return [];
}

/** Keys held in memory, built from a fixed list (used by tests and the env provider). */
export class StaticKeyProvider implements KeyProvider {
  readonly name: string = 'static';
  protected ring: FieldKey[];

  constructor(ring: FieldKey[] = []) {
    this.ring = ring;
  }

  init(): Promise<void> {
    return Promise.resolve();
  }
  hasKeys(): boolean {
    return this.ring.length > 0;
  }
  getActiveKey(): FieldKey | undefined {
    return this.ring[0];
  }
  getKey(id: string): Buffer | undefined {
    return this.ring.find((k) => k.id === id)?.key;
  }
  listKeyIds(): string[] {
    return this.ring.map((k) => k.id);
  }
}

/** Reads the key ring from FIELD_ENCRYPTION_KEYS / FIELD_ENCRYPTION_KEY. */
export class EnvKeyProvider extends StaticKeyProvider {
  readonly name: string = 'env';

  constructor(env: NodeJS.ProcessEnv = process.env) {
    super(parseKeyRing(env));
  }
}

/**
 * Placeholder for a KMS-backed provider (AWS KMS "data key" pattern).
 *
 * NOT IMPLEMENTED: `@aws-sdk/client-kms` is not installed in this repo. To add
 * it later, install the SDK and implement `init()` so that it:
 *   1. reads one or more wrapped data keys (e.g. FIELD_ENCRYPTION_WRAPPED_KEYS,
 *      "id:base64ciphertext,...", produced once with `GenerateDataKeyWithoutPlaintext`),
 *   2. calls `KMSClient.send(new DecryptCommand({ CiphertextBlob }))` for each,
 *   3. stores the plaintext 32-byte keys in `this.ring` (first = active), and
 *   4. never logs or persists the plaintext keys.
 * Then pass an instance to `configureFieldCrypto(provider)` before the app
 * starts serving. The cipher itself needs no change.
 */
export class KmsKeyProvider extends StaticKeyProvider {
  readonly name: string = 'aws-kms';

  init(): Promise<void> {
    return Promise.reject(
      new KeyConfigError(
        'KmsKeyProvider is a stub: install @aws-sdk/client-kms and implement init() (see the doc comment)',
      ),
    );
  }
}
