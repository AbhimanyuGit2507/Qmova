/**
 * Format a time in the branch's own timezone, so a customer's phone or a lobby
 * TV set to another zone still shows the branch clock. Without a timezone (or
 * with a bad one) it falls back to the device zone.
 */
function safeZone(tz?: string | null): string | undefined {
  if (!tz) return undefined;
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return tz;
  } catch {
    return undefined;
  }
}

export function formatBranchTime(
  date: Date | string | number,
  tz?: string | null,
  opts: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' },
): string {
  return new Date(date).toLocaleTimeString([], { ...opts, timeZone: safeZone(tz) });
}

export function formatBranchDate(
  date: Date | string | number,
  tz?: string | null,
  opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' },
): string {
  return new Date(date).toLocaleDateString([], { ...opts, timeZone: safeZone(tz) });
}
