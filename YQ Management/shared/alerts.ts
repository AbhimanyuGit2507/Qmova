/**
 * The emails Qmova can send to the people who run a business: what each one is
 * about, who may get it and what a role starts with. Used by the settings page
 * and by the sender, so they cannot disagree.
 */

export type AlertKind =
  | 'dailyReport'
  | 'weeklyReport'
  | 'waitTooLong'
  | 'waitWarning'
  | 'joinedLine'
  | 'newBooking'
  | 'bookingMoved'
  | 'bookingCancelled'
  | 'noShow'
  | 'lowRating'
  | 'unanswered'
  | 'refundAsked'
  | 'ticketAllowance'
  | 'setupProblem'
  | 'emailNews';

/** OFF, as it happens, or as a line in the next daily email. */
export type AlertDelivery = 'OFF' | 'INSTANT' | 'DAILY';
export const ALERT_DELIVERIES: readonly AlertDelivery[] = ['OFF', 'INSTANT', 'DAILY'];

export type AlertRole = 'OWNER' | 'ADMIN' | 'MANAGER' | 'STAFF';

export interface AlertMeta {
  id: AlertKind;
  group: 'Reports' | 'Waiting times' | 'Bookings and visits' | 'Customers' | 'Your account';
  label: string;
  description: string;
  /** Who can get it. Staff only hear about bookings that are theirs. */
  roles: readonly AlertRole[];
  /** What a role gets until the person chooses. Not listed: OFF. */
  starts: Partial<Record<AlertRole, AlertDelivery>>;
  /** Reports are on or off; they have no "in the daily email". */
  report?: boolean;
  /** The plan has to include this. */
  feature?: string;
}

const LEADS = ['OWNER', 'ADMIN'] as const;
const FRONT = ['OWNER', 'ADMIN', 'MANAGER'] as const;
const EVERYONE = ['OWNER', 'ADMIN', 'MANAGER', 'STAFF'] as const;

export const ALERTS: readonly AlertMeta[] = [
  {
    id: 'dailyReport',
    group: 'Reports',
    label: 'Daily report',
    description: 'One day in numbers: people served, waiting times, no-shows, money, ratings and what needs you.',
    roles: FRONT,
    starts: { OWNER: 'INSTANT' },
    report: true,
  },
  {
    id: 'weeklyReport',
    group: 'Reports',
    label: 'Weekly report',
    description: 'Last week next to the week before, every Monday.',
    roles: FRONT,
    starts: { OWNER: 'INSTANT', ADMIN: 'INSTANT' },
    report: true,
  },
  {
    id: 'waitTooLong',
    group: 'Waiting times',
    label: 'Someone waits too long',
    description: 'A customer passes the alert limit you set.',
    roles: FRONT,
    starts: { OWNER: 'INSTANT', ADMIN: 'INSTANT' },
  },
  {
    id: 'waitWarning',
    group: 'Waiting times',
    label: 'A wait is getting long',
    description: 'The earlier warning, before the alert limit.',
    roles: FRONT,
    starts: {},
  },
  {
    id: 'newBooking',
    group: 'Bookings and visits',
    label: 'New booking',
    description: 'A customer books a time by themselves.',
    roles: EVERYONE,
    starts: {},
  },
  {
    id: 'bookingMoved',
    group: 'Bookings and visits',
    label: 'Booking moved',
    description: 'A customer moves their booking to another time.',
    roles: EVERYONE,
    starts: {},
  },
  {
    id: 'bookingCancelled',
    group: 'Bookings and visits',
    label: 'Booking cancelled',
    description: 'A customer cancels a booking or leaves the line.',
    roles: EVERYONE,
    starts: {},
  },
  {
    id: 'noShow',
    group: 'Bookings and visits',
    label: 'Someone did not show up',
    description: 'A visit is marked as a no-show.',
    roles: FRONT,
    starts: {},
  },
  {
    id: 'joinedLine',
    group: 'Bookings and visits',
    label: 'Someone joined the line',
    description: 'A walk-in joins by phone or kiosk. This can be many emails on a busy day.',
    roles: FRONT,
    starts: {},
  },
  {
    id: 'lowRating',
    group: 'Customers',
    label: 'Low rating',
    description: 'A customer gives 3 stars or less, with what they wrote.',
    roles: FRONT,
    starts: { OWNER: 'INSTANT', ADMIN: 'INSTANT' },
    feature: 'reviewAuditing',
  },
  {
    id: 'unanswered',
    group: 'Customers',
    label: 'A message waits for an answer',
    description: 'Nobody has answered a customer in the Inbox for 30 minutes.',
    roles: FRONT,
    starts: {},
    feature: 'whatsappChat',
  },
  {
    id: 'refundAsked',
    group: 'Customers',
    label: 'Cancelled after paying',
    description: 'A customer who paid has cancelled, so you decide about the money.',
    roles: LEADS,
    starts: { OWNER: 'INSTANT', ADMIN: 'INSTANT' },
  },
  {
    id: 'ticketAllowance',
    group: 'Your account',
    label: 'Tickets for today are running out',
    description: 'At 80% and 100% of the daily tickets in your plan.',
    roles: LEADS,
    starts: { OWNER: 'INSTANT', ADMIN: 'INSTANT' },
  },
  {
    id: 'setupProblem',
    group: 'Your account',
    label: 'Something stopped working',
    description: 'WhatsApp is disconnected, or your own email address stopped sending.',
    roles: LEADS,
    starts: { OWNER: 'INSTANT', ADMIN: 'INSTANT' },
  },
  {
    id: 'emailNews',
    group: 'Your account',
    label: 'Email news',
    description: 'A campaign is approved, finished or stopped.',
    roles: LEADS,
    starts: { OWNER: 'INSTANT', ADMIN: 'INSTANT' },
    feature: 'emailMarketing',
  },
];

export const alertMeta = (kind: string): AlertMeta | undefined => ALERTS.find((a) => a.id === kind);

export function alertsFor(role: string | null | undefined, features: Record<string, unknown> = {}): AlertMeta[] {
  return ALERTS.filter(
    (a) => a.roles.includes(role as AlertRole) && (!a.feature || features[a.feature] === true),
  );
}

/** What this person gets for one kind. An answer that is not allowed counts as no answer. */
export function alertDelivery(
  kind: AlertKind,
  role: string | null | undefined,
  choices?: unknown,
  /** The weekly report had its own switch before this page existed. */
  weeklyBefore?: boolean,
): AlertDelivery {
  const meta = alertMeta(kind);
  if (!meta || !meta.roles.includes(role as AlertRole)) return 'OFF';
  const chosen = (choices as Record<string, unknown> | null | undefined)?.[kind] as AlertDelivery | undefined;
  if (chosen && ALERT_DELIVERIES.includes(chosen)) return meta.report && chosen === 'DAILY' ? 'INSTANT' : chosen;
  if (kind === 'weeklyReport' && weeklyBefore === false) return 'OFF';
  return meta.starts[role as AlertRole] ?? 'OFF';
}

/** From this hour on, the daily report is about the same day; before it, about yesterday. */
export const SAME_DAY_REPORT_FROM = 15;

/** Is `hour` inside the quiet hours? They may run past midnight. */
export function isQuietHour(hour: number, from?: number | null, to?: number | null): boolean {
  if (from == null || to == null || from === to) return false;
  return from < to ? hour >= from && hour < to : hour >= from || hour < to;
}
