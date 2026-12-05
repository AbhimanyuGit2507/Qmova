/**
 * Pure waitlist matching: which waiting customer, if any, should be offered
 * a slot that has just been freed. Conservative on purpose: an entry must
 * match the service and location, fit its own window, and (when it names a
 * staff member) the slot must belong to that person.
 */

export interface FreedSlot {
  serviceId: string;
  locationId: string;
  staffId?: string | null;
  start: Date;
  end: Date;
  /** The customer whose cancellation freed it; never offered their own slot back. */
  cancelledCustomerId?: string | null;
}

export interface WaitlistCandidate {
  id: string;
  customerId: string;
  serviceId: string;
  locationId: string;
  staffId?: string | null;
  windowStart?: Date | null;
  windowEnd?: Date | null;
  status: string;
  createdAt: Date;
  customerBlocked?: boolean;
}

export interface MatchOptions {
  now: Date;
  /** Do not offer a slot that starts sooner than this. */
  minLeadMinutes?: number;
  /** Entries that already had an offer for this slot. */
  alreadyOfferedEntryIds?: ReadonlySet<string>;
}

export const DEFAULT_MIN_LEAD_MINUTES = 30;
export const DEFAULT_OFFER_TTL_MINUTES = 60;
/** The offer closes this long before the slot starts at the latest. */
export const OFFER_CLOSE_BEFORE_START_MINUTES = 10;

const MIN_MS = 60_000;

export function entryMatchesSlot(
  entry: WaitlistCandidate,
  slot: FreedSlot,
  opts: MatchOptions,
): boolean {
  const lead = (opts.minLeadMinutes ?? DEFAULT_MIN_LEAD_MINUTES) * MIN_MS;
  if (entry.status !== 'WAITING') return false;
  if (entry.customerBlocked) return false;
  if (entry.serviceId !== slot.serviceId) return false;
  if (entry.locationId !== slot.locationId) return false;
  if (slot.cancelledCustomerId && entry.customerId === slot.cancelledCustomerId)
    return false;
  if (opts.alreadyOfferedEntryIds?.has(entry.id)) return false;
  if (slot.start.getTime() < opts.now.getTime() + lead) return false;
  if (entry.staffId && entry.staffId !== slot.staffId) return false;
  if (entry.windowStart && slot.start.getTime() < entry.windowStart.getTime())
    return false;
  if (entry.windowEnd && slot.end.getTime() > entry.windowEnd.getTime())
    return false;
  return true;
}

/** First come, first served among the entries that fit. */
export function selectBestWaitlistEntry<T extends WaitlistCandidate>(
  slot: FreedSlot,
  entries: readonly T[],
  opts: MatchOptions,
): T | null {
  const fits = entries.filter((e) => entryMatchesSlot(e, slot, opts));
  if (!fits.length) return null;
  fits.sort(
    (a, b) =>
      a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id),
  );
  return fits[0];
}

/**
 * When an offer stops being valid: ttl after now, but never later than a
 * few minutes before the slot starts. Returns null when there is no room
 * for a sensible offer.
 */
export function computeOfferExpiry(
  now: Date,
  slotStart: Date,
  ttlMinutes: number = DEFAULT_OFFER_TTL_MINUTES,
): Date | null {
  const byTtl = now.getTime() + ttlMinutes * MIN_MS;
  const bySlot =
    slotStart.getTime() - OFFER_CLOSE_BEFORE_START_MINUTES * MIN_MS;
  const expiry = Math.min(byTtl, bySlot);
  return expiry > now.getTime() ? new Date(expiry) : null;
}
