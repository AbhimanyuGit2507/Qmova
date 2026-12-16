import { createHmac, timingSafeEqual } from 'crypto';

/**
 * The credential a lobby kiosk sends so its joins are counted as kiosk joins.
 * Derived from the server secret, one per business; it grants nothing else.
 */
export function kioskKey(tenantId: string): string {
  return createHmac(
    'sha256',
    process.env.JWT_SECRET || 'yq-queue-super-secret-key',
  )
    .update(`kiosk:${tenantId}`)
    .digest('base64url');
}

export function isKioskKey(tenantId: string, key?: string | null): boolean {
  const expected = Buffer.from(kioskKey(tenantId));
  const given = Buffer.from(key ?? '');
  return given.length === expected.length && timingSafeEqual(given, expected);
}
