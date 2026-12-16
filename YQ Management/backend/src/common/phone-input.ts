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
