import { BadRequestException } from '@nestjs/common';

const ZONE_DIAL_CODES: Record<string, string> = {
  'Africa/Johannesburg': '27',
  'Africa/Lagos': '234',
  'Africa/Nairobi': '254',
  'Asia/Kolkata': '91',
  'Asia/Calcutta': '91',
  'Europe/London': '44',
  'America/New_York': '1',
  'America/Detroit': '1',
  'America/Chicago': '1',
  'America/Denver': '1',
  'America/Phoenix': '1',
  'America/Los_Angeles': '1',
  'America/Anchorage': '1',
  'Pacific/Honolulu': '1',
};

/** What a national number (without trunk 0 or dial code) looks like. */
const NATIONAL_SHAPE: Record<string, RegExp> = {
  '1': /^[2-9]\d{2}[2-9]\d{6}$/,
  '27': /^[1-8]\d{8}$/,
  '44': /^[1-9]\d{8,9}$/,
  '91': /^[1-9]\d{9}$/,
  '234': /^[1-9]\d{7,9}$/,
  '254': /^[1-9]\d{8}$/,
};

/**
 * A phone number typed by the public, in E.164. National numbers take the dial
 * code of the branch's timezone; in a zone not listed they stay as typed.
 * (Service currency is no guide: it defaults to ZAR everywhere.)
 */
export function cleanPhone(raw: string, timezone?: string | null): string {
  const trimmed = raw.trim();
  let digits = trimmed.replace(/\D/g, '');
  let international = trimmed.startsWith('+');
  if (!international && digits.startsWith('00')) {
    digits = digits.slice(2);
    international = true;
  }
  const dial = ZONE_DIAL_CODES[timezone ?? ''];
  if (!international && dial) {
    const national = NATIONAL_SHAPE[dial];
    // A leading 0 is the national trunk prefix (the US has none).
    if (dial !== '1' && digits.startsWith('0')) {
      digits = dial + digits.slice(1);
      international = true;
    } else if (national.test(digits)) {
      digits = dial + digits;
      international = true;
    } else if (
      digits.startsWith(dial) &&
      national.test(digits.slice(dial.length))
    ) {
      international = true;
    }
    // Anything else is probably foreign: leave it as typed.
  }

  const badZA =
    international && digits.startsWith('27') && digits.length !== 2 + 9;
  if (digits.length < 8 || digits.length > 15 || badZA) {
    throw new BadRequestException('Please enter a valid phone number.');
  }
  return international ? `+${digits}` : digits;
}
