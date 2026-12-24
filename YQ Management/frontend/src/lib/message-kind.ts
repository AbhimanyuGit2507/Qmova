/** What an automatic message was about, by the name the server gives it. */
const KINDS: [RegExp, string][] = [
  [/BOOKED|SCHEDULED|WAITLIST/, 'Booking'],
  [/REMINDER|LATE_NUDGE/, 'Reminder'],
  [/CALLED|NOW_SERVING/, 'Called'],
  [/STAGE|STARTED/, 'Next step'],
  [/FORM/, 'Questions to answer'],
  [/PAYMENT/, 'Payment'],
  [/RECEIPT|INVOICE/, 'Receipt'],
  [/REVIEW|SURVEY|RATING/, 'Rating'],
  [/CANCELLED/, 'Cancelled'],
  [/MISSED/, 'Missed'],
  [/DELAY/, 'Running late'],
  [/WAIT_TOO_LONG|SLA/, 'Long wait'],
  [/CHECK|JOINED|TICKET/, 'Ticket'],
];

/** A short label for a message Qmova sent, or null for one a person wrote. */
export function messageKind(m: { sender?: string; isAutomated?: boolean; automatedType?: string }): string | null {
  if (m.sender !== 'SYSTEM' && !m.isAutomated) return null;
  if (!m.automatedType) return 'Assistant';
  const type = m.automatedType.toUpperCase();
  return KINDS.find(([name]) => name.test(type))?.[1] ?? 'Sent automatically';
}
