import { BadRequestException } from '@nestjs/common';

const DIAL_CODES: Record<string, string> = {
  ZAR: '27',
  INR: '91',
  GBP: '44',
  USD: '1',
  NGN: '234',
  KES: '254',
};

/**
 * A phone number typed by the public, in E.164. National numbers take the dial
 * code of the business currency; without a known currency they stay as typed.
 */
export function cleanPhone(raw: string, currency?: string | null): string {
  const trimmed = raw.trim();
  let digits = trimmed.replace(/\D/g, '');
  let international = trimmed.startsWith('+');
  if (!international && digits.startsWith('00')) {
    digits = digits.slice(2);
    international = true;
  }
  const dial = DIAL_CODES[(currency ?? '').toUpperCase()];
  if (!international && dial) {
    if (digits.startsWith('0')) digits = dial + digits.slice(1);
    // Already carries the code (long enough to be code plus subscriber).
    else if (!(digits.startsWith(dial) && digits.length >= dial.length + 9))
      digits = dial + digits;
    international = true;
  }

  const badZA =
    international && digits.startsWith('27') && digits.length !== 2 + 9;
  if (digits.length < 8 || digits.length > 15 || badZA) {
    throw new BadRequestException('Please enter a valid phone number.');
  }
  return international ? `+${digits}` : digits;
}
