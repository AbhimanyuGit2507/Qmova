/**
 * What customers are told, and when. The server sends these words and the
 * Messages page shows the same ones, so an owner always sees what goes out.
 */

export type MessageGroup = 'BOOKINGS' | 'VISIT' | 'TODO' | 'AFTER';

export interface CustomerMessage {
  event: string;
  /** Names under which an owner's own wording was saved before. */
  savedAs?: string[];
  group: MessageGroup;
  label: string;
  hint: string;
  /** Email subject and first line of a phone alert. */
  title: string;
  /** *Bold* works everywhere. A last paragraph with the link becomes a button in emails. */
  body: string;
  /** Email and phone alert, when they need other words than WhatsApp. */
  emailBody?: string;
  /** What the button in the email says. */
  button: string;
  details: MessageDetail[];
  calendarInvite?: boolean;
}

/** The details a message fills in by itself, in plain words. */
export const MESSAGE_DETAILS = {
  customerName: 'Customer name',
  ticketNumber: 'Ticket number',
  serviceName: 'Service',
  businessName: 'Business name',
  venueName: 'Branch',
  placeName: 'Business and branch',
  dateTime: 'Date and time',
  roomName: 'Where to go',
  staffName: 'Team member',
  placeInLine: 'Place in line and wait',
  queuePosition: 'Place in line (number)',
  etaMinutes: 'Minutes to wait',
  amountPaid: 'Amount',
  stepName: 'Stage',
  trackingUrl: 'Ticket link',
} as const;

export type MessageDetail = keyof typeof MESSAGE_DETAILS;

export type MessageFacts = Partial<Record<MessageDetail | 'invoiceNumber', string | number | null>>;

/** Other names for the same detail, in wording saved before or written for a stage. */
const OTHER_NAMES: Record<string, keyof MessageFacts> = {
  patientname: 'customerName',
  customer_name: 'customerName',
  name: 'customerName',
  ticket_number: 'ticketNumber',
  displayid: 'ticketNumber',
  token: 'ticketNumber',
  service_name: 'serviceName',
  service: 'serviceName',
  queue_name: 'serviceName',
  business_name: 'businessName',
  locationname: 'venueName',
  location_name: 'venueName',
  location: 'venueName',
  date: 'dateTime',
  countername: 'roomName',
  staff: 'staffName',
  position: 'queuePosition',
  wait_time: 'etaMinutes',
  eta: 'etaMinutes',
  eta_minutes: 'etaMinutes',
  trackinglink: 'trackingUrl',
  link: 'trackingUrl',
  amount: 'amountPaid',
  invoice_number: 'invoiceNumber',
  step_name: 'stepName',
  stage: 'stepName',
};
for (const key of [...Object.keys(MESSAGE_DETAILS), 'invoiceNumber'])
  OTHER_NAMES[key.toLowerCase()] = key as keyof MessageFacts;

const said = (value: unknown): string => String(value ?? '').trim();

function placeInLine(position?: unknown, minutes?: unknown): string {
  const place = Number(position);
  if (!said(position) || !Number.isFinite(place)) return '';
  const wait = Number(minutes);
  if (place <= 1) return wait > 5 ? `You are next, in about ${wait} min.` : 'You are next.';
  return `You are number ${place} in line${wait > 0 ? `, about ${wait} min` : ''}.`;
}

/** Fills in the details. One we do not know gets neutral words, never the bare name of the detail. */
export function fillMessage(text: string, facts: MessageFacts): string {
  const business = said(facts.businessName) || said(facts.venueName);
  const branch = said(facts.venueName) || business;
  const service = said(facts.serviceName) || 'your visit';
  const neutral: Partial<Record<keyof MessageFacts, string>> = {
    customerName: 'there',
    serviceName: service,
    businessName: business,
    venueName: branch,
    placeName: branch === business ? business : `${business} (${branch})`,
    roomName: 'the front desk',
    staffName: 'our team',
    stepName: service,
    placeInLine: placeInLine(facts.queuePosition, facts.etaMinutes),
  };
  return text
    .replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => {
      const key = OTHER_NAMES[name.toLowerCase()];
      return key ? said(facts[key]) || neutral[key] || '' : '';
    })
    .replace(/[^\S\n]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const ENDS_WITH_LINK = /\s*\{\{\s*(trackingUrl|trackingLink|link)\s*\}\}\s*$/i;

/** The text without the lines that only lead to the ticket, for where a button or a tap does that. */
export const withoutLink = (text: string): string =>
  text
    .split(/\n{2,}/)
    .map((part, i) => (i === 0 ? part.replace(ENDS_WITH_LINK, '') : ENDS_WITH_LINK.test(part) ? '' : part))
    .filter(Boolean)
    .join('\n\n')
    .replace(/:$/, '.');

export const MESSAGE_GROUPS: { id: MessageGroup; label: string; hint: string }[] = [
  { id: 'BOOKINGS', label: 'Bookings and reminders', hint: 'Before the customer arrives.' },
  { id: 'VISIT', label: 'During the visit', hint: 'From the ticket to the last stage.' },
  { id: 'TODO', label: 'Forms and payments', hint: 'What the customer must fill in or pay.' },
  { id: 'AFTER', label: 'After the visit', hint: 'Cancelled or missed visits, thank you and rating.' },
];

const BOOKING: MessageDetail[] = ['customerName', 'serviceName', 'placeName', 'dateTime', 'staffName', 'trackingUrl'];
const TICKET: MessageDetail[] = ['customerName', 'ticketNumber', 'serviceName', 'businessName', 'venueName', 'trackingUrl'];

export const CUSTOMER_MESSAGES: CustomerMessage[] = [
  {
    event: 'APPOINTMENT_BOOKED',
    savedAs: ['APPOINTMENT_CONFIRMED', 'appointment_created'],
    group: 'BOOKINGS',
    label: 'Booking confirmed',
    hint: 'When a booking is made, online or by your team. The email has a calendar invite.',
    title: 'You are booked for {{dateTime}}',
    body:
      'Hi {{customerName}}, you are booked for *{{serviceName}}* at {{placeName}} on *{{dateTime}}*.\n\n' +
      'See, move or cancel your booking:\n{{trackingUrl}}',
    button: 'See your booking',
    details: BOOKING,
    calendarInvite: true,
  },
  {
    event: 'APPOINTMENT_REMINDER_24H',
    savedAs: ['appointment_reminder'],
    group: 'BOOKINGS',
    label: 'Reminder the day before',
    hint: 'About 24 hours before the booking.',
    title: 'Reminder: {{serviceName}} on {{dateTime}}',
    body:
      'Hi {{customerName}}, a reminder of your booking for *{{serviceName}}* at {{placeName}} on *{{dateTime}}*.\n\n' +
      'If you cannot come, please move or cancel it here:\n{{trackingUrl}}',
    button: 'Confirm, move or cancel',
    details: BOOKING,
  },
  {
    event: 'APPOINTMENT_REMINDER_2H',
    group: 'BOOKINGS',
    label: 'Reminder 2 hours before',
    hint: 'Not sent during quiet hours.',
    title: 'See you soon: {{dateTime}}',
    body:
      'Hi {{customerName}}, we see you soon for *{{serviceName}}* at {{placeName}}: *{{dateTime}}*.\n\n' +
      'Your booking:\n{{trackingUrl}}',
    button: 'See your booking',
    details: BOOKING,
  },
  {
    event: 'APPOINTMENT_RESCHEDULED',
    savedAs: ['appointment_rescheduled'],
    group: 'BOOKINGS',
    label: 'Booking moved',
    hint: 'When your team or the customer moves a booking. The email updates their calendar.',
    title: 'Your booking is now {{dateTime}}',
    body:
      'Hi {{customerName}}, your booking for *{{serviceName}}* at {{placeName}} has moved to *{{dateTime}}*.\n\n' +
      'See or change your booking:\n{{trackingUrl}}',
    button: 'See your booking',
    details: BOOKING,
    calendarInvite: true,
  },
  {
    event: 'APPOINTMENT_LATE_NUDGE',
    group: 'BOOKINGS',
    label: 'Customer is late',
    hint: '10 minutes after the start time, if the customer has not checked in.',
    title: 'Are you on your way?',
    body:
      'Hi {{customerName}}, your booking for *{{serviceName}}* at {{placeName}} started 10 minutes ago.\n\n' +
      'Already here, on your way, or need another time? Tell us here:\n{{trackingUrl}}',
    button: 'Tell us',
    details: BOOKING,
  },
  {
    event: 'WALK_IN_CHECKIN',
    savedAs: ['TICKET_INTAKE', 'queue_joined'],
    group: 'VISIT',
    label: 'Ticket for a walk-in',
    hint: 'When someone joins the line, with a link to follow it on their phone.',
    title: 'Your ticket is {{ticketNumber}}',
    body:
      'Hi {{customerName}}, your ticket for *{{serviceName}}* at {{placeName}} is *{{ticketNumber}}*. {{placeInLine}}\n\n' +
      'Follow your place in line:\n{{trackingUrl}}',
    button: 'Follow your place in line',
    details: ['customerName', 'ticketNumber', 'serviceName', 'placeName', 'placeInLine', 'trackingUrl'],
  },
  {
    event: 'TICKET_CALLED',
    savedAs: ['TICKET_CALLED_URGENT', 'visit_called', 'now_serving'],
    group: 'VISIT',
    label: 'Your turn',
    hint: 'When your team calls the customer.',
    title: '{{ticketNumber}}, it is your turn',
    body: 'Hi {{customerName}}, it is your turn. Please go to *{{roomName}}*.\n\nTicket {{ticketNumber}}, {{serviceName}}',
    button: 'Open your ticket',
    details: ['customerName', 'ticketNumber', 'roomName', 'serviceName', 'businessName', 'trackingUrl'],
  },
  {
    event: 'STAGE_TRANSITION',
    savedAs: ['VISIT_STARTED'],
    group: 'VISIT',
    label: 'Next stage',
    hint: 'When a stage that messages the customer starts. A stage with its own message in the journey builder sends that instead.',
    title: 'Now: {{stepName}}',
    body:
      'Hi {{customerName}}, your visit at {{businessName}} is now at *{{stepName}}*.\n\n' +
      'Follow your visit:\n{{trackingUrl}}',
    button: 'Follow your visit',
    details: ['customerName', 'stepName', 'ticketNumber', 'serviceName', 'businessName', 'trackingUrl'],
  },
  {
    event: 'FORM_REQUIRED',
    group: 'TODO',
    label: 'Form to fill in',
    hint: 'When a stage needs a form from the customer.',
    title: 'Please fill in a form',
    body:
      'Hi {{customerName}}, please fill in *{{stepName}}* for your visit to {{businessName}}:\n\n{{trackingUrl}}',
    button: 'Fill in the form',
    details: ['customerName', 'stepName', 'ticketNumber', 'businessName', 'trackingUrl'],
  },
  {
    event: 'PAYMENT_REQUIRED',
    group: 'TODO',
    label: 'Payment needed',
    hint: 'When a stage asks the customer to pay, online or at the desk.',
    title: 'Please pay {{amountPaid}}',
    body:
      'Hi {{customerName}}, please pay *{{amountPaid}}* for {{serviceName}} at {{businessName}}.\n\n' +
      'Pay here, or at the desk:\n{{trackingUrl}}',
    button: 'Pay now',
    details: ['customerName', 'amountPaid', 'serviceName', 'ticketNumber', 'businessName', 'trackingUrl'],
  },
  {
    event: 'INVOICE_RECEIPT',
    group: 'TODO',
    label: 'Receipt',
    hint: 'When a payment is recorded.',
    title: 'Your receipt from {{businessName}}',
    body:
      'Hi {{customerName}}, we received *{{amountPaid}}* for {{serviceName}}. Thank you.\n\n' +
      'Your ticket and receipt:\n{{trackingUrl}}',
    button: 'See your receipt',
    details: ['customerName', 'amountPaid', 'serviceName', 'ticketNumber', 'businessName', 'trackingUrl'],
  },
  {
    event: 'VISIT_CANCELLED',
    savedAs: ['visit_cancelled', 'queue_cancelled'],
    group: 'AFTER',
    label: 'Cancelled',
    hint: 'When your team or the customer cancels a booking or ticket. The reason and any refund are added.',
    title: 'Your visit is cancelled',
    body:
      'Hi {{customerName}}, your visit to {{businessName}} for *{{serviceName}}* is cancelled.\n\n' +
      'You can book again here:\n{{trackingUrl}}',
    button: 'Book again',
    details: TICKET,
  },
  {
    event: 'PAYMENT_REFUNDED',
    group: 'AFTER',
    label: 'Refund',
    hint: 'When your team sends money back. Says how much.',
    title: 'Your refund from {{businessName}}',
    body:
      'Hi {{customerName}}, {{businessName}} refunded *{{amountPaid}}* for {{serviceName}}.\n\n' +
      'Your ticket:\n{{trackingUrl}}',
    button: 'Open your ticket',
    details: ['customerName', 'amountPaid', 'serviceName', 'ticketNumber', 'businessName', 'trackingUrl'],
  },
  {
    event: 'PAYMENT_KEPT',
    group: 'AFTER',
    label: 'No refund',
    hint: 'When a customer cancelled a paid visit and your team presses Keep the money.',
    title: 'About your payment to {{businessName}}',
    body:
      'Hi {{customerName}}, we looked at your cancelled visit for {{serviceName}}. ' +
      'Your payment of *{{amountPaid}}* is not refunded.\n\n' +
      'If you have a question, please contact {{businessName}}.\n\n' +
      'Your ticket:\n{{trackingUrl}}',
    button: 'Open your ticket',
    details: ['customerName', 'amountPaid', 'serviceName', 'ticketNumber', 'businessName', 'trackingUrl'],
  },
  {
    event: 'VISIT_MISSED',
    savedAs: ['visit_missed'],
    group: 'AFTER',
    label: 'Missed',
    hint: 'When the customer did not come, or was not there when called.',
    title: 'We missed you',
    body:
      'Hi {{customerName}}, we were ready for you at {{businessName}} for *{{serviceName}}*, but you were not there.\n\n' +
      'If you are still here, please tell the front desk. Or book another time:\n{{trackingUrl}}',
    button: 'Book another time',
    details: TICKET,
  },
  {
    event: 'VISIT_COMPLETED_REVIEW',
    savedAs: ['visit_completed', 'feedback'],
    group: 'AFTER',
    label: 'Thank you and rating',
    hint: 'After the visit. From the Growth plan it also asks for 1 to 5 stars and adds your Google review link.',
    title: 'How was your visit?',
    body:
      'Hi {{customerName}}, thank you for visiting {{businessName}}.\n\n' +
      'How was it? Send us a number from *1 to 5*. 5 is excellent.',
    emailBody:
      'Hi {{customerName}}, thank you for visiting {{businessName}}.\n\n' +
      'How was it? Tap a star: 1 is poor, 5 is excellent.',
    button: 'Rate your visit',
    details: ['customerName', 'serviceName', 'businessName', 'venueName', 'staffName', 'trackingUrl'],
  },
];

/** A visit that starts and a stage that starts use the same words. */
export const customerMessage = (event: string): CustomerMessage | undefined =>
  CUSTOMER_MESSAGES.find((m) => m.event === event || (m.savedAs ?? []).includes(event));

/** Every name an owner's wording for this message may be saved under, newest first. */
export const messageKeys = (event: string): string[] => {
  const message = customerMessage(event);
  return message ? [...new Set([message.event, ...(message.savedAs ?? [])])] : [event];
};

/** The words of one message, by channel. */
export interface MessageWording {
  whatsapp: string;
  emailSubject: string;
  emailBody: string;
  alertTitle: string;
  alertBody: string;
}

/** What goes out when the business changed nothing. */
export const standardWording = (message: CustomerMessage): MessageWording => ({
  whatsapp: message.body,
  emailSubject: message.title,
  emailBody: message.emailBody ?? message.body,
  alertTitle: message.title,
  alertBody: message.emailBody ?? message.body,
});

/** Only what differs from the standard: the rest keeps following it. */
export function ownMessageWords(message: CustomerMessage, words: Partial<MessageWording>): Partial<MessageWording> {
  const standard = standardWording(message);
  const own: Partial<MessageWording> = {};
  for (const field of Object.keys(standard) as (keyof MessageWording)[]) {
    const text = words[field]?.replace(/\r\n/g, '\n').trim();
    if (text && text !== standard[field] && text !== message.body && text !== message.title) own[field] = text;
  }
  return own;
}
