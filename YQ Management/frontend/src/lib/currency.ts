const ZERO_DECIMAL_CURRENCIES = new Set([
  'BIF',
  'CLP',
  'DJF',
  'GNF',
  'JPY',
  'KMF',
  'KRW',
  'MGA',
  'PYG',
  'RWF',
  'UGX',
  'VND',
  'VUV',
  'XAF',
  'XOF',
  'XPF',
]);

const SYMBOL_MAP: Record<string, string> = {
  ZAR: 'R',
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  INR: '₹',
  NGN: '₦',
  KES: 'KSh ',
  GHS: 'GH₵',
  AUD: 'A$',
  CAD: 'C$',
  NZD: 'NZ$',
  SGD: 'S$',
};

export function isZeroDecimalCurrency(currency?: string | null): boolean {
  if (!currency) return false;
  return ZERO_DECIMAL_CURRENCIES.has(currency.trim().toUpperCase());
}

export function getCurrencySymbol(currency?: string | null): string {
  const code = (currency || 'ZAR').trim().toUpperCase();
  return SYMBOL_MAP[code] || `${code} `;
}

export function formatMinorCurrency(
  minorUnits: number,
  currency?: string | null,
): string {
  const code = (currency || 'ZAR').trim().toUpperCase();
  const safeUnits = Number.isFinite(minorUnits) ? minorUnits : 0;
  const zeroDec = isZeroDecimalCurrency(code);
  const major = zeroDec ? Math.round(safeUnits) : safeUnits / 100;
  const sym = getCurrencySymbol(code);
  const digits = zeroDec ? 0 : 2;
  const text = Math.abs(major).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${major < 0 ? '-' : ''}${sym}${text}`;
}

export function getMinStripeCents(currency?: string | null): number {
  const code = (currency || 'USD').trim().toUpperCase();
  if (code === 'ZAR') return 800;
  if (['USD', 'EUR', 'CAD', 'AUD', 'SGD', 'NZD'].includes(code)) return 50;
  if (code === 'GBP') return 30;
  if (code === 'JPY') return 50;
  return 50;
}

export function getMinOnlineThreshold(
  currency?: string | null,
  provider?: string | null,
): number {
  if (provider?.toLowerCase() === 'paystack') return 100;
  return getMinStripeCents(currency);
}

/**
 * The total shown on a ticket. A pending payment can predate items added to the
 * visit, so a higher invoice total wins until the money has been taken.
 */
export function ticketTotalCents(
  payment: { status?: string; amount?: number | null } | null | undefined,
  invoice: { total?: number | null } | null | undefined,
  basePrice?: number | null,
): number {
  const stale =
    !!payment?.status &&
    payment.status.startsWith('PENDING') &&
    (invoice?.total ?? 0) > (payment.amount ?? 0);
  if (stale) return invoice!.total!;
  return payment?.amount ?? invoice?.total ?? basePrice ?? 0;
}
