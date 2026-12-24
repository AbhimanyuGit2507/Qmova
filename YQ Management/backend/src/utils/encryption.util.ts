import * as crypto from 'crypto';
import { secretRing } from '../crypto/secret-ring';

const ALGORITHM = 'aes-256-gcm';
const DEV_ONLY_SECRET = 'default-secret-key-must-be-32-chars!';

const toKey = (secret: string): Buffer =>
  crypto.createHash('sha256').update(secret).digest();

// First key encrypts; the others only read values written before a rotation.
const getKeys = (): Buffer[] => {
  const ring = secretRing(process.env.ENCRYPTION_KEY);
  return (ring.length ? ring : [DEV_ONLY_SECRET]).map(toKey);
};

export const encrypt = (text: string): string => {
  if (!text) return text;

  // Return early if already encrypted (prevent double encryption)
  if (text.startsWith('ENC:')) return text;

  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, getKeys()[0], iv);

  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');

  // Format: ENC:iv:authTag:encryptedData
  return `ENC:${iv.toString('hex')}:${authTag}:${encrypted}`;
};

const open = (parts: string[], key: Buffer): string => {
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    key,
    Buffer.from(parts[1], 'hex'),
  );
  decipher.setAuthTag(Buffer.from(parts[2], 'hex'));
  return decipher.update(parts[3], 'hex', 'utf8') + decipher.final('utf8');
};

/** The plain text, or null when no configured secret can read the value. */
export const tryDecrypt = (text: string): string | null => {
  const parts = text.split(':');
  if (parts.length !== 4) return null;
  for (const key of getKeys()) {
    try {
      return open(parts, key);
    } catch {
      // Not this key: try the next one.
    }
  }
  return null;
};

export const decrypt = (text: string): string => {
  if (!text || !text.startsWith('ENC:')) return text;
  const plain = tryDecrypt(text);
  if (plain === null) {
    console.error('Failed to decrypt data: no configured secret can read it');
    return text; // Return original on failure (or maybe throw depending on strictness)
  }
  return plain;
};

export const encryptJson = (obj: any): any => {
  if (!obj) return obj;
  return encrypt(JSON.stringify(obj));
};

export const decryptJson = (text: string): any => {
  if (!text || typeof text !== 'string' || !text.startsWith('ENC:'))
    return text;
  const decrypted = decrypt(text);
  try {
    return JSON.parse(decrypted);
  } catch (e) {
    return decrypted;
  }
};
