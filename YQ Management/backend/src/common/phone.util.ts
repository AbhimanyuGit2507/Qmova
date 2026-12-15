/**
 * Normalizes phone numbers and generates search variants for robust customer/ticket lookups.
 * Handles:
 * - E.164: +919747808461, +1234567890
 * - Raw digits: 919747808461, 9747808461
 * - National leading zero: 09747808461
 * - Formatting characters: spaces, dashes, parentheses
 */
export function getPhoneVariants(phone: string): {
  variants: string[];
  digits: string;
} {
  const variants = new Set<string>();
  const trimmed = (phone || '').trim();
  if (!trimmed) {
    return { variants: [], digits: '' };
  }

  variants.add(trimmed);
  const digits = trimmed.replace(/\D/g, '');
  if (digits) {
    variants.add(digits);
    variants.add(`+${digits}`);
    if (digits.length > 10) {
      const last10 = digits.slice(-10);
      variants.add(last10);
      variants.add(`0${last10}`);
      variants.add(`+91${last10}`);
      variants.add(`91${last10}`);
      variants.add(`+1${last10}`);
      variants.add(`1${last10}`);
    } else if (digits.length === 10) {
      variants.add(`0${digits}`);
      variants.add(`+91${digits}`);
      variants.add(`91${digits}`);
      variants.add(`+1${digits}`);
      variants.add(`1${digits}`);
    }
  }

  return { variants: Array.from(variants), digits };
}

/**
 * Stable comparison key for "is this the same phone number": the last nine
 * digits, so +27 82 000 0001 and 082 000 0001 compare equal. Numbers
 * with fewer than seven digits are too short to compare and yield ''.
 */
export function phoneMatchKey(phone: string | null | undefined): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length < 7) return '';
  return digits.slice(-9);
}

/**
 * Strict "same phone number" check for authorization decisions. Unlike
 * {@link phoneMatchKey} (last nine digits), it only treats two numbers as
 * equal when their digits match exactly, or when one is the national form
 * (leading 0) of the other's international form (1-3 digit country code).
 */
export function isSamePhoneNumber(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const da = (a || '').replace(/\D/g, '');
  const db = (b || '').replace(/\D/g, '');
  if (da.length < 7 || db.length < 7) return false;
  if (da === db) return true;
  const nationalVsIntl = (local: string, intl: string) => {
    if (!local.startsWith('0')) return false;
    const national = local.slice(1);
    const cc = intl.length - national.length;
    return cc >= 1 && cc <= 3 && intl.endsWith(national);
  };
  return nationalVsIntl(da, db) || nationalVsIntl(db, da);
}
