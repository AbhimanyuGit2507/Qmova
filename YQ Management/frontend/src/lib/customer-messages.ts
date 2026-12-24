/** The messages customers can get, with their suggested wording. */

export type LifecycleCategoryId = 'BOOKINGS' | 'QUEUE' | 'FORMS_BILLING' | 'CLOSURE_FEEDBACK';

export interface LifecycleMessageDef {
  id: string;
  /** Canonical backend NotificationEventType key */
  templateKey: string;
  /** Older UI/template keys for backward-compatible reading */
  aliases?: string[];
  category: LifecycleCategoryId;
  title: string;
  description: string;
  unifiedBody: string;
  whatsappBody: string;
  emailSubject: string;
  emailBody: string;
  pushTitle: string;
  pushBody: string;
  recommendedVars: string[];
  /** Whether email attaches .ics calendar invite at runtime */
  hasCalendarInvite?: boolean;
}

export const LIFECYCLE_CATEGORIES: Array<{
  id: LifecycleCategoryId;
  label: string;
  description: string;
}> = [
  {
    id: 'BOOKINGS',
    label: 'Bookings and reminders',
    description: 'Before the customer arrives.',
  },
  {
    id: 'QUEUE',
    label: 'During the visit',
    description: 'From the ticket to the last stage.',
  },
  {
    id: 'FORMS_BILLING',
    label: 'Forms and payments',
    description: 'What the customer must fill in or pay.',
  },
  {
    id: 'CLOSURE_FEEDBACK',
    label: 'After the visit',
    description: 'Missed visits, thank you and rating.',
  },
];

export const LIFECYCLE_MESSAGE_DEFS: LifecycleMessageDef[] = [
  {
    id: 'booking-confirmed',
    templateKey: 'APPOINTMENT_BOOKED',
    aliases: ['APPOINTMENT_CONFIRMED', 'appointment_created'],
    category: 'BOOKINGS',
    title: 'Booking confirmed',
    description: 'When a booking is made, online or by your team. The email has a calendar invite.',
    unifiedBody:
      'Hi {{customerName}}, your appointment for {{serviceName}} at {{venueName}} is confirmed for {{dateTime}}.\n\nTrack your live status or manage your booking here:\n{{trackingUrl}}',
    whatsappBody:
      'Hi {{customerName}}, your appointment for *{{serviceName}}* at *{{venueName}}* is confirmed for *{{dateTime}}*.\n\nTrack live arrival times or check in:\n{{trackingUrl}}',
    emailSubject: 'Confirmed: {{serviceName}} on {{dateTime}} — {{venueName}}',
    emailBody:
      'Hi {{customerName}},\n\nYour upcoming booking for {{serviceName}} with {{staffName}} is confirmed for {{dateTime}} at {{venueName}}.\n\nA calendar invite (.ics) is attached. Use your live status link to check in on arrival or reschedule anytime.',
    pushTitle: 'Appointment Confirmed: {{serviceName}}',
    pushBody: 'Scheduled for {{dateTime}} at {{venueName}}.',
    recommendedVars: ['{{customerName}}', '{{serviceName}}', '{{venueName}}', '{{dateTime}}', '{{staffName}}', '{{trackingUrl}}'],
    hasCalendarInvite: true,
  },
  {
    id: 'reminder-24h',
    templateKey: 'APPOINTMENT_REMINDER_24H',
    aliases: ['appointment_reminder'],
    category: 'BOOKINGS',
    title: 'Reminder the day before',
    description: 'About 24 hours before, with links to confirm or move the booking.',
    unifiedBody:
      'Reminder: Hi {{customerName}}, your {{serviceName}} appointment at {{venueName}} is tomorrow at {{dateTime}}.\n\nConfirm arrival or reschedule:\n{{trackingUrl}}',
    whatsappBody:
      'Hi {{customerName}}, this is a reminder for your *{{serviceName}}* appointment tomorrow at *{{dateTime}}* ({{venueName}}).\n\nTap to confirm your arrival or reschedule:\n{{trackingUrl}}',
    emailSubject: 'Reminder: {{serviceName}} tomorrow at {{dateTime}}',
    emailBody:
      'Hi {{customerName}},\n\nThis is a friendly reminder for your {{serviceName}} appointment tomorrow at {{dateTime}} at {{venueName}}.\n\nPlease confirm your attendance or reschedule in advance if plans change.',
    pushTitle: 'Visit Tomorrow at {{dateTime}}',
    pushBody: '{{serviceName}} with {{staffName}} at {{venueName}}.',
    recommendedVars: ['{{customerName}}', '{{serviceName}}', '{{venueName}}', '{{dateTime}}', '{{staffName}}', '{{trackingUrl}}'],
  },
  {
    id: 'reminder-2h',
    templateKey: 'APPOINTMENT_REMINDER_2H',
    aliases: [],
    category: 'BOOKINGS',
    title: 'Reminder 2 hours before',
    description: 'Not sent during quiet hours.',
    unifiedBody:
      'Hi {{customerName}}, your {{serviceName}} appointment at {{venueName}} starts soon ({{dateTime}}).\n\nTap when you arrive to check in:\n{{trackingUrl}}',
    whatsappBody:
      'Hi {{customerName}}, your appointment for *{{serviceName}}* is coming up at *{{dateTime}}* ({{venueName}}).\n\nTap when you arrive to check in:\n{{trackingUrl}}',
    emailSubject: 'Starting Soon: {{serviceName}} at {{dateTime}}',
    emailBody:
      'Hi {{customerName}},\n\nYour {{serviceName}} appointment at {{venueName}} starts at {{dateTime}}. Tap your live tracker link as soon as you arrive to check in.',
    pushTitle: 'Appointment Soon · {{dateTime}}',
    pushBody: 'Tap to check in once you reach {{venueName}}.',
    recommendedVars: ['{{customerName}}', '{{serviceName}}', '{{venueName}}', '{{dateTime}}', '{{trackingUrl}}'],
  },
  {
    id: 'booking-rescheduled',
    templateKey: 'APPOINTMENT_RESCHEDULED',
    aliases: [],
    category: 'BOOKINGS',
    title: 'Booking moved',
    description: 'When your team or the customer moves a booking to another time.',
    unifiedBody:
      'Hi {{customerName}}, your {{serviceName}} appointment at {{venueName}} has been rescheduled to {{dateTime}}.\n\nView your updated ticket:\n{{trackingUrl}}',
    whatsappBody:
      '📅 *Appointment Rescheduled*\n\nHi {{customerName}}, your *{{serviceName}}* booking at *{{venueName}}* has moved to *{{dateTime}}*.\n\nTrack or manage here:\n{{trackingUrl}}',
    emailSubject: 'Updated Time: {{serviceName}} moved to {{dateTime}}',
    emailBody:
      'Hi {{customerName}},\n\nYour booking for {{serviceName}} at {{venueName}} has been updated to {{dateTime}}. Please arrive a few minutes early.',
    pushTitle: 'Booking Moved to {{dateTime}}',
    pushBody: '{{serviceName}} at {{venueName}} has a new time.',
    recommendedVars: ['{{customerName}}', '{{serviceName}}', '{{venueName}}', '{{dateTime}}', '{{trackingUrl}}'],
  },
  {
    id: 'late-nudge',
    templateKey: 'APPOINTMENT_LATE_NUDGE',
    aliases: [],
    category: 'BOOKINGS',
    title: 'Customer is late',
    description: '10 minutes after the start time if the customer has not checked in.',
    unifiedBody:
      'Hi {{customerName}}, your {{serviceName}} slot at {{venueName}} started ~10 mins ago. If you are on your way or here, please check in or notify the desk:\n{{trackingUrl}}',
    whatsappBody:
      '⏰ Hi {{customerName}}, your *{{serviceName}}* appointment at *{{venueName}}* started ~10 mins ago.\n\nTap *Check In* if you have arrived, or let the team know you are running late:\n{{trackingUrl}}',
    emailSubject: 'Are you on your way? {{serviceName}} at {{venueName}}',
    emailBody:
      'Hi {{customerName}},\n\nYour scheduled slot for {{serviceName}} started a few minutes ago. Please tap Check In on your live ticket or let the team know if you are running late before your slot expires.',
    pushTitle: 'Running late for {{serviceName}}?',
    pushBody: 'Tap Check In or let the desk know your ETA.',
    recommendedVars: ['{{customerName}}', '{{serviceName}}', '{{venueName}}', '{{trackingUrl}}'],
  },
  {
    id: 'walkin-ticket',
    templateKey: 'WALK_IN_CHECKIN',
    aliases: ['TICKET_INTAKE', 'queue_joined'],
    category: 'QUEUE',
    title: 'Ticket for a walk-in',
    description: 'When someone joins the line, with a link to follow it on their phone.',
    unifiedBody:
      'Hi {{customerName}}, your ticket is {{ticketNumber}} for {{serviceName}} at {{venueName}} (#{{queuePosition}} in line, ~{{etaMinutes}}m wait).\n\nLive tracker:\n{{trackingUrl}}',
    whatsappBody:
      '🎫 *Ticket {{ticketNumber}} Issued*\n\nHi {{customerName}}, you are *#{{queuePosition}}* in line for *{{serviceName}}* at {{venueName}} (Est. wait: *{{etaMinutes}} mins*).\n\nTrack your turn live:\n{{trackingUrl}}',
    emailSubject: 'Your Queue Ticket: {{ticketNumber}} — {{venueName}}',
    emailBody:
      'Hi {{customerName}},\n\nYour walk-in ticket {{ticketNumber}} for {{serviceName}} is active.\nQueue Position: #{{queuePosition}}\nEstimated Wait: {{etaMinutes}} minutes.',
    pushTitle: 'Ticket {{ticketNumber}} · #{{queuePosition}} in line',
    pushBody: 'Est. wait {{etaMinutes}}m for {{serviceName}}.',
    recommendedVars: ['{{customerName}}', '{{ticketNumber}}', '{{serviceName}}', '{{venueName}}', '{{queuePosition}}', '{{etaMinutes}}', '{{trackingUrl}}'],
  },
  {
    id: 'ticket-called',
    templateKey: 'TICKET_CALLED',
    aliases: ['TICKET_CALLED_URGENT', 'visit_called', 'now_serving'],
    category: 'QUEUE',
    title: 'Your turn',
    description: 'When your team calls the customer.',
    unifiedBody:
      'Ticket {{ticketNumber}} — It is your turn! Please proceed to {{roomName}} for {{serviceName}} with {{staffName}}.',
    whatsappBody:
      '🚨 *Ticket {{ticketNumber}} — It is Your Turn!*\n\nHi {{customerName}}, please proceed to *{{roomName}}* for *{{serviceName}}* ({{staffName}}).\n\nView directions:\n{{trackingUrl}}',
    emailSubject: 'Your Turn Now: Proceed to {{roomName}} ({{ticketNumber}})',
    emailBody:
      'Hi {{customerName}},\n\nYour ticket {{ticketNumber}} has been called! Please proceed directly to {{roomName}} for {{serviceName}}.',
    pushTitle: 'It is Your Turn Now!',
    pushBody: 'Proceed to {{roomName}} · Ticket {{ticketNumber}}.',
    recommendedVars: ['{{customerName}}', '{{ticketNumber}}', '{{roomName}}', '{{staffName}}', '{{serviceName}}', '{{trackingUrl}}'],
  },
  {
    id: 'delay-alert',
    templateKey: 'DOCTOR_DELAY_CASCADE',
    aliases: ['SCHEDULE_DELAY', 'delay'],
    category: 'QUEUE',
    title: 'Running late',
    description: 'When the visits before this customer take longer than planned.',
    unifiedBody:
      'Hi {{customerName}}, your {{serviceName}} visit is running ~{{delayMinutes}} mins behind schedule. Revised estimate: {{revisedTime}}.\n\nTrack live updates:\n{{trackingUrl}}',
    whatsappBody:
      '⏱️ *Schedule Update*\n\nHi {{customerName}}, we are running *{{delayMinutes}} minutes* behind schedule. Your revised estimated time is *{{revisedTime}}*.\n\nTrack live updates:\n{{trackingUrl}}',
    emailSubject: 'Schedule Update: ~{{delayMinutes}} Min Delay Notice',
    emailBody:
      'Hi {{customerName}},\n\nYour visit for {{serviceName}} has been delayed by approximately {{delayMinutes}} minutes. Your revised estimated start time is {{revisedTime}}.',
    pushTitle: 'Schedule Delay (+{{delayMinutes}}m)',
    pushBody: 'Revised estimate: {{revisedTime}}.',
    recommendedVars: ['{{customerName}}', '{{serviceName}}', '{{delayMinutes}}', '{{revisedTime}}', '{{staffName}}', '{{trackingUrl}}'],
  },
  {
    id: 'stage-transition',
    templateKey: 'STAGE_TRANSITION',
    aliases: ['VISIT_STARTED'],
    category: 'QUEUE',
    title: 'Next stage',
    description: 'When a visit moves to its next stage. A stage can have its own message in the journey builder.',
    unifiedBody:
      'Hi {{customerName}}, your visit ({{ticketNumber}}) has moved to stage: {{stepName}} at {{venueName}}.\n\n{{trackingUrl}}',
    whatsappBody:
      '🟢 *Stage Update — {{ticketNumber}}*\n\nHi {{customerName}}, your visit for *{{serviceName}}* is now at *{{stepName}}* ({{venueName}}).\n\nTrack progress:\n{{trackingUrl}}',
    emailSubject: 'Visit Progress: {{stepName}} — {{ticketNumber}}',
    emailBody:
      'Hi {{customerName}},\n\nYour ticket {{ticketNumber}} has progressed to {{stepName}} at {{venueName}}.',
    pushTitle: 'Stage: {{stepName}}',
    pushBody: 'Ticket {{ticketNumber}} updated at {{venueName}}.',
    recommendedVars: ['{{customerName}}', '{{ticketNumber}}', '{{stepName}}', '{{serviceName}}', '{{venueName}}', '{{trackingUrl}}'],
  },
  {
    id: 'form-required',
    templateKey: 'FORM_REQUIRED',
    aliases: [],
    category: 'FORMS_BILLING',
    title: 'Form to fill in',
    description: 'When a stage needs a form from the customer.',
    unifiedBody:
      'Hi {{customerName}}, please fill out a quick form for {{stepName}} ({{ticketNumber}}) so we can keep your visit moving:\n{{trackingUrl}}',
    whatsappBody:
      '📝 *Action Required — {{ticketNumber}}*\n\nHi {{customerName}}, please complete the *{{stepName}}* form on your phone:\n{{trackingUrl}}',
    emailSubject: 'Please Complete Form: {{stepName}} ({{ticketNumber}})',
    emailBody:
      'Hi {{customerName}},\n\nYour stage {{stepName}} requires a quick form before proceeding. Open your live tracker link below to submit it.',
    pushTitle: 'Form Needed: {{stepName}}',
    pushBody: 'Tap to complete your intake form now.',
    recommendedVars: ['{{customerName}}', '{{ticketNumber}}', '{{stepName}}', '{{trackingUrl}}'],
  },
  {
    id: 'payment-required',
    templateKey: 'PAYMENT_REQUIRED',
    aliases: [],
    category: 'FORMS_BILLING',
    title: 'Payment needed',
    description: 'When a stage asks the customer to pay, online or at the counter.',
    unifiedBody:
      'Hi {{customerName}}, payment is ready for {{serviceName}} ({{ticketNumber}}). Complete securely online or at the counter:\n{{trackingUrl}}',
    whatsappBody:
      '💳 *Payment Required — {{ticketNumber}}*\n\nHi {{customerName}}, please settle your payment for *{{serviceName}}* to continue:\n{{trackingUrl}}',
    emailSubject: 'Payment Due for {{serviceName}} ({{ticketNumber}})',
    emailBody:
      'Hi {{customerName}},\n\nA payment step is pending for your visit ({{ticketNumber}}). Use the secure button below to pay online or pay at reception.',
    pushTitle: 'Payment Step Ready · {{ticketNumber}}',
    pushBody: 'Tap to pay online or settle at the counter.',
    recommendedVars: ['{{customerName}}', '{{ticketNumber}}', '{{serviceName}}', '{{stepName}}', '{{trackingUrl}}'],
  },
  {
    id: 'invoice-receipt',
    templateKey: 'INVOICE_RECEIPT',
    aliases: [],
    category: 'FORMS_BILLING',
    title: 'Receipt',
    description: 'When a payment is recorded.',
    unifiedBody:
      'Receipt from {{venueName}}: Thank you {{customerName}}! Payment of {{amountPaid}} for {{serviceName}} ({{ticketNumber}}) is confirmed.\n\nView details:\n{{trackingUrl}}',
    whatsappBody:
      '🧾 *Payment Receipt — {{venueName}}*\n\nThank you *{{customerName}}*! Your payment of *{{amountPaid}}* for *{{serviceName}}* ({{ticketNumber}}) has been recorded.\n\nView tracker & details:\n{{trackingUrl}}',
    emailSubject: 'Payment Receipt ({{amountPaid}}) — {{venueName}}',
    emailBody:
      'Hi {{customerName}},\n\nThank you for your payment of {{amountPaid}} for {{serviceName}} at {{venueName}} (Ticket: {{ticketNumber}}).\n\nYou can view and download your invoice anytime via your ticket link.',
    pushTitle: 'Receipt: {{amountPaid}} Paid',
    pushBody: 'Thank you for visiting {{venueName}}.',
    recommendedVars: ['{{customerName}}', '{{amountPaid}}', '{{serviceName}}', '{{ticketNumber}}', '{{venueName}}', '{{trackingUrl}}'],
  },
  {
    id: 'cancelled-noshow',
    templateKey: 'VISIT_MISSED',
    aliases: ['VISIT_CANCELLED', 'visit_missed', 'visit_cancelled'],
    category: 'CLOSURE_FEEDBACK',
    title: 'Cancelled or missed',
    description: 'When a visit is cancelled, or the customer did not come.',
    unifiedBody:
      'Hi {{customerName}}, your {{serviceName}} visit ({{ticketNumber}}) at {{venueName}} has been closed / missed.\n\nBook a new time:\n{{trackingUrl}}',
    whatsappBody:
      '⚠️ *Booking / Turn Closed*\n\nHi {{customerName}}, your visit *{{ticketNumber}}* for *{{serviceName}}* at {{venueName}} was marked missed/closed. Tap below to view details or book a fresh slot:\n{{trackingUrl}}',
    emailSubject: 'Visit Update: {{serviceName}} ({{ticketNumber}}) Closed',
    emailBody:
      'Hi {{customerName}},\n\nYour visit {{ticketNumber}} for {{serviceName}} at {{venueName}} is no longer active. If you still need assistance, please book a new slot or contact reception.',
    pushTitle: 'Visit Closed · {{ticketNumber}}',
    pushBody: 'Tap to rebook at {{venueName}}.',
    recommendedVars: ['{{customerName}}', '{{ticketNumber}}', '{{serviceName}}', '{{venueName}}', '{{trackingUrl}}'],
  },
  {
    id: 'follow-up-review',
    templateKey: 'VISIT_COMPLETED_REVIEW',
    aliases: ['visit_completed', 'feedback'],
    category: 'CLOSURE_FEEDBACK',
    title: 'Thank you and rating',
    description: 'After the visit, asks for 1 to 5 stars.',
    unifiedBody:
      'Thank you for visiting {{venueName}}, {{customerName}}! How was your {{serviceName}} visit? Tap below to rate 1–5★:\n{{trackingUrl}}',
    whatsappBody:
      '⭐ *How was your visit at {{venueName}}?*\n\nThank you {{customerName}} for visiting us for *{{serviceName}}*. Reply 1–5 or tap below to leave quick feedback:\n{{trackingUrl}}',
    emailSubject: 'How was your {{serviceName}} visit at {{venueName}}?',
    emailBody:
      'Hi {{customerName}},\n\nThank you for visiting {{venueName}} for {{serviceName}} with {{staffName}}! Your feedback takes 10 seconds and helps us improve.',
    pushTitle: 'Rate your visit at {{venueName}}',
    pushBody: 'Tap to leave a quick 1–5 star rating.',
    recommendedVars: ['{{customerName}}', '{{serviceName}}', '{{venueName}}', '{{staffName}}', '{{trackingUrl}}'],
  },
];

/** The details a message can fill in by itself, in plain words. */
export const MESSAGE_DETAILS: Record<string, string> = {
  '{{customerName}}': 'Customer name',
  '{{ticketNumber}}': 'Ticket number',
  '{{serviceName}}': 'Service',
  '{{venueName}}': 'Branch',
  '{{dateTime}}': 'Date and time',
  '{{roomName}}': 'Room or counter',
  '{{staffName}}': 'Team member',
  '{{queuePosition}}': 'Place in line',
  '{{etaMinutes}}': 'Minutes to wait',
  '{{trackingUrl}}': 'Ticket link',
  '{{delayMinutes}}': 'Minutes late',
  '{{revisedTime}}': 'New time',
  '{{amountPaid}}': 'Amount paid',
  '{{stepName}}': 'Stage',
};
