import type { Freshness } from './store';

export function clockTime(at: number, now: number = Date.now(), locale?: string): string {
  const d = new Date(at);
  const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date(now).toDateString()
    ? time
    : `${time}, ${d.toLocaleDateString(locale, { day: 'numeric', month: 'short' })}`;
}

/** What the banner says, or null when the screen is live. */
export function freshnessMessage(
  connected: boolean,
  fresh: Pick<Freshness, 'what' | 'asOf' | 'failed'> | null | undefined,
  now: number = Date.now(),
  locale?: string,
): string | null {
  if (connected && !fresh?.failed) return null;
  const lead = connected ? 'Could not refresh' : 'No connection';
  if (!fresh) return `${lead}. What you see may be out of date.`;
  if (fresh.asOf === null) return `${lead}. ${fresh.what[0].toUpperCase()}${fresh.what.slice(1)} could not be loaded.`;
  return `${lead}, showing ${fresh.what} as of ${clockTime(fresh.asOf, now, locale)}`;
}
