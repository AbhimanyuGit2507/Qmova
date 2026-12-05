import * as crypto from 'crypto';

/**
 * Ozow notification (notify URL) HashCheck verification.
 *
 * Ozow signs notifications by concatenating these fields in this exact order,
 * appending the merchant private key, lower-casing the whole string and
 * taking a SHA-512 hex digest:
 *
 *   SiteCode, TransactionId, TransactionReference, Amount, Status,
 *   Optional1..Optional5, CurrencyCode, IsTest, StatusMessage, PrivateKey
 *
 * Missing fields are treated as empty strings.
 */
const OZOW_NOTIFICATION_FIELDS = [
  'SiteCode',
  'TransactionId',
  'TransactionReference',
  'Amount',
  'Status',
  'Optional1',
  'Optional2',
  'Optional3',
  'Optional4',
  'Optional5',
  'CurrencyCode',
  'IsTest',
  'StatusMessage',
] as const;

function pick(body: Record<string, any>, field: string): string {
  // Accept PascalCase (Ozow default) and camelCase (form parsers/proxies).
  const camel = field.charAt(0).toLowerCase() + field.slice(1);
  const value = body[field] ?? body[camel];
  return value === undefined || value === null ? '' : String(value);
}

export function computeOzowNotificationHash(
  body: Record<string, any>,
  privateKey: string,
): string {
  const concatenated =
    OZOW_NOTIFICATION_FIELDS.map((f) => pick(body, f)).join('') + privateKey;
  return crypto
    .createHash('sha512')
    .update(concatenated.toLowerCase())
    .digest('hex');
}

/** Returns true only when the body carries a HashCheck that matches. */
export function verifyOzowNotificationHash(
  body: Record<string, any> | null | undefined,
  privateKey: string,
): boolean {
  if (!body || !privateKey) return false;
  const received = pick(body, 'HashCheck').toLowerCase();
  if (!received) return false;
  const expected = computeOzowNotificationHash(body, privateKey);
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
