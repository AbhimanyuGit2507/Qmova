/**
 * Estimators for the public site. They work only on numbers the visitor
 * types (or example values clearly labelled as examples). Every function
 * returns null until each input it needs is a positive number, so a page
 * never shows a result the visitor did not ask for.
 */

/** Average weeks in a month (52 / 12). */
export const WEEKS_PER_MONTH = 52 / 12;

export type EstimatorKey = 'missedVisits' | 'walkAways' | 'phoneTime' | 'doorTime' | 'messages';

export type Inputs = Record<string, number | null | undefined>;

const positive = (v: number | null | undefined): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0;

const share = (v: number | null | undefined): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.min(v, 100) / 100 : null;

/** Money lost to no-shows a month, and how much comes back at the recovery share. */
export function missedVisits(i: Inputs): { lost: number; recovered: number } | null {
  const { bookingsPerWeek, noShowsOf10, value } = i;
  if (!positive(bookingsPerWeek) || !positive(noShowsOf10) || !positive(value)) return null;
  const rate = Math.min(noShowsOf10, 10) / 10;
  const lost = bookingsPerWeek * rate * value * WEEKS_PER_MONTH;
  const r = share(i.recoveryPercent) ?? 0;
  return { lost, recovered: lost * r };
}

/** Money that walks out of the door a month because people leave before their turn. */
export function walkAways(i: Inputs): { lost: number } | null {
  const { walkInsPerDay, leaveOf10, spend, daysPerWeek } = i;
  if (!positive(walkInsPerDay) || !positive(leaveOf10) || !positive(spend) || !positive(daysPerWeek)) return null;
  const rate = Math.min(leaveOf10, 10) / 10;
  return { lost: walkInsPerDay * rate * spend * Math.min(daysPerWeek, 7) * WEEKS_PER_MONTH };
}

/** Hours and money a month spent answering "is it ready?" calls. */
export function phoneTime(i: Inputs): { hours: number; cost: number } | null {
  const { callsPerDay, minutesEach, hourlyCost, daysPerWeek } = i;
  if (!positive(callsPerDay) || !positive(minutesEach) || !positive(hourlyCost) || !positive(daysPerWeek)) return null;
  const hours = ((callsPerDay * minutesEach) / 60) * Math.min(daysPerWeek, 7) * WEEKS_PER_MONTH;
  return { hours, cost: hours * hourlyCost };
}

/** Minutes until the last guest is inside: by list today, and by scanning. */
export function doorTime(i: Inputs): { listMinutes: number; scanMinutes: number } | null {
  const { guests, secondsByList, secondsByScan, desks } = i;
  if (!positive(guests) || !positive(secondsByList) || !positive(secondsByScan) || !positive(desks)) return null;
  const perDesk = guests / Math.floor(Math.max(desks, 1));
  return {
    listMinutes: (perDesk * secondsByList) / 60,
    scanMinutes: (perDesk * secondsByScan) / 60,
  };
}

/** WhatsApp messages a month that need not be sent because the customer is watching the live page. */
export function messages(i: Inputs): { avoided: number } | null {
  const { visitsPerMonth, messagesPerVisit } = i;
  const s = share(i.livePageShare);
  if (!positive(visitsPerMonth) || !positive(messagesPerVisit) || s === null || s === 0) return null;
  return { avoided: visitsPerMonth * messagesPerVisit * s };
}

export const ESTIMATORS = { missedVisits, walkAways, phoneTime, doorTime, messages } as const;

const SYMBOLS: Record<string, string> = { USD: '$', ZAR: 'R', INR: '₹', GBP: '£', EUR: '€' };

/** Whole-unit money for estimates: "R 12 400", "$3,200", "₹1,20,000". */
export function formatMoney(amount: number, currency: string): string {
  const code = (currency || 'USD').toUpperCase();
  const rounded = Math.round(amount);
  const locale = code === 'INR' ? 'en-IN' : code === 'ZAR' ? 'en-ZA' : 'en-US';
  const digits = rounded.toLocaleString(locale, { maximumFractionDigits: 0 });
  const symbol = SYMBOLS[code] ?? `${code} `;
  return code === 'ZAR' ? `${symbol} ${digits}` : `${symbol}${digits}`;
}

/** Plain count with grouping: 1,240 */
export function formatCount(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}
