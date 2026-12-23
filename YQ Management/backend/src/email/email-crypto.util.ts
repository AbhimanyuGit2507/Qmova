import * as crypto from 'crypto';
import { secretRing } from '../crypto/secret-ring';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96 bits for GCM
const AUTH_TAG_LENGTH = 16; // 128 bits

const toKey = (secret: string): Buffer =>
  crypto.createHash('sha256').update(secret).digest();

// First key encrypts; the others only read values written before a rotation.
function getEncryptionKeys(): Buffer[] {
  const ring = secretRing(process.env.EMAIL_ENCRYPTION_KEY);
  if (ring.length === 0) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'EMAIL_ENCRYPTION_KEY or JWT_SECRET must be set in production',
      );
    }
    return [toKey('qmova-tenant-email-encryption-dev-only-key-32chars!')];
  }
  return ring.map(toKey);
}

/**
 * Encrypt sensitive SMTP configuration into AES-256-GCM format
 * Output: hex string format iv:authTag:ciphertext
 */
export function encryptSmtpConfig(config: Record<string, any>): string {
  const [key] = getEncryptionKeys();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  const plaintext = JSON.stringify(config);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypt AES-256-GCM encrypted SMTP configuration
 */
export function decryptSmtpConfig(payload: string): Record<string, any> | null {
  const parts = payload.split(':');
  if (parts.length !== 3) return null;
  const [iv, authTag, encrypted] = parts.map((p) => Buffer.from(p, 'hex'));

  let keys: Buffer[];
  try {
    keys = getEncryptionKeys();
  } catch {
    return null;
  }
  for (const key of keys) {
    try {
      const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
      decipher.setAuthTag(authTag);
      const decrypted = Buffer.concat([
        decipher.update(encrypted),
        decipher.final(),
      ]);
      return JSON.parse(decrypted.toString('utf8'));
    } catch {
      // Not this key: try the next one.
    }
  }
  return null;
}
