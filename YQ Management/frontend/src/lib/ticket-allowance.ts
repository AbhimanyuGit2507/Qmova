/** What to say about the tickets of today, from the moment four in five are used. */
export function ticketAllowanceNote(used: number, limit: number): { full: boolean; text: string } | null {
  if (!(limit > 0) || used < limit * 0.8) return null;
  const all = limit.toLocaleString('en-US');
  return used >= limit
    ? { full: true, text: `All ${all} tickets for today are used up. New customers cannot join until tomorrow.` }
    : { full: false, text: `${used.toLocaleString('en-US')} of ${all} tickets for today are used. After that, new customers cannot join.` };
}
