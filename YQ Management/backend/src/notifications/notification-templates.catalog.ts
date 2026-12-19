export interface LifecycleTemplateVars {
  patientName?: string | null;
  ticketNumber?: string | null;
  serviceName?: string | null;
  venueName?: string | null;
  dateTime?: string | null;
  roomName?: string | null;
  staffName?: string | null;
  queuePosition?: number | string | null;
  etaMinutes?: number | string | null;
  trackingUrl?: string | null;
  delayMinutes?: number | string | null;
  revisedTime?: string | null;
  amountPaid?: string | null;
  invoiceNumber?: string | null;
  stepName?: string | null;
}

/** Canonical event keys + legacy UI/template aliases for backward compatibility. */
export const EVENT_TEMPLATE_ALIASES: Record<string, string[]> = {
  APPOINTMENT_BOOKED: ['APPOINTMENT_CONFIRMED', 'appointment_created'],
  APPOINTMENT_RESCHEDULED: ['APPOINTMENT_BOOKED', 'appointment_rescheduled'],
  APPOINTMENT_REMINDER_24H: ['appointment_reminder'],
  APPOINTMENT_REMINDER_2H: ['APPOINTMENT_REMINDER_24H'],
  APPOINTMENT_LATE_NUDGE: [],
  DOCTOR_DELAY_CASCADE: ['SCHEDULE_DELAY', 'delay'],
  WALK_IN_CHECKIN: ['TICKET_INTAKE', 'queue_joined'],
  STAGE_TRANSITION: ['VISIT_STARTED'],
  VISIT_STARTED: ['STAGE_TRANSITION'],
  FORM_REQUIRED: [],
  PAYMENT_REQUIRED: [],
  INVOICE_RECEIPT: [],
  TICKET_CALLED: ['TICKET_CALLED_URGENT', 'visit_called', 'now_serving'],
  VISIT_CANCELLED: ['visit_cancelled', 'queue_cancelled'],
  VISIT_MISSED: ['visit_missed'],
  VISIT_COMPLETED_REVIEW: ['visit_completed', 'feedback'],
  NEGATIVE_REVIEW: [],
  WAITLIST_OFFER: [],
};

export function templateLookupKeys(eventType: string): string[] {
  const aliases = EVENT_TEMPLATE_ALIASES[eventType] || [];
  return Array.from(new Set([eventType, ...aliases]));
}

export function interpolateChannelTemplate(
  raw: string,
  vars: LifecycleTemplateVars,
): string {
  const name = (vars.patientName || 'Customer').trim() || 'Customer';
  const token = (vars.ticketNumber || '').trim();
  const service = (vars.serviceName || 'our service').trim();
  const venue = (vars.venueName || '').trim();
  const dt = (vars.dateTime || '').trim();
  const room = (vars.roomName || 'the counter').trim();
  const staff = (vars.staffName || 'our team').trim();
  const pos =
    vars.queuePosition !== undefined && vars.queuePosition !== null
      ? String(vars.queuePosition)
      : '';
  const eta =
    vars.etaMinutes !== undefined && vars.etaMinutes !== null
      ? String(vars.etaMinutes)
      : '';
  const url = (vars.trackingUrl || '').trim();
  const delay =
    vars.delayMinutes !== undefined && vars.delayMinutes !== null
      ? String(vars.delayMinutes)
      : '';
  const revised = (vars.revisedTime || '').trim();
  const amount = (vars.amountPaid || '').trim();
  const inv = (vars.invoiceNumber || '').trim();
  const step = (vars.stepName || service).trim();

  return raw
    .replace(
      /\{\{\s*(patientName|customerName|customer_name|name)\s*\}\}/gi,
      name,
    )
    .replace(
      /\{\{\s*(ticketNumber|ticket_number|displayId|token)\s*\}\}/gi,
      token,
    )
    .replace(/\{\{\s*(serviceName|service_name|service)\s*\}\}/gi, service)
    .replace(
      /\{\{\s*(venueName|locationName|location_name|business_name|location)\s*\}\}/gi,
      venue,
    )
    .replace(/\{\{\s*(dateTime|date)\s*\}\}/gi, dt)
    .replace(/\{\{\s*(roomName|counterName|queue_name)\s*\}\}/gi, room)
    .replace(/\{\{\s*(staffName|staff)\s*\}\}/gi, staff)
    .replace(/\{\{\s*(queuePosition|position)\s*\}\}/gi, pos)
    .replace(/\{\{\s*(etaMinutes|wait_time|eta)\s*\}\}/gi, eta)
    .replace(/\{\{\s*(trackingUrl|trackingLink|link)\s*\}\}/gi, url)
    .replace(/\{\{\s*delayMinutes\s*\}\}/gi, delay)
    .replace(/\{\{\s*revisedTime\s*\}\}/gi, revised)
    .replace(/\{\{\s*(amountPaid|amount)\s*\}\}/gi, amount)
    .replace(/\{\{\s*(invoiceNumber|invoice_number)\s*\}\}/gi, inv)
    .replace(/\{\{\s*(stepName|step_name|stage)\s*\}\}/gi, step)
    .trim();
}
