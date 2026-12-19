/**
 * Customer message switches, 14-event unified lifecycle catalog, and the
 * 16-event channel matrix behind them.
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

export type LifecycleCategoryId = 'BOOKINGS' | 'QUEUE' | 'FORMS_BILLING' | 'CLOSURE_FEEDBACK';

export interface LifecycleMessageDef {
  id: string;
  /** Canonical backend NotificationEventType key */
  templateKey: string;
  /** Older UI/template keys for backward-compatible reading */
  aliases?: string[];
  /** Corresponding OP_XX row in Communication Matrix */
  matrixOpId: string;
  category: LifecycleCategoryId;
  title: string;
  description: string;
  unifiedBody: string;
  whatsappBody: string;
  emailSubject: string;
  emailBody: string;
  pushTitle: string;
  pushBody: string;
  pwaBanner: string;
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
    label: 'Bookings & Reminders',
    description: 'Confirmations, calendar invites, reminders, reschedules, and late arrival nudges.',
  },
  {
    id: 'QUEUE',
    label: 'Queue & Turn Alerts',
    description: 'Walk-in tickets, active turn calls, delays, and journey stage updates.',
  },
  {
    id: 'FORMS_BILLING',
    label: 'Forms, Payments & Invoices',
    description: 'Pre-intake forms, payment links, and automatic paid receipts / tax invoices.',
  },
  {
    id: 'CLOSURE_FEEDBACK',
    label: 'Cancellations, No-Show & Feedback',
    description: 'Missed/cancelled booking alerts and post-visit star-rating follow-ups.',
  },
];

export const LIFECYCLE_MESSAGE_DEFS: LifecycleMessageDef[] = [
  {
    id: 'booking-confirmed',
    templateKey: 'APPOINTMENT_BOOKED',
    aliases: ['APPOINTMENT_CONFIRMED', 'appointment_created'],
    matrixOpId: 'OP_01',
    category: 'BOOKINGS',
    title: 'Booking Confirmed',
    description: 'Sent when an appointment is booked online or scheduled by staff (with .ics calendar invite).',
    unifiedBody:
      'Hi {{patientName}}, your appointment for {{serviceName}} at {{venueName}} is confirmed for {{dateTime}}.\n\nTrack your live status or manage your booking here:\n{{trackingUrl}}',
    whatsappBody:
      'Hi {{patientName}}, your appointment for *{{serviceName}}* at *{{venueName}}* is confirmed for *{{dateTime}}*.\n\nTrack live arrival times or check in:\n{{trackingUrl}}',
    emailSubject: 'Confirmed: {{serviceName}} on {{dateTime}} — {{venueName}}',
    emailBody:
      'Hi {{patientName}},\n\nYour upcoming booking for {{serviceName}} with {{staffName}} is confirmed for {{dateTime}} at {{venueName}}.\n\nA calendar invite (.ics) is attached. Use your live status link to check in on arrival or reschedule anytime.',
    pushTitle: 'Appointment Confirmed: {{serviceName}}',
    pushBody: 'Scheduled for {{dateTime}} at {{venueName}}.',
    pwaBanner: 'Appointment confirmed for {{dateTime}}.',
    recommendedVars: ['{{patientName}}', '{{serviceName}}', '{{venueName}}', '{{dateTime}}', '{{staffName}}', '{{trackingUrl}}'],
    hasCalendarInvite: true,
  },
  {
    id: 'reminder-24h',
    templateKey: 'APPOINTMENT_REMINDER_24H',
    aliases: ['appointment_reminder'],
    matrixOpId: 'OP_03',
    category: 'BOOKINGS',
    title: '24-Hour Reminder',
    description: 'Sent ~24 hours before the slot with 1-click Confirm Arrival and Reschedule links.',
    unifiedBody:
      'Reminder: Hi {{patientName}}, your {{serviceName}} appointment at {{venueName}} is tomorrow at {{dateTime}}.\n\nConfirm arrival or reschedule:\n{{trackingUrl}}',
    whatsappBody:
      'Hi {{patientName}}, this is a reminder for your *{{serviceName}}* appointment tomorrow at *{{dateTime}}* ({{venueName}}).\n\nTap to confirm your arrival or reschedule:\n{{trackingUrl}}',
    emailSubject: 'Reminder: {{serviceName}} tomorrow at {{dateTime}}',
    emailBody:
      'Hi {{patientName}},\n\nThis is a friendly reminder for your {{serviceName}} appointment tomorrow at {{dateTime}} at {{venueName}}.\n\nPlease confirm your attendance or reschedule in advance if plans change.',
    pushTitle: 'Visit Tomorrow at {{dateTime}}',
    pushBody: '{{serviceName}} with {{staffName}} at {{venueName}}.',
    pwaBanner: 'Reminder: Appointment scheduled tomorrow at {{dateTime}}.',
    recommendedVars: ['{{patientName}}', '{{serviceName}}', '{{venueName}}', '{{dateTime}}', '{{staffName}}', '{{trackingUrl}}'],
  },
  {
    id: 'reminder-2h',
    templateKey: 'APPOINTMENT_REMINDER_2H',
    aliases: [],
    matrixOpId: 'OP_04',
    category: 'BOOKINGS',
    title: '2-Hour Pre-Visit Reminder',
    description: 'Sent ~2 hours before check-in time. Respects branch quiet hours automatically.',
    unifiedBody:
      'Hi {{patientName}}, your {{serviceName}} appointment at {{venueName}} starts soon ({{dateTime}}).\n\nTap when you arrive to check in:\n{{trackingUrl}}',
    whatsappBody:
      'Hi {{patientName}}, your appointment for *{{serviceName}}* is coming up at *{{dateTime}}* ({{venueName}}).\n\nTap when you arrive to check in:\n{{trackingUrl}}',
    emailSubject: 'Starting Soon: {{serviceName}} at {{dateTime}}',
    emailBody:
      'Hi {{patientName}},\n\nYour {{serviceName}} appointment at {{venueName}} starts at {{dateTime}}. Tap your live tracker link as soon as you arrive to check in.',
    pushTitle: 'Appointment Soon · {{dateTime}}',
    pushBody: 'Tap to check in once you reach {{venueName}}.',
    pwaBanner: 'Starting soon ({{dateTime}}) — Tap Check In on arrival.',
    recommendedVars: ['{{patientName}}', '{{serviceName}}', '{{venueName}}', '{{dateTime}}', '{{trackingUrl}}'],
  },
  {
    id: 'booking-rescheduled',
    templateKey: 'APPOINTMENT_RESCHEDULED',
    aliases: [],
    matrixOpId: 'OP_01',
    category: 'BOOKINGS',
    title: 'Booking Rescheduled',
    description: 'Sent when either staff or the customer moves a booking to a new time slot.',
    unifiedBody:
      'Hi {{patientName}}, your {{serviceName}} appointment at {{venueName}} has been rescheduled to {{dateTime}}.\n\nView your updated ticket:\n{{trackingUrl}}',
    whatsappBody:
      '📅 *Appointment Rescheduled*\n\nHi {{patientName}}, your *{{serviceName}}* booking at *{{venueName}}* has moved to *{{dateTime}}*.\n\nTrack or manage here:\n{{trackingUrl}}',
    emailSubject: 'Updated Time: {{serviceName}} moved to {{dateTime}}',
    emailBody:
      'Hi {{patientName}},\n\nYour booking for {{serviceName}} at {{venueName}} has been updated to {{dateTime}}. Please arrive a few minutes early.',
    pushTitle: 'Booking Moved to {{dateTime}}',
    pushBody: '{{serviceName}} at {{venueName}} has a new time.',
    pwaBanner: 'Booking updated to {{dateTime}}.',
    recommendedVars: ['{{patientName}}', '{{serviceName}}', '{{venueName}}', '{{dateTime}}', '{{trackingUrl}}'],
  },
  {
    id: 'late-nudge',
    templateKey: 'APPOINTMENT_LATE_NUDGE',
    aliases: [],
    matrixOpId: 'OP_04',
    category: 'BOOKINGS',
    title: '10-Min Overdue Check-In Nudge',
    description: 'Gentle nudge 10m after slot start if unarrived, letting them tap Check In, Running Late, or Reschedule.',
    unifiedBody:
      'Hi {{patientName}}, your {{serviceName}} slot at {{venueName}} started ~10 mins ago. If you are on your way or here, please check in or notify the desk:\n{{trackingUrl}}',
    whatsappBody:
      '⏰ Hi {{patientName}}, your *{{serviceName}}* appointment at *{{venueName}}* started ~10 mins ago.\n\nTap *Check In* if you have arrived, or let the team know you are running late:\n{{trackingUrl}}',
    emailSubject: 'Are you on your way? {{serviceName}} at {{venueName}}',
    emailBody:
      'Hi {{patientName}},\n\nYour scheduled slot for {{serviceName}} started a few minutes ago. Please tap Check In on your live ticket or let the team know if you are running late before your slot expires.',
    pushTitle: 'Running late for {{serviceName}}?',
    pushBody: 'Tap Check In or let the desk know your ETA.',
    pwaBanner: 'Slot passed — Tap Check In if you are here, or let us know.',
    recommendedVars: ['{{patientName}}', '{{serviceName}}', '{{venueName}}', '{{trackingUrl}}'],
  },
  {
    id: 'walkin-ticket',
    templateKey: 'WALK_IN_CHECKIN',
    aliases: ['TICKET_INTAKE', 'queue_joined'],
    matrixOpId: 'OP_06',
    category: 'QUEUE',
    title: 'Walk-in Ticket Issued',
    description: 'Digital pass + live queue position sent when someone checks in or scans a branch QR.',
    unifiedBody:
      'Hi {{patientName}}, your ticket is {{ticketNumber}} for {{serviceName}} at {{venueName}} (#{{queuePosition}} in line, ~{{etaMinutes}}m wait).\n\nLive tracker:\n{{trackingUrl}}',
    whatsappBody:
      '🎫 *Ticket {{ticketNumber}} Issued*\n\nHi {{patientName}}, you are *#{{queuePosition}}* in line for *{{serviceName}}* at {{venueName}} (Est. wait: *{{etaMinutes}} mins*).\n\nTrack your turn live:\n{{trackingUrl}}',
    emailSubject: 'Your Queue Ticket: {{ticketNumber}} — {{venueName}}',
    emailBody:
      'Hi {{patientName}},\n\nYour walk-in ticket {{ticketNumber}} for {{serviceName}} is active.\nQueue Position: #{{queuePosition}}\nEstimated Wait: {{etaMinutes}} minutes.',
    pushTitle: 'Ticket {{ticketNumber}} · #{{queuePosition}} in line',
    pushBody: 'Est. wait {{etaMinutes}}m for {{serviceName}}.',
    pwaBanner: 'Ticket {{ticketNumber}} active — Position #{{queuePosition}}',
    recommendedVars: ['{{patientName}}', '{{ticketNumber}}', '{{serviceName}}', '{{venueName}}', '{{queuePosition}}', '{{etaMinutes}}', '{{trackingUrl}}'],
  },
  {
    id: 'ticket-called',
    templateKey: 'TICKET_CALLED',
    aliases: ['TICKET_CALLED_URGENT', 'visit_called', 'now_serving'],
    matrixOpId: 'OP_11',
    category: 'QUEUE',
    title: 'Your Turn Called ("Now Serving")',
    description: 'Urgent turn alert. Smart Cost Saver skips WhatsApp automatically if the customer already has their live ticket open.',
    unifiedBody:
      'Ticket {{ticketNumber}} — It is your turn! Please proceed to {{roomName}} for {{serviceName}} with {{staffName}}.',
    whatsappBody:
      '🚨 *Ticket {{ticketNumber}} — It is Your Turn!*\n\nHi {{patientName}}, please proceed to *{{roomName}}* for *{{serviceName}}* ({{staffName}}).\n\nView directions:\n{{trackingUrl}}',
    emailSubject: 'Your Turn Now: Proceed to {{roomName}} ({{ticketNumber}})',
    emailBody:
      'Hi {{patientName}},\n\nYour ticket {{ticketNumber}} has been called! Please proceed directly to {{roomName}} for {{serviceName}}.',
    pushTitle: 'It is Your Turn Now!',
    pushBody: 'Proceed to {{roomName}} · Ticket {{ticketNumber}}.',
    pwaBanner: 'YOUR TURN: Proceed to {{roomName}} now!',
    recommendedVars: ['{{patientName}}', '{{ticketNumber}}', '{{roomName}}', '{{staffName}}', '{{serviceName}}', '{{trackingUrl}}'],
  },
  {
    id: 'delay-alert',
    templateKey: 'DOCTOR_DELAY_CASCADE',
    aliases: ['SCHEDULE_DELAY', 'delay'],
    matrixOpId: 'OP_05',
    category: 'QUEUE',
    title: 'Schedule Delay Alert',
    description: 'Notifies downstream customers when a practitioner or queue falls behind schedule.',
    unifiedBody:
      'Hi {{patientName}}, your {{serviceName}} visit is running ~{{delayMinutes}} mins behind schedule. Revised estimate: {{revisedTime}}.\n\nTrack live updates:\n{{trackingUrl}}',
    whatsappBody:
      '⏱️ *Schedule Update*\n\nHi {{patientName}}, we are running *{{delayMinutes}} minutes* behind schedule. Your revised estimated time is *{{revisedTime}}*.\n\nTrack live updates:\n{{trackingUrl}}',
    emailSubject: 'Schedule Update: ~{{delayMinutes}} Min Delay Notice',
    emailBody:
      'Hi {{patientName}},\n\nYour visit for {{serviceName}} has been delayed by approximately {{delayMinutes}} minutes. Your revised estimated start time is {{revisedTime}}.',
    pushTitle: 'Schedule Delay (+{{delayMinutes}}m)',
    pushBody: 'Revised estimate: {{revisedTime}}.',
    pwaBanner: 'Delay notice: running +{{delayMinutes}} mins ({{revisedTime}}).',
    recommendedVars: ['{{patientName}}', '{{serviceName}}', '{{delayMinutes}}', '{{revisedTime}}', '{{staffName}}', '{{trackingUrl}}'],
  },
  {
    id: 'stage-transition',
    templateKey: 'STAGE_TRANSITION',
    aliases: ['VISIT_STARTED'],
    matrixOpId: 'OP_08',
    category: 'QUEUE',
    title: 'Journey Stage Progress',
    description: 'Default copy when moving between multi-stage workflow steps (unless overridden in Flow Builder).',
    unifiedBody:
      'Hi {{patientName}}, your visit ({{ticketNumber}}) has moved to stage: {{stepName}} at {{venueName}}.\n\n{{trackingUrl}}',
    whatsappBody:
      '🟢 *Stage Update — {{ticketNumber}}*\n\nHi {{patientName}}, your visit for *{{serviceName}}* is now at *{{stepName}}* ({{venueName}}).\n\nTrack progress:\n{{trackingUrl}}',
    emailSubject: 'Visit Progress: {{stepName}} — {{ticketNumber}}',
    emailBody:
      'Hi {{patientName}},\n\nYour ticket {{ticketNumber}} has progressed to {{stepName}} at {{venueName}}.',
    pushTitle: 'Stage: {{stepName}}',
    pushBody: 'Ticket {{ticketNumber}} updated at {{venueName}}.',
    pwaBanner: 'Now at stage: {{stepName}}',
    recommendedVars: ['{{patientName}}', '{{ticketNumber}}', '{{stepName}}', '{{serviceName}}', '{{venueName}}', '{{trackingUrl}}'],
  },
  {
    id: 'form-required',
    templateKey: 'FORM_REQUIRED',
    aliases: [],
    matrixOpId: 'OP_09',
    category: 'FORMS_BILLING',
    title: 'Pre-Intake Form Request',
    description: 'Sent when a journey stage asks the customer to complete an intake or consent form.',
    unifiedBody:
      'Hi {{patientName}}, please fill out a quick form for {{stepName}} ({{ticketNumber}}) so we can keep your visit moving:\n{{trackingUrl}}',
    whatsappBody:
      '📝 *Action Required — {{ticketNumber}}*\n\nHi {{patientName}}, please complete the *{{stepName}}* form on your phone:\n{{trackingUrl}}',
    emailSubject: 'Please Complete Form: {{stepName}} ({{ticketNumber}})',
    emailBody:
      'Hi {{patientName}},\n\nYour stage {{stepName}} requires a quick form before proceeding. Open your live tracker link below to submit it.',
    pushTitle: 'Form Needed: {{stepName}}',
    pushBody: 'Tap to complete your intake form now.',
    pwaBanner: 'Please complete your form for {{stepName}}.',
    recommendedVars: ['{{patientName}}', '{{ticketNumber}}', '{{stepName}}', '{{trackingUrl}}'],
  },
  {
    id: 'payment-required',
    templateKey: 'PAYMENT_REQUIRED',
    aliases: [],
    matrixOpId: 'OP_10',
    category: 'FORMS_BILLING',
    title: 'Payment Due Link',
    description: 'Prompts customer with an online checkout link or counter payment request during a billing stage.',
    unifiedBody:
      'Hi {{patientName}}, payment is ready for {{serviceName}} ({{ticketNumber}}). Complete securely online or at the counter:\n{{trackingUrl}}',
    whatsappBody:
      '💳 *Payment Required — {{ticketNumber}}*\n\nHi {{patientName}}, please settle your payment for *{{serviceName}}* to continue:\n{{trackingUrl}}',
    emailSubject: 'Payment Due for {{serviceName}} ({{ticketNumber}})',
    emailBody:
      'Hi {{patientName}},\n\nA payment step is pending for your visit ({{ticketNumber}}). Use the secure button below to pay online or pay at reception.',
    pushTitle: 'Payment Step Ready · {{ticketNumber}}',
    pushBody: 'Tap to pay online or settle at the counter.',
    pwaBanner: 'Payment pending for {{stepName}}.',
    recommendedVars: ['{{patientName}}', '{{ticketNumber}}', '{{serviceName}}', '{{stepName}}', '{{trackingUrl}}'],
  },
  {
    id: 'invoice-receipt',
    templateKey: 'INVOICE_RECEIPT',
    aliases: [],
    matrixOpId: 'OP_15',
    category: 'FORMS_BILLING',
    title: 'Paid Receipt & Tax Invoice',
    description: 'Sent automatically when a booking or counter payment succeeds.',
    unifiedBody:
      'Receipt from {{venueName}}: Thank you {{patientName}}! Payment of {{amountPaid}} for {{serviceName}} ({{ticketNumber}}) is confirmed.\n\nView details:\n{{trackingUrl}}',
    whatsappBody:
      '🧾 *Payment Receipt — {{venueName}}*\n\nThank you *{{patientName}}*! Your payment of *{{amountPaid}}* for *{{serviceName}}* ({{ticketNumber}}) has been recorded.\n\nView tracker & details:\n{{trackingUrl}}',
    emailSubject: 'Payment Receipt ({{amountPaid}}) — {{venueName}}',
    emailBody:
      'Hi {{patientName}},\n\nThank you for your payment of {{amountPaid}} for {{serviceName}} at {{venueName}} (Ticket: {{ticketNumber}}).\n\nYou can view and download your invoice anytime via your ticket link.',
    pushTitle: 'Receipt: {{amountPaid}} Paid',
    pushBody: 'Thank you for visiting {{venueName}}.',
    pwaBanner: 'Payment confirmed ({{amountPaid}}). Thank you!',
    recommendedVars: ['{{patientName}}', '{{amountPaid}}', '{{serviceName}}', '{{ticketNumber}}', '{{venueName}}', '{{trackingUrl}}'],
  },
  {
    id: 'cancelled-noshow',
    templateKey: 'VISIT_MISSED',
    aliases: ['VISIT_CANCELLED', 'visit_missed', 'visit_cancelled'],
    matrixOpId: 'OP_14',
    category: 'CLOSURE_FEEDBACK',
    title: 'Cancelled / Marked No-Show',
    description: 'Sent when an appointment or turn expires past the grace window or is cancelled.',
    unifiedBody:
      'Hi {{patientName}}, your {{serviceName}} visit ({{ticketNumber}}) at {{venueName}} has been closed / missed.\n\nBook a new time:\n{{trackingUrl}}',
    whatsappBody:
      '⚠️ *Booking / Turn Closed*\n\nHi {{patientName}}, your visit *{{ticketNumber}}* for *{{serviceName}}* at {{venueName}} was marked missed/closed. Tap below to view details or book a fresh slot:\n{{trackingUrl}}',
    emailSubject: 'Visit Update: {{serviceName}} ({{ticketNumber}}) Closed',
    emailBody:
      'Hi {{patientName}},\n\nYour visit {{ticketNumber}} for {{serviceName}} at {{venueName}} is no longer active. If you still need assistance, please book a new slot or contact reception.',
    pushTitle: 'Visit Closed · {{ticketNumber}}',
    pushBody: 'Tap to rebook at {{venueName}}.',
    pwaBanner: 'This ticket has closed. Book a new visit if needed.',
    recommendedVars: ['{{patientName}}', '{{ticketNumber}}', '{{serviceName}}', '{{venueName}}', '{{trackingUrl}}'],
  },
  {
    id: 'follow-up-review',
    templateKey: 'VISIT_COMPLETED_REVIEW',
    aliases: ['visit_completed', 'feedback'],
    matrixOpId: 'OP_15',
    category: 'CLOSURE_FEEDBACK',
    title: 'Thank You & 1–5★ Review',
    description: 'Post-visit thank-you & feedback request (respects your Smart Review wait threshold).',
    unifiedBody:
      'Thank you for visiting {{venueName}}, {{patientName}}! How was your {{serviceName}} visit? Tap below to rate 1–5★:\n{{trackingUrl}}',
    whatsappBody:
      '⭐ *How was your visit at {{venueName}}?*\n\nThank you {{patientName}} for visiting us for *{{serviceName}}*. Reply 1–5 or tap below to leave quick feedback:\n{{trackingUrl}}',
    emailSubject: 'How was your {{serviceName}} visit at {{venueName}}?',
    emailBody:
      'Hi {{patientName}},\n\nThank you for visiting {{venueName}} for {{serviceName}} with {{staffName}}! Your feedback takes 10 seconds and helps us improve.',
    pushTitle: 'Rate your visit at {{venueName}}',
    pushBody: 'Tap to leave a quick 1–5 star rating.',
    pwaBanner: 'Visit complete — tap to rate your experience!',
    recommendedVars: ['{{patientName}}', '{{serviceName}}', '{{venueName}}', '{{staffName}}', '{{trackingUrl}}'],
  },
];

export const MATRIX_EVENTS: OperationalEventRow[] = [
  {
    id: 'OP_01',
    name: 'Online Appointment Confirmed / Rescheduled',
    description: 'Triggered when customer books or reschedules; attaches .ics calendar invite.',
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
    waterfallRule: 'Email primary ($0.0001); WhatsApp fallback; quiet-hours aware.',
  },
  {
    id: 'OP_04',
    name: '2-Hour Reminder & 10m Late Nudge',
    description: '2h before slot + gentle 10m overdue prompt before auto No-Show.',
    defaultCategory: 'APPOINTMENT',
    channels: { socket: false, webPush: true, email: false, whatsapp: true, sms: false },
    waterfallRule: 'Web Push ($0.00) + quiet-hours gated WhatsApp check-in prompt.',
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
    name: 'Customer Marked No-Show / Cancelled',
    description: 'Patient failed to appear or cancelled; slot released.',
    defaultCategory: 'CRITICAL_TURN',
    channels: { socket: false, webPush: false, email: true, whatsapp: true, sms: false },
    waterfallRule: 'Email cancellation notice + instant 1-click rebooking link.',
  },
  {
    id: 'OP_15',
    name: 'Visit Completed, Receipt & Review',
    description: 'Payment finalized / visit finished; receipt & 1-5★ review dispatched.',
    defaultCategory: 'POST_VISIT',
    channels: { socket: true, webPush: true, email: true, whatsapp: true, sms: false },
    waterfallRule: 'Email receipt + smart feedback link within wait threshold.',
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
  { id: 'booking-confirmed', label: 'Booking confirmed & rescheduled', description: 'Sent when a customer books or reschedules online.', ops: ['OP_01'] },
  { id: 'walk-in-ticket', label: 'Walk-in ticket', description: 'Ticket link when someone joins the line.', ops: ['OP_06'] },
  { id: 'reminder', label: 'Reminders & late check-in nudge', description: '24h before, 2h before, and 10m after slot start if unarrived.', ops: ['OP_03', 'OP_04'] },
  { id: 'turn-alert', label: 'Up next / your turn', description: 'When staff call the customer.', ops: ['OP_11'] },
  {
    id: 'delay-alert',
    label: 'Delay alert',
    description: 'When a practitioner or stage runs longer than planned.',
    ops: ['OP_05'],
  },
  { id: 'follow-up', label: 'Receipts, invoices & 1–5★ review', description: 'Paid receipt and thank-you rating request.', ops: ['OP_15'] },
];

const OUTBOUND: (keyof MatrixChannels)[] = ['webPush', 'email', 'whatsapp', 'sms'];
const DEFAULTS = new Map(MATRIX_EVENTS.map((e) => [e.id, e.channels]));

/** Channels an event uses: saved override on top of the matrix default. */
export function eventChannels(overrides: EventOverrides | null | undefined, op: string): MatrixChannels {
  const base = DEFAULTS.get(op) ?? { socket: true, webPush: true, email: true, whatsapp: true, sms: false };
  return { ...base, ...(overrides?.[op]?.channels ?? {}) };
}

/** Build full normalized eventOverrides map with a single OP row patched. */
export function updateOpChannels(
  overrides: EventOverrides | null | undefined,
  op: string,
  patch: Partial<MatrixChannels>,
): Record<string, { channels: MatrixChannels }> {
  const next: Record<string, { channels: MatrixChannels }> = {};
  for (const e of MATRIX_EVENTS) next[e.id] = { channels: eventChannels(overrides, e.id) };
  next[op] = { channels: { ...eventChannels(overrides, op), ...patch } };
  return next;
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
