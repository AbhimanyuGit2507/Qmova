/**
 * The message templates every workspace on the official WhatsApp API needs.
 *
 * Wording rules, because Meta reviews each one and a clinic is a likely sender:
 *  - tied to a booking or visit the customer already made (utility, not marketing);
 *  - no service, stage or reason, since those can reveal health details;
 *  - a variable never opens or closes the body (Meta rejects that).
 *
 * Meta limits edits to approved templates. To change wording, add a new version
 * suffix rather than editing the text in place.
 */
export const META_TEMPLATE_LANGUAGE = 'en';

export type TemplateParam =
  | 'customer_name'
  | 'business'
  | 'location'
  | 'date_time'
  | 'ticket'
  | 'room'
  | 'delay_minutes'
  | 'amount'
  | 'reference'
  | 'link'
  | 'code';

export type TemplateParams = Partial<Record<TemplateParam, string>>;

export interface CatalogueTemplate {
  name: string;
  category: 'UTILITY' | 'AUTHENTICATION';
  /** Empty for AUTHENTICATION: Meta supplies that wording. */
  body: string;
  params: TemplateParam[];
}

const EXAMPLES: Record<TemplateParam, string> = {
  customer_name: 'Alex',
  business: 'Example Business',
  location: 'Main Street branch',
  date_time: 'Mon 12 Jan, 10:30',
  ticket: 'A-012',
  room: 'Room 2',
  delay_minutes: '20',
  amount: 'R250.00',
  reference: 'INV-0042',
  link: 'https://example.com/customer/status/abc123',
  code: '123456',
};

const utility = (name: string, body: string): CatalogueTemplate => ({
  name: `qmova_${name}_v1`,
  category: 'UTILITY',
  body,
  params: Array.from(body.matchAll(/\{\{(\w+)\}\}/g), (m) => m[1]).filter(
    (p, i, all) => all.indexOf(p) === i,
  ) as TemplateParam[],
});

const T = {
  bookingConfirmedLink: utility(
    'booking_confirmed_link',
    'Hello {{customer_name}}, your booking with {{business}} is confirmed for {{date_time}} at {{location}}. View or change your booking here: {{link}} - we look forward to seeing you.',
  ),
  bookingConfirmed: utility(
    'booking_confirmed',
    'Hello {{customer_name}}, your booking with {{business}} is confirmed for {{date_time}} at {{location}}. Please contact us if you need to change it.',
  ),
  bookingMovedLink: utility(
    'booking_moved_link',
    'Hello {{customer_name}}, your booking with {{business}} has moved to {{date_time}} at {{location}}. View or change your booking here: {{link}} - thank you.',
  ),
  bookingMoved: utility(
    'booking_moved',
    'Hello {{customer_name}}, your booking with {{business}} has moved to {{date_time}} at {{location}}. Please contact us if this time does not suit you.',
  ),
  bookingReminderLink: utility(
    'booking_reminder_link',
    'Hello {{customer_name}}, this is a reminder of your booking with {{business}} on {{date_time}} at {{location}}. View or change your booking here: {{link}} - see you soon.',
  ),
  bookingReminder: utility(
    'booking_reminder',
    'Hello {{customer_name}}, this is a reminder of your booking with {{business}} on {{date_time}} at {{location}}. Please contact us if you can no longer make it.',
  ),
  bookingLate: utility(
    'booking_late',
    'Hello {{customer_name}}, your booking with {{business}} was for {{date_time}} and you have not checked in yet. Let us know if you are on your way: {{link}} - thank you.',
  ),
  ticketIssued: utility(
    'ticket_issued',
    'Hello {{customer_name}}, you are in the queue at {{business}}. Your ticket number is {{ticket}}. Follow your place in the queue here: {{link}} - we will message you when it is your turn.',
  ),
  ticketCalledRoom: utility(
    'ticket_called_room',
    'Hello {{customer_name}}, it is your turn at {{business}}. Your ticket number is {{ticket}}. Please go to {{room}} now.',
  ),
  ticketCalled: utility(
    'ticket_called',
    'Hello {{customer_name}}, it is your turn at {{business}}. Your ticket number is {{ticket}}. Please go to the front desk now.',
  ),
  visitDelayed: utility(
    'visit_delayed',
    'Hello {{customer_name}}, {{business}} is running about {{delay_minutes}} minutes late today. Follow your visit here: {{link}} - we are sorry for the wait.',
  ),
  visitCancelled: utility(
    'visit_cancelled',
    'Hello {{customer_name}}, your booking or ticket {{ticket}} with {{business}} has been cancelled. Please contact us if you did not expect this.',
  ),
  bookingNotGoingAhead: utility(
    'booking_not_going_ahead',
    'Hello {{customer_name}}, your booking with {{business}} for {{date_time}} is not going ahead. Please contact us if you did not expect this.',
  ),
  checkedIn: utility(
    'checked_in',
    'Hello {{customer_name}}, you are checked in at {{business}}. We will be with you shortly.',
  ),
  visitMissed: utility(
    'visit_missed',
    'Hello {{customer_name}}, we called ticket {{ticket}} at {{business}} but could not find you. Please speak to the front desk if you are still here.',
  ),
  visitFeedback: utility(
    'visit_feedback',
    'Hello {{customer_name}}, your visit to {{business}} with ticket {{ticket}} is complete. How was it? Reply with a number from 1 (poor) to 5 (excellent).',
  ),
  receipt: utility(
    'receipt',
    'Hello {{customer_name}}, {{business}} received your payment of {{amount}}. Your reference is {{reference}}. View your receipt here: {{link}} - thank you.',
  ),
  formRequired: utility(
    'form_required',
    'Hello {{customer_name}}, {{business}} needs a few details from you to continue your visit. Please complete the form here: {{link}} - thank you.',
  ),
  paymentRequired: utility(
    'payment_required',
    'Hello {{customer_name}}, a payment is needed to continue your visit at {{business}}. View and pay here: {{link}} - thank you.',
  ),
  waitlistOffer: utility(
    'waitlist_offer',
    'Hello {{customer_name}}, a time you asked {{business}} to watch for is now open: {{date_time}} at {{location}}. Please contact us soon to take it, as it is held for a short time only.',
  ),
  visitUpdate: utility(
    'visit_update',
    'Hello {{customer_name}}, there is an update on your visit or booking with {{business}}. See the details here: {{link}} - thank you.',
  ),
  staffAlert: utility(
    'staff_alert',
    'An alert at {{business}} needs your attention. Please open your dashboard to see the details.',
  ),
  messageWaiting: utility(
    'message_waiting',
    'Hello {{customer_name}}, {{business}} has a message about your visit or booking. Reply to this message to read it.',
  ),
  verificationCode: {
    name: 'qmova_verification_code_v1',
    category: 'AUTHENTICATION',
    body: '',
    params: ['code'],
  } satisfies CatalogueTemplate,
};

export const META_TEMPLATE_CATALOGUE: CatalogueTemplate[] = Object.values(T);

/** Best match first; the first one with every detail present and approved is used. */
const EVENT_TEMPLATES: Record<string, CatalogueTemplate[]> = {
  APPOINTMENT_BOOKED: [T.bookingConfirmedLink, T.bookingConfirmed],
  APPOINTMENT_RESCHEDULED: [T.bookingMovedLink, T.bookingMoved],
  APPOINTMENT_REMINDER_24H: [T.bookingReminderLink, T.bookingReminder],
  APPOINTMENT_REMINDER_2H: [T.bookingReminderLink, T.bookingReminder],
  APPOINTMENT_LATE_NUDGE: [T.bookingLate],
  WALK_IN_CHECKIN: [T.ticketIssued],
  RECEPTIONIST_PHONE_BOOKING: [
    T.bookingConfirmedLink,
    T.bookingConfirmed,
    T.ticketIssued,
  ],
  TICKET_CALLED: [T.ticketCalledRoom, T.ticketCalled],
  VISIT_STARTED: [],
  STAGE_TRANSITION: [],
  DOCTOR_DELAY_CASCADE: [T.visitDelayed],
  CHECKED_IN: [T.checkedIn],
  VISIT_CANCELLED: [T.visitCancelled, T.bookingNotGoingAhead],
  VISIT_MISSED: [T.visitMissed],
  VISIT_COMPLETED_REVIEW: [T.visitFeedback],
  INVOICE_RECEIPT: [T.receipt],
  FORM_REQUIRED: [T.formRequired],
  PAYMENT_REQUIRED: [T.paymentRequired],
  WAITLIST_OFFER: [T.waitlistOffer],
  NEGATIVE_REVIEW: [T.staffAlert],
  STAFF_ALERT: [T.staffAlert],
  VERIFICATION_CODE: [T.verificationCode],
};

export const MESSAGE_WAITING_TEMPLATE = T.messageWaiting;

export function templatesForEvent(eventType?: string): CatalogueTemplate[] {
  if (eventType === 'VERIFICATION_CODE') return [T.verificationCode];
  const specific = (eventType && EVENT_TEMPLATES[eventType]) || [];
  if (specific[0] === T.staffAlert) return specific;
  return [...specific, T.visitUpdate];
}

/** Meta rejects parameters with new lines, tabs or runs of spaces. */
export function cleanTemplateParam(value?: string | null): string {
  return (value || '').replace(/\s+/g, ' ').trim().slice(0, 300);
}

/** Null when a detail the template needs is missing. */
export function buildSendComponents(
  template: CatalogueTemplate,
  params: TemplateParams,
): object[] | null {
  const values = template.params.map((p) => ({
    name: p,
    text: cleanTemplateParam(params[p]),
  }));
  if (values.some((v) => !v.text)) return null;

  if (template.category === 'AUTHENTICATION') {
    const code = { type: 'text', text: values[0].text };
    return [
      { type: 'body', parameters: [code] },
      { type: 'button', sub_type: 'url', index: '0', parameters: [code] },
    ];
  }
  return [
    {
      type: 'body',
      parameters: values.map((v) => ({
        type: 'text',
        parameter_name: v.name,
        text: v.text,
      })),
    },
  ];
}

/** Request body for POST /{WABA_ID}/message_templates. */
export function buildCreatePayload(template: CatalogueTemplate): object {
  if (template.category === 'AUTHENTICATION') {
    return {
      name: template.name,
      language: META_TEMPLATE_LANGUAGE,
      category: template.category,
      components: [
        { type: 'BODY', add_security_recommendation: true },
        {
          type: 'BUTTONS',
          buttons: [{ type: 'OTP', otp_type: 'COPY_CODE', text: 'Copy code' }],
        },
      ],
    };
  }
  return {
    name: template.name,
    language: META_TEMPLATE_LANGUAGE,
    category: template.category,
    parameter_format: 'NAMED',
    components: [
      {
        type: 'BODY',
        text: template.body,
        example: {
          body_text_named_params: template.params.map((p) => ({
            param_name: p,
            example: EXAMPLES[p],
          })),
        },
      },
      ...(template === T.staffAlert
        ? []
        : [{ type: 'FOOTER', text: 'Reply STOP to opt out' }]),
    ],
  };
}

/** Readable copy of what the customer received, for logs and email fallback. */
export function renderTemplate(
  template: CatalogueTemplate,
  params: TemplateParams,
): string {
  return template.body.replace(/\{\{(\w+)\}\}/g, (_, p: TemplateParam) =>
    cleanTemplateParam(params[p]),
  );
}

const CODE_MESSAGE = /\b(code|otp)\b[^\d]{0,40}\b(\d{4,8})\b/i;
const FIRST_LINK = /https?:\/\/[^\s<>"']+/;

/**
 * Callers outside messaging pass finished text only. Work out which template
 * carries the same meaning when free text is not allowed.
 */
export function classifyText(body: string): {
  eventType?: string;
  params: TemplateParams;
} {
  const code = body.match(CODE_MESSAGE)?.[2];
  if (code) return { eventType: 'VERIFICATION_CODE', params: { code } };
  const link = body.match(FIRST_LINK)?.[0].replace(/[.,)*_]+$/, '');
  return { params: link ? { link } : {} };
}
