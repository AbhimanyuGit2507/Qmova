import { normalizePhoneZA } from '../utils/phone.util';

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
 * {@link phoneMatchKey} (last nine digits), both numbers are normalized to
 * E.164 digits with the platform default country (ZA, via normalizePhoneZA:
 * national 0XXXXXXXXX -> 27XXXXXXXXX) and must then match exactly. Numbers
 * shorter than 10 digits never match (fail closed).
 */
export function isSamePhoneNumber(
  a: string | null | undefined,
  b: string | null | undefined,
): boolean {
  const da = (a || '').replace(/\D/g, '');
  const db = (b || '').replace(/\D/g, '');
  if (da.length < 10 || db.length < 10) return false;
  return normalizePhoneZA(da) === normalizePhoneZA(db);
}

const bare = (phone: string) => phone.replace(/\D/g, '').replace(/^00/, '');

/**
 * Whether a number that someone proved to hold may open a booking saved under
 * another way of writing it. Two numbers with country codes must be equal:
 * +91 98765 43210 is not +1 987 654 3210. One saved without a country code
 * matches on its own digits.
 */
export function provesPhone(
  proved: string | null | undefined,
  saved: string | null | undefined,
): boolean {
  if (!proved || !saved) return false;
  if (isSamePhoneNumber(proved, saved)) return true;
  const digits = bare(saved);
  const national =
    !saved.trim().startsWith('+') &&
    (digits.length <= 10 || digits.startsWith('0'));
  const own = digits.replace(/^0/, '');
  return national && own.length >= 7 && bare(proved).endsWith(own);
}

/**
 * One key for every way to write the same contact, for counting attempts:
 * spaces, a plus or a leading zero do not start a new count.
 */
export function contactKey(contact: string): string {
  const clean = contact.trim().toLowerCase();
  if (clean.includes('@')) return clean;
  return phoneMatchKey(clean) || clean.replace(/\D/g, '') || clean;
}
