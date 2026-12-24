const WAITING_STATES = ['WAITING', 'CHECKED_IN', 'SCHEDULED', 'CREATED'];
const CALLED_WINDOW_MS = 10 * 60 * 1000;

/**
 * A desk "Call" does not change a visit's state, it stamps
 * `metadata.lastAnnouncedAt`. The visit counts as Called while it is still
 * waiting and the call is under ten minutes old.
 */
export function isRecentlyCalled(
  state: string | null | undefined,
  metadata: unknown,
  now: number = Date.now(),
): boolean {
  if (state === 'CALLED') return true;
  if (!state || !WAITING_STATES.includes(state)) return false;
  const at =
    metadata && typeof metadata === 'object'
      ? (metadata as Record<string, unknown>).lastAnnouncedAt
      : undefined;
  const t = typeof at === 'string' ? Date.parse(at) : NaN;
  return !Number.isNaN(t) && now - t >= 0 && now - t < CALLED_WINDOW_MS;
}

/** The state staff screens show for a visit, including a recent desk call. */
export function deskState(visit: { currentState: string; metadata?: unknown }): string {
  return isRecentlyCalled(visit.currentState, visit.metadata) ? 'CALLED' : visit.currentState;
}

/**
 * The same check for the customer's own page, which receives `calledAt` instead
 * of metadata. `now` may be a few seconds old, or the phone's clock slow, so a
 * call is never treated as being in the future.
 */
export function isTicketCalled(
  visit: { currentState: string; calledAt?: string | null },
  now: number = Date.now(),
): boolean {
  const at = Date.parse(visit.calledAt ?? '');
  return isRecentlyCalled(
    visit.currentState,
    { lastAnnouncedAt: visit.calledAt ?? undefined },
    Number.isNaN(at) ? now : Math.max(now, at),
  );
}
