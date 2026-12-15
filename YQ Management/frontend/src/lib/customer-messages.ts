/**
 * Customer message switches and the 16-event channel matrix behind them.
 * Pure data and functions: the simple list and the advanced matrix both
 * read and write `communicationConfig.eventOverrides` through these.
 */

export interface MatrixChannels {
  socket: boolean;
  webPush: boolean;
  email: boolean;
  whatsapp: boolean;
  sms: boolean;
}

export type EventOverrides = Record<string, { channels?: Partial<MatrixChannels> } | undefined>;

export interface OperationalEventRow {
  id: string;
  name: string;
  description: string;
  defaultCategory: 'APPOINTMENT' | 'QUEUE_LIVE' | 'STAGE_STEP' | 'CRITICAL_TURN' | 'POST_VISIT';
  channels: MatrixChannels;
  waterfallRule: string;
}

export const MATRIX_EVENTS: OperationalEventRow[] = [
  {
    id: 'OP_01',
    name: 'Online Appointment Confirmed',
    description: 'Triggered when patient books via web widget; attaches .ics calendar invite.',
    defaultCategory: 'APPOINTMENT',
    channels: { socket: false, webPush: true, email: true, whatsapp: false, sms: false },
    waterfallRule: 'Email Primary ($0.0001); Push prompt on completion.',
  },
  {
    id: 'OP_02',
    name: 'Receptionist Phone Booking',
    description: 'Patient booked over phone; has no active browser tab open.',
    defaultCategory: 'APPOINTMENT',
    channels: { socket: false, webPush: false, email: true, whatsapp: true, sms: false },
    waterfallRule: 'Mandatory WhatsApp ($0.0095) with digital ticket link.',
  },
  {
    id: 'OP_03',
    name: '24-Hour Pre-Visit Reminder',
    description: '24h before scheduled appointment with 1-click Confirm / Reschedule.',
    defaultCategory: 'APPOINTMENT',
    channels: { socket: false, webPush: false, email: true, whatsapp: true, sms: false },
    waterfallRule: 'Email primary ($0.0001); WhatsApp fallback if unconfirmed after 12h.',
  },
  {
    id: 'OP_04',
    name: '2-Hour Pre-Visit Reminder',
    description: '2h before visit; ETA reminder and digital check-in prompt.',
    defaultCategory: 'APPOINTMENT',
    channels: { socket: false, webPush: true, email: false, whatsapp: false, sms: false },
    waterfallRule: 'Web Push ($0.00); Skip if already checked in.',
  },
  {
    id: 'OP_05',
    name: 'Doctor Delay Cascade',
    description: 'Staff logs a 15+ minute delay; cascades to downstream scheduled patients.',
    defaultCategory: 'APPOINTMENT',
    channels: { socket: true, webPush: true, email: false, whatsapp: true, sms: false },
    waterfallRule: 'Web Push + Surgical WhatsApp with revised estimated time.',
  },
  {
    id: 'OP_06',
    name: 'Walk-in Kiosk / QR Ticket Issued',
    description: 'Patient checks in at physical tablet or scans entrance QR code.',
    defaultCategory: 'QUEUE_LIVE',
    channels: { socket: true, webPush: true, email: false, whatsapp: true, sms: false },
    waterfallRule: 'Live PWA socket immediate ($0.00); WhatsApp 1-time ticket link if phone provided.',
  },
  {
    id: 'OP_07',
    name: 'Live Queue Position Movement',
    description: 'Queue moves from #5 -> #4 -> #3 -> #2.',
    defaultCategory: 'QUEUE_LIVE',
    channels: { socket: true, webPush: true, email: false, whatsapp: false, sms: false },
    waterfallRule: 'Zero WhatsApp Policy: 100% Live Socket & Web Push ($0.00).',
  },
  {
    id: 'OP_08',
    name: 'Intermediate Journey Stage',
    description: 'Visit advances to Vitals, Triage, Preparation, or Lab.',
    defaultCategory: 'STAGE_STEP',
    channels: { socket: true, webPush: true, email: false, whatsapp: false, sms: false },
    waterfallRule: 'Audio chime + Screen banner ($0.00). Web Push if tab backgrounded.',
  },
  {
    id: 'OP_09',
    name: 'Pre-Intake Form Step',
    description: 'Journey step requires customer to fill consent or medical history form.',
    defaultCategory: 'STAGE_STEP',
    channels: { socket: true, webPush: true, email: false, whatsapp: true, sms: false },
    waterfallRule: 'PWA drawer ($0.00); Surgical WhatsApp link if patient leaves waiting room.',
  },
  {
    id: 'OP_10',
    name: 'Pending Copay / Payment Step',
    description: 'Billing step requires consultation or copay settlement.',
    defaultCategory: 'STAGE_STEP',
    channels: { socket: true, webPush: true, email: false, whatsapp: true, sms: false },
    waterfallRule: 'PWA payment modal ($0.00); WhatsApp secure payment link on request.',
  },
  {
    id: 'OP_11',
    name: 'Ticket Called ("Your Turn Now")',
    description: 'Practitioner clicks "Call Next" with Room and Counter assignment.',
    defaultCategory: 'CRITICAL_TURN',
    channels: { socket: true, webPush: true, email: false, whatsapp: true, sms: false },
    waterfallRule: 'Audio chime + Smart TV. Skip WhatsApp if tab active; send WhatsApp if closed > 60s.',
  },
  {
    id: 'OP_12',
    name: 'Customer Missing / 1st Recall',
    description: 'Doctor marks patient absent from waiting room; 3-min grace timer starts.',
    defaultCategory: 'CRITICAL_TURN',
    channels: { socket: true, webPush: true, email: false, whatsapp: true, sms: false },
    waterfallRule: 'Urgent Push + WhatsApp: "Doctor is waiting for you in Room X".',
  },
  {
    id: 'OP_13',
    name: '2nd Recall Final Warning',
    description: 'Patient has not appeared after 2 minutes; final alert before no-show.',
    defaultCategory: 'CRITICAL_TURN',
    channels: { socket: true, webPush: true, email: false, whatsapp: true, sms: false },
    waterfallRule: 'Urgent Push + WhatsApp final warning.',
  },
  {
    id: 'OP_14',
    name: 'Customer Marked No-Show',
    description: 'Patient failed to appear; slot released to next patient.',
    defaultCategory: 'CRITICAL_TURN',
    channels: { socket: false, webPush: false, email: true, whatsapp: true, sms: false },
    waterfallRule: 'Email cancellation notice + instant 1-click rebooking link.',
  },
  {
    id: 'OP_15',
    name: 'Visit Completed & Checkout',
    description: 'Doctor finishes visit; payment finalized and discharge completed.',
    defaultCategory: 'POST_VISIT',
    channels: { socket: true, webPush: false, email: true, whatsapp: false, sms: false },
    waterfallRule: 'PWA 5-star rating popup ($0.00); PDF itemized receipt sent to email.',
  },
  {
    id: 'OP_16',
    name: 'Negative Review Escalation (1-3★)',
    description: 'Customer submits 1, 2, or 3-star rating on post-visit feedback.',
    defaultCategory: 'POST_VISIT',
    channels: { socket: true, webPush: true, email: true, whatsapp: false, sms: false },
    waterfallRule: 'Internal staff escalation; automated manager apology email.',
  },
];

/** Events no sender emits yet; shown disabled so switches do not mislead. */
export const INACTIVE_MATRIX_EVENTS = new Set(['OP_02', 'OP_07', 'OP_12', 'OP_13', 'OP_16']);

export interface CustomerMessage {
  id: string;
  label: string;
  description: string;
  ops: string[];
  note?: string;
}

export const CUSTOMER_MESSAGES: CustomerMessage[] = [
  { id: 'booking-confirmed', label: 'Booking confirmed', description: 'Sent when a customer books online.', ops: ['OP_01'] },
  { id: 'walk-in-ticket', label: 'Walk-in ticket', description: 'Ticket link when someone joins the line.', ops: ['OP_06'] },
  { id: 'reminder', label: 'Reminder', description: 'A day before and about 2 hours before a booking.', ops: ['OP_03', 'OP_04'] },
  { id: 'turn-alert', label: 'Up next / your turn', description: 'When staff call the customer.', ops: ['OP_11'] },
  {
    id: 'delay-alert',
    label: 'Delay alert',
    description: 'When a stage runs longer than planned.',
    ops: ['OP_05'],
    note: 'Only for stages that have a delay message set up.',
  },
  { id: 'follow-up', label: 'Follow-up & review', description: 'Thank-you and rating request after the visit.', ops: ['OP_15'] },
];

const OUTBOUND: (keyof MatrixChannels)[] = ['webPush', 'email', 'whatsapp', 'sms'];
const DEFAULTS = new Map(MATRIX_EVENTS.map((e) => [e.id, e.channels]));

/** Channels an event uses: saved override on top of the matrix default. */
export function eventChannels(overrides: EventOverrides | null | undefined, op: string): MatrixChannels {
  const base = DEFAULTS.get(op) ?? { socket: true, webPush: true, email: true, whatsapp: true, sms: false };
  return { ...base, ...(overrides?.[op]?.channels ?? {}) };
}

/** A message is on while any of its events still reaches the customer outside the open page. */
export function isMessageOn(overrides: EventOverrides | null | undefined, msg: CustomerMessage): boolean {
  return msg.ops.some((op) => OUTBOUND.some((ch) => eventChannels(overrides, op)[ch]));
}

/**
 * Full override map with `msg` switched on (matrix defaults) or off (no
 * outbound channel; the live page update stays). Every event is included,
 * because the save endpoint replaces `eventOverrides` as a whole.
 */
export function setMessage(
  overrides: EventOverrides | null | undefined,
  msg: CustomerMessage,
  on: boolean,
): Record<string, { channels: MatrixChannels }> {
  const next: Record<string, { channels: MatrixChannels }> = {};
  for (const e of MATRIX_EVENTS) next[e.id] = { channels: eventChannels(overrides, e.id) };
  for (const op of msg.ops) {
    const current = next[op].channels;
    next[op] = {
      channels: on
        ? { ...(DEFAULTS.get(op) as MatrixChannels) }
        : { ...current, webPush: false, email: false, whatsapp: false, sms: false },
    };
  }
  return next;
}
