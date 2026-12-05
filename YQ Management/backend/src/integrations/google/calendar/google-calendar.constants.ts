/** BullMQ queue carrying both outbound (appointment push) and inbound (sync) jobs. */
export const GOOGLE_CALENDAR_QUEUE = 'google_calendar_sync';

export const OUTBOUND_JOB = 'outbound';
export const INBOUND_JOB = 'inbound';

export interface OutboundJobData {
  type: 'created' | 'updated' | 'deleted';
  tenantId: string;
  appointmentId: string;
  locationId: string | null;
  /** Link of the row before a hard delete (the row is gone when the job runs). */
  googleEventId?: string | null;
  googleEventCalendarId?: string | null;
}

export interface InboundJobData {
  watchId: string;
}

/** Retry policy for Google calls: 6 tries, 10s then doubling. */
export const GOOGLE_JOB_OPTS = {
  attempts: 6,
  backoff: { type: 'exponential' as const, delay: 10_000 },
  removeOnComplete: true,
  removeOnFail: 500,
};
