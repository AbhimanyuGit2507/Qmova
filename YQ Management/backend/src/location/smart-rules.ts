import { toZonedTime } from 'date-fns-tz';

/**
 * Per-branch automation switches stored in Location.smartRules.
 * Every rule is off unless explicitly `true`: they change live visits.
 */
export interface SmartRules {
  /** SCHEDULED visits join the waiting line 15 min before their start. */
  autoQueueBeforeStart: boolean;
  /** Refuse new public / kiosk walk-ins once the wait runs past closing. */
  stopWalkInsPastClosing: boolean;
  /** Call Next completes the caller's own in-service visit first. */
  completeOnCallNext: boolean;
}

export const AUTO_QUEUE_LEAD_MINUTES = 15;

export function readSmartRules(raw: unknown): SmartRules {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  return {
    autoQueueBeforeStart: r.autoQueueBeforeStart === true,
    stopWalkInsPastClosing: r.stopWalkInsPastClosing === true,
    completeOnCallNext: r.completeOnCallNext === true,
  };
}

const DAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};

/**
 * Minutes from `now` until the open block it falls in ends, using the same
 * hours the service is opened with (location hours or the service override).
 * Null when no closing time applies (no hours set, or not open right now).
 */
export function minutesUntilClose(
  service: {
    useLocationHours?: boolean | null;
    businessHoursOverride?: unknown;
    location?: { timezone?: string | null; businessHours?: unknown } | null;
  },
  now: Date = new Date(),
): number | null {
  const hours = (
    service.useLocationHours === false
      ? service.businessHoursOverride
      : service.location?.businessHours
  ) as Record<string, any> | null | undefined;
  if (!hours) return null;

  const zoned = toZonedTime(now, service.location?.timezone || 'UTC');
  const day = hours[DAYS[zoned.getDay()]];
  if (!day) return null;
  const blocks: { start?: string; end?: string }[] = Array.isArray(day)
    ? day
    : day.closed
      ? []
      : [day];
  const current = zoned.getHours() * 60 + zoned.getMinutes();

  for (const b of blocks) {
    if (!b?.start || !b?.end) continue;
    const start = toMinutes(b.start);
    const end = toMinutes(b.end);
    if (current >= start && current <= end) return end - current;
  }
  return null;
}

/** True when someone joining now would still be waiting at closing time. */
export function waitRunsPastClose(opts: {
  waiting: number;
  expectedDuration: number;
  concurrentSlots: number;
  minutesLeft: number | null;
}): boolean {
  if (opts.minutesLeft === null) return false;
  const lanes = Math.max(1, opts.concurrentSlots || 1);
  const estimatedWait =
    Math.ceil(opts.waiting / lanes) * Math.max(1, opts.expectedDuration || 15);
  return estimatedWait >= opts.minutesLeft;
}
