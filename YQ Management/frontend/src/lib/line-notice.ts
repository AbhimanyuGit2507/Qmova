import { msg, tr } from '@/lib/i18n';

/** What the server says about a line nobody can join right now. */
const KNOWN = [
  msg('This line is closed right now. Please ask our team.'),
  msg('This line is paused right now. Please try again a little later.'),
  msg('This line is full right now. Please try again a little later.'),
  msg('The line now runs past closing time. Please come another day.'),
  msg('We are closed for today. Please come another day.'),
];

/** The server's reason in the customer's language, or null for any other text. */
export function lineNotice(text?: string | null): string | null {
  if (!text) return null;
  const time = text.match(/^This line is on a break until (\d\d:\d\d)\.$/)?.[1];
  if (time) return tr('This line is on a break until {time}.', { time });
  return KNOWN.includes(text) ? tr(text) : null;
}
