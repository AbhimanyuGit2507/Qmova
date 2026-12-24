import {
  type Country,
  getCountryCallingCode,
  isSupportedCountry,
  isValidPhoneNumber,
  parsePhoneNumber,
} from 'react-phone-number-input';

/**
 * Phone fields start with "+27". A phone that fills in "083 123 4567" by itself
 * replaces that, and a pasted "+27 83…" lands behind it. Both are clear enough
 * to put right; a number still being typed is left alone.
 */
export function tidyPhone(value: string | undefined | null, country?: string | null): string {
  const typed = (value || '').replace(/[^\d+]/g, '');
  const digits = typed.replace(/\D/g, '');
  const code = country && isSupportedCountry(country as Country) ? getCountryCallingCode(country as Country) : '';
  const tries = [typed];
  if (digits.startsWith('00')) tries.push(`+${digits.slice(2)}`);
  if (code && digits.startsWith('0')) tries.push(`+${code}${digits.slice(1)}`);
  if (code && digits.startsWith(code)) tries.push(`+${digits.slice(code.length).replace(/^0+/, '')}`);
  const good = tries.find((t) => t.startsWith('+') && isValidPhoneNumber(t));
  return (good && parsePhoneNumber(good)?.number) || typed;
}
