import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import { Logger } from '@nestjs/common';
import { KeyProvider } from './key-provider';

/**
 * AES-256-GCM field cipher.
 *
 * Envelope:  enc:v1:<keyId>:<iv>:<tag>:<ciphertext>   (iv/tag/ciphertext base64url)
 *
 * - The 12-byte IV is random per value.
 * - The "context" (for example "Tenant.metaCloudToken") is bound in as GCM
 *   associated data, so a ciphertext copied into another column fails to
 *   decrypt instead of being accepted.
 * - Decrypting works with any key in the ring; encrypting uses the active one.
 * - Anything that does not start with `enc:v1:` is treated as legacy plaintext
 *   on read and returned unchanged, so nothing breaks before the backfill.
 * - With no key configured, `encrypt` stores plaintext and logs one warning.
 *   Set REQUIRE_FIELD_ENCRYPTION=true in production to refuse to boot instead.
 */

export const ENVELOPE_PREFIX = 'enc:v1:';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const ALGORITHM = 'aes-256-gcm';

export class FieldCryptoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FieldCryptoError';
  }
}

const b64u = (b: Buffer) => b.toString('base64url');

const aad = (context: string) =>
  Buffer.from(`${ENVELOPE_PREFIX}${context}`, 'utf8');

export function isEncrypted(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(ENVELOPE_PREFIX);
}

export class FieldCipher {
  private readonly logger = new Logger('FieldCrypto');
  private warnedNoKey = false;

  /**
   * @param readOnly has a key but still stores plaintext. The step between no
   *   key and encrypting: with two replicas, both must be able to read an
   *   encrypted value before either of them writes one.
   */
  constructor(
    private readonly provider: KeyProvider,
    private readonly readOnly = false,
  ) {}

  /** True when new values will actually be encrypted. */
  get enabled(): boolean {
    return this.provider.hasKeys();
  }

  get activeKeyId(): string | undefined {
    return this.provider.getActiveKey()?.id;
  }

  /**
   * Encrypts a string for `context`. Empty/nullish values and values that are
   * already encrypted are returned as they are (so writes are idempotent).
   */
  encrypt(value: string, context: string): string;
  encrypt(value: null | undefined, context: string): null | undefined;
  encrypt(
    value: string | null | undefined,
    context: string,
  ): string | null | undefined;
  encrypt(
    value: string | null | undefined,
    context: string,
  ): string | null | undefined {
    if (value === null || value === undefined || value === '') return value;
    if (isEncrypted(value) || this.readOnly) return value;

    const active = this.provider.getActiveKey();
    if (!active) {
      if (!this.warnedNoKey) {
        this.warnedNoKey = true;
        this.logger.warn(
          'No FIELD_ENCRYPTION_KEY(S) configured: sensitive fields are being stored as PLAINTEXT. ' +
            'Set a key (and REQUIRE_FIELD_ENCRYPTION=true in production) to encrypt them.',
        );
      }
      return value;
    }

    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, active.key, iv);
    cipher.setAAD(aad(context));
    const ct = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${ENVELOPE_PREFIX}${active.id}:${b64u(iv)}:${b64u(tag)}:${b64u(ct)}`;
  }

  /**
   * Decrypts a value written by `encrypt` for the same `context`.
   * Legacy plaintext (no `enc:v1:` prefix) is returned unchanged.
   * Throws FieldCryptoError for a malformed envelope, an unknown key id, a
   * missing key, tampering, or a context mismatch.
   */
  decrypt(value: string, context: string): string;
  decrypt(value: null | undefined, context: string): null | undefined;
  decrypt(
    value: string | null | undefined,
    context: string,
  ): string | null | undefined;
  decrypt(
    value: string | null | undefined,
    context: string,
  ): string | null | undefined {
    if (value === null || value === undefined) return value;
    if (!isEncrypted(value)) return value;

    const parts = value.split(':');
    if (parts.length !== 6) {
      throw new FieldCryptoError('Malformed encrypted value');
    }
    const [, , keyId, ivB64, tagB64, ctB64] = parts;
    if (!this.provider.hasKeys()) {
      throw new FieldCryptoError(
        'Encrypted value found but no FIELD_ENCRYPTION_KEY(S) is configured',
      );
    }
    const key = this.provider.getKey(keyId);
    if (!key) {
      throw new FieldCryptoError(`Unknown encryption key id "${keyId}"`);
    }

    try {
      const iv = Buffer.from(ivB64, 'base64url');
      const tag = Buffer.from(tagB64, 'base64url');
      if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) {
        throw new Error('bad envelope sizes');
      }
      const decipher = createDecipheriv(ALGORITHM, key, iv);
      decipher.setAAD(aad(context));
      decipher.setAuthTag(tag);
      const pt = Buffer.concat([
        decipher.update(Buffer.from(ctB64, 'base64url')),
        decipher.final(),
      ]);
      return pt.toString('utf8');
    } catch {
      // Deliberately generic: do not hint at which check failed.
      throw new FieldCryptoError(
        `Could not decrypt value for ${context} (tampered, wrong column, or wrong key)`,
      );
    }
  }

  /** Key id an envelope was written with, or undefined for plaintext/malformed. */
  keyIdOf(value: unknown): string | undefined {
    if (!isEncrypted(value)) return undefined;
    const parts = value.split(':');
    return parts.length === 6 ? parts[2] : undefined;
  }

  /**
   * True when a stored value should be (re)written: it is plaintext while a
   * key is configured, or it was encrypted with a key that is no longer active.
   */
  needsWrite(value: unknown, opts: { rotate?: boolean } = {}): boolean {
    if (!this.enabled || typeof value !== 'string' || value === '')
      return false;
    if (!isEncrypted(value)) return true;
    return !!opts.rotate && this.keyIdOf(value) !== this.activeKeyId;
  }

  /** Re-encrypts under the active key. Plaintext is simply encrypted. */
  rotate(value: string, context: string): string {
    return this.encrypt(this.decrypt(value, context), context);
  }

  // ── JSON helpers (for Json columns) ────────────────────────────────────

  /** Encrypts any JSON value into one envelope string (stored as a JSON string). */
  encryptJson(value: unknown, context: string): unknown {
    if (value === null || value === undefined) return value;
    if (isEncrypted(value) || this.readOnly) return value;
    if (!this.enabled) return value;
    return this.encrypt(JSON.stringify(value), context);
  }

  /** Reverses encryptJson; legacy plain JSON values pass through unchanged. */
  decryptJson<T = unknown>(value: unknown, context: string): T {
    if (!isEncrypted(value)) return value as T;
    return JSON.parse(this.decrypt(value, context)) as T;
  }
}
