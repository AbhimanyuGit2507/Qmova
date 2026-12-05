import { createHash, randomBytes, timingSafeEqual } from 'crypto';

/** New unguessable channel secret, echoed by Google in X-Goog-Channel-Token. */
export function generateChannelToken(): string {
  return randomBytes(32).toString('base64url');
}

/** Only the hash is stored, so a database read does not reveal the secret. */
export function hashChannelToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Constant-time check of the header value against the stored hash. */
export function verifyChannelToken(
  headerValue: string | undefined | null,
  storedHash: string | undefined | null,
): boolean {
  if (!headerValue || !storedHash) return false;
  const a = Buffer.from(hashChannelToken(headerValue), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
