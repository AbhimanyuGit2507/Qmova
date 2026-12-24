/** Which customer messages go out on which channel. Used by the server and the Messages page. */

export interface MessageChannels {
  webPush: boolean;
  email: boolean;
  whatsapp: boolean;
  sms: boolean;
}

/** Messages with a group could once only be switched together; those choices still count. */
const OLD_GROUP: Record<string, string> = {
  APPOINTMENT_BOOKED: 'OP_01',
  APPOINTMENT_RESCHEDULED: 'OP_01',
  WAITLIST_OFFER: 'OP_01',
  APPOINTMENT_REMINDER_24H: 'OP_03',
  APPOINTMENT_REMINDER_2H: 'OP_04',
  APPOINTMENT_LATE_NUDGE: 'OP_04',
  WALK_IN_CHECKIN: 'OP_06',
  VISIT_STARTED: 'OP_08',
  STAGE_TRANSITION: 'OP_08',
  FORM_REQUIRED: 'OP_09',
  PAYMENT_REQUIRED: 'OP_10',
  TICKET_CALLED: 'OP_11',
  VISIT_CANCELLED: 'OP_14',
  VISIT_MISSED: 'OP_14',
  INVOICE_RECEIPT: 'OP_15',
  VISIT_COMPLETED_REVIEW: 'OP_15',
  NEGATIVE_REVIEW: 'OP_16',
};

/** Messages without a row of their own on the Messages page, and the row they follow. */
const SAME_MESSAGE: Record<string, string> = {
  VISIT_STARTED: 'STAGE_TRANSITION',
  WAITLIST_OFFER: 'APPOINTMENT_BOOKED',
};

/** Rows that were split: the old choice counts until the new row has its own. */
const SPLIT_FROM: Record<string, string> = { VISIT_CANCELLED: 'VISIT_MISSED' };

/** Sent while the customer is on their way or in the building: one message is enough. */
const DURING_VISIT = new Set([
  'WALK_IN_CHECKIN',
  'VISIT_STARTED',
  'STAGE_TRANSITION',
  'FORM_REQUIRED',
  'PAYMENT_REQUIRED',
  'TICKET_CALLED',
  'APPOINTMENT_LATE_NUDGE',
]);

/** Email is only used for these when WhatsApp cannot reach the customer. */
export const emailIsBackup = (event: string): boolean => DURING_VISIT.has(event);

/** Most WhatsApp messages one visit may cause, unless the business sets its own number. */
export const WHATSAPP_PER_VISIT = 10;

export type MessageOverrides = Record<
  string,
  { channels?: Partial<MessageChannels> } | undefined
>;

/** What the business chose for one message; empty when nothing was chosen. */
export function chosenChannels(
  overrides: unknown,
  event: string,
): Partial<MessageChannels> {
  const all = (overrides && typeof overrides === 'object' ? overrides : {}) as MessageOverrides;
  const key = SAME_MESSAGE[event] ?? event;
  return (all[key] ?? all[SPLIT_FROM[key]] ?? all[OLD_GROUP[event]] ?? all[event])?.channels ?? {};
}

/** Where one message goes. Everything is on until the business switches it off. */
export function messageChannels(config: unknown, event: string): MessageChannels {
  const cfg = (config && typeof config === 'object' ? config : {}) as {
    channelsEnabled?: Partial<MessageChannels>;
    eventOverrides?: unknown;
  };
  return {
    webPush: true,
    email: true,
    whatsapp: true,
    sms: false,
    ...pick(cfg.channelsEnabled),
    ...pick(chosenChannels(cfg.eventOverrides, event)),
  };
}

function pick(from?: Partial<MessageChannels>): Partial<MessageChannels> {
  const out: Partial<MessageChannels> = {};
  for (const ch of ['webPush', 'email', 'whatsapp', 'sms'] as const) {
    if (typeof from?.[ch] === 'boolean') out[ch] = from[ch];
  }
  return out;
}
