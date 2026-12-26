import { openRanges, readWeek } from '@yq/shared';

/** Pure scheduling helpers for the calendar. No React, so they are easy to test. */

export const MINUTES_PER_DAY = 1440;
export const SNAP_OPTIONS = [5, 10, 15] as const;
export const DEFAULT_SNAP = 15;

/** Statuses that no longer occupy a provider or space. */
const INACTIVE_STATUSES = new Set(['CANCELLED', 'NO_SHOW', 'MISSED', 'REJECTED', 'ABANDONED']);

export interface CalItem {
  id: string;
  start: number; // epoch ms
  end: number; // epoch ms
  staffId: string | null;
  resourceId: string | null;
  status: string;
  locationId?: string | null;
  /** Queues of the item's service, used to match queue-level block-offs. */
  queueIds?: string[];
}

export interface CalBlock {
  id: string;
  start: number;
  end: number;
  reason?: string | null;
  locationId?: string | null;
  queueId?: string | null;
  /** Set for BLOCKED appointments that belong to one provider or space. */
  staffId?: string | null;
  resourceId?: string | null;
  kind: 'blockoff' | 'blocked-appointment' | 'closure';
  /** One date of a repeating block. */
  repeats?: boolean;
  /** Busy time brought in from Google Calendar. */
  fromGoogle?: boolean;
}

export type ConflictKind = 'blockoff' | 'overlap' | 'out-of-day' | 'other-branch';

export interface Conflict {
  kind: ConflictKind;
  message: string;
  withId?: string;
}

export function isActiveStatus(status: string | null | undefined): boolean {
  return !INACTIVE_STATUSES.has(status ?? '');
}

/** Round minutes to the nearest multiple of `step`. */
export function snapMinutes(mins: number, step: number = DEFAULT_SNAP): number {
  const s = step > 0 ? step : DEFAULT_SNAP;
  return Math.round(mins / s) * s;
}

export function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

export function normalizeSnap(value: unknown): number {
  const n = Number(value);
  return (SNAP_OPTIONS as readonly number[]).includes(n) ? n : DEFAULT_SNAP;
}

export function minutesIntoDay(ms: number, dayStartMs: number): number {
  return (ms - dayStartMs) / 60000;
}

export function rangesOverlap(aStart: number, aEnd: number, bStart: number, bEnd: number): boolean {
  return aStart < bEnd && aEnd > bStart;
}

/** Does this block-off apply to the candidate appointment? */
export function blockAppliesTo(block: CalBlock, item: Pick<CalItem, 'staffId' | 'resourceId' | 'locationId' | 'queueIds'>): boolean {
  if (block.locationId && item.locationId && block.locationId !== item.locationId) return false;
  if (block.queueId && !(item.queueIds ?? []).includes(block.queueId)) return false;
  if (block.staffId && block.staffId !== item.staffId) return false;
  if (block.resourceId && block.resourceId !== item.resourceId) return false;
  return true;
}

/**
 * First reason a candidate placement is not allowed, or null. Checks
 * block-offs and double-booking of the same provider or space.
 */
export function detectConflict(candidate: CalItem, others: CalItem[], blocks: CalBlock[]): Conflict | null {
  if (candidate.end <= candidate.start) {
    return { kind: 'out-of-day', message: 'Appointment must end after it starts' };
  }
  for (const b of blocks) {
    if (b.id === candidate.id) continue;
    if (!rangesOverlap(candidate.start, candidate.end, b.start, b.end)) continue;
    if (!blockAppliesTo(b, candidate)) continue;
    return {
      kind: 'blockoff',
      message: b.reason ? `Blocked: ${b.reason}` : 'This time is blocked off',
      withId: b.id,
    };
  }
  if (!isActiveStatus(candidate.status)) return null;
  for (const o of others) {
    if (o.id === candidate.id || !isActiveStatus(o.status)) continue;
    if (!rangesOverlap(candidate.start, candidate.end, o.start, o.end)) continue;
    const sameStaff = !!candidate.staffId && candidate.staffId === o.staffId;
    const sameResource = !!candidate.resourceId && candidate.resourceId === o.resourceId;
    if (sameStaff || sameResource) {
      return {
        kind: 'overlap',
        message: sameStaff
          ? 'That provider is already booked at this time'
          : 'That space is already booked at this time',
        withId: o.id,
      };
    }
  }
  return null;
}

export interface PackedPlacement {
  /** Column index inside the overlap cluster. */
  col: number;
  /** Number of columns in the cluster. */
  cols: number;
}

/**
 * Side-by-side layout for overlapping entries: items that overlap in time
 * share a cluster and get equal-width columns; non-overlapping items keep
 * full width.
 */
export function packOverlaps<T extends { id: string; start: number; end: number }>(
  items: T[],
): Map<string, PackedPlacement> {
  const sorted = [...items].sort((a, b) => a.start - b.start || b.end - a.end);
  const result = new Map<string, PackedPlacement>();
  let cluster: { item: T; col: number }[] = [];
  let clusterEnd = -Infinity;
  let colEnds: number[] = [];

  const flush = () => {
    const cols = Math.max(1, colEnds.length);
    cluster.forEach(({ item, col }) => result.set(item.id, { col, cols }));
    cluster = [];
    colEnds = [];
    clusterEnd = -Infinity;
  };

  for (const item of sorted) {
    if (item.start >= clusterEnd) flush();
    let col = colEnds.findIndex((end) => end <= item.start);
    if (col === -1) {
      col = colEnds.length;
      colEnds.push(item.end);
    } else {
      colEnds[col] = item.end;
    }
    cluster.push({ item, col });
    clusterEnd = Math.max(clusterEnd, item.end);
  }
  flush();
  return result;
}

// ---------------------------------------------------------------------------
// Business hours
// ---------------------------------------------------------------------------

/**
 * Working ranges (minutes from midnight) for a weekday, from a location's
 * businessHours. Null when hours are not set (no shading), empty when closed.
 */
export function workingRangesForDay(businessHours: unknown, weekday: number): Array<[number, number]> | null {
  const week = readWeek(businessHours);
  if (!week) return null;
  return openRanges(week, weekday).map((r) => [r.from, Math.min(r.to, 24 * 60)]);
}

/** Holidays and other closed days, as yyyy-MM-dd. */
export function closedDatesOf(saved: unknown): string[] {
  if (!Array.isArray(saved)) return [];
  return saved.flatMap((d: string | { date?: string } | null) =>
    typeof d === 'string' ? [d] : d?.date ? [d.date] : [],
  );
}

type Ranges = Array<[number, number]>;

/** When one person works that day. Null when no hours were set for them, empty when off. */
export function personRangesForDay(
  person: { weeklySchedule?: unknown; exceptionDates?: unknown },
  weekday: number,
  /** yyyy-MM-dd */
  date: string,
): Ranges | null {
  if (closedDatesOf(person.exceptionDates).includes(date)) return [];
  return workingRangesForDay(person.weeklySchedule, weekday);
}

/** The times both are open. Null means "no hours set", which limits nothing. */
export function bothRanges(a: Ranges | null, b: Ranges | null): Ranges | null {
  if (!a || !b) return a ?? b;
  return a
    .flatMap(([s, e]) => b.map(([s2, e2]): [number, number] => [Math.max(s, s2), Math.min(e, e2)]))
    .filter(([s, e]) => e > s)
    .sort((x, y) => x[0] - y[0]);
}

/** The complement of working ranges inside [0, 1440): the shaded "closed" spans. */
export function closedRanges(working: Array<[number, number]> | null): Array<[number, number]> {
  if (working === null) return [];
  const out: Array<[number, number]> = [];
  let cursor = 0;
  for (const [s, e] of working) {
    if (s > cursor) out.push([cursor, s]);
    cursor = Math.max(cursor, e);
  }
  if (cursor < MINUTES_PER_DAY) out.push([cursor, MINUTES_PER_DAY]);
  return out;
}

/**
 * Hours to show on the grid:
 * - `'24h'`: full 0..24 day view.
 * - `'operating'`: focuses tightly on configured working hours (`workingSpans`) plus
 *   any out-of-hours appointments or non-closure blocks (`contentSpans`) so no booking
 *   is ever hidden. Falls back to `fallback` when no spans exist.
 */
export type TimelineHoursMode = 'operating' | '24h';

export function visibleHourRange(
  spans: Array<[number, number]>,
  fallback: [number, number] = [8, 18],
): [number, number] {
  let lo = fallback[0] * 60;
  let hi = fallback[1] * 60;
  for (const [s, e] of spans) {
    lo = Math.min(lo, s);
    hi = Math.max(hi, e);
  }
  const startHour = clamp(Math.floor(lo / 60) - 1, 0, 23);
  const endHour = clamp(Math.ceil(hi / 60) + 1, startHour + 1, 24);
  return [startHour, endHour];
}

export function timelineHourRange({
  mode,
  workingSpans,
  contentSpans,
  fallback = [8, 18],
}: {
  mode: TimelineHoursMode;
  workingSpans: Array<[number, number]>;
  contentSpans: Array<[number, number]>;
  fallback?: [number, number];
}): [number, number] {
  if (mode === '24h') return [0, 24];

  // With no opening hours (none set, or a closed day) bookings alone would shrink
  // the grid to their own rows, leaving nowhere to click or drag to.
  const base: Array<[number, number]> = workingSpans.length ? workingSpans : [[fallback[0] * 60, fallback[1] * 60]];
  const all = [...base, ...contentSpans];

  let lo = MINUTES_PER_DAY;
  let hi = 0;
  for (const [s, e] of all) {
    if (e <= s) continue;
    lo = Math.min(lo, s);
    hi = Math.max(hi, e);
  }
  if (hi <= lo) return fallback;

  // Keep operational hours crisp (exact outer hour boundaries, preserving any out-of-hours bookings).
  const startHour = clamp(Math.floor(lo / 60), 0, 23);
  const endHour = clamp(Math.ceil(hi / 60), startHour + 1, 24);
  return [startHour, endHour];
}

/** Merge two sorted interval lists into non-overlapping ascending ranges. */
function mergeIntervals(ranges: Array<[number, number]>): Array<[number, number]> {
  if (ranges.length === 0) return [];
  const sorted = [...ranges].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out: Array<[number, number]> = [[sorted[0][0], sorted[0][1]]];
  for (let i = 1; i < sorted.length; i++) {
    const prev = out[out.length - 1];
    const [s, e] = sorted[i];
    if (s <= prev[1]) {
      prev[1] = Math.max(prev[1], e);
    } else {
      out.push([s, e]);
    }
  }
  return out;
}

/**
 * Resolve operational hours for a weekday across either a specific branch
 * or the union of all branches when viewing "All Locations".
 */
export function mergeWorkingRangesForLocations(
  locations: ReadonlyArray<{ id?: string; businessHours?: unknown; exceptionDates?: unknown }>,
  activeLocationId: string | null | undefined,
  weekday: number,
  /** yyyy-MM-dd, to close the branch on its holidays. */
  date?: string,
): Array<[number, number]> | null {
  if (!locations || locations.length === 0) return null;
  const onDay = (loc: { businessHours?: unknown; exceptionDates?: unknown }) =>
    date && closedDatesOf(loc.exceptionDates).includes(date) ? [] : workingRangesForDay(loc.businessHours, weekday);

  if (activeLocationId && activeLocationId !== 'all') {
    const loc = locations.find((l) => l.id === activeLocationId);
    return loc ? onDay(loc) : null;
  }

  let hasConfigured = false;
  const combined: Array<[number, number]> = [];
  for (const loc of locations) {
    const ranges = onDay(loc);
    if (ranges !== null) {
      hasConfigured = true;
      combined.push(...ranges);
    }
  }
  if (!hasConfigured) return null;
  return mergeIntervals(combined);
}

/** Check whether `[startMin, endMin)` lies completely outside every working range. */
export function isOutsideWorkingRanges(
  startMin: number,
  endMin: number,
  working: Array<[number, number]> | null,
): boolean {
  if (working === null) return false;
  if (working.length === 0) return true;
  return !working.some(([ws, we]) => endMin > ws && startMin < we);
}

export interface HoverSlotResolution {
  startMin: number;
  endMin: number;
  isVacant: boolean;
  conflict?: Conflict;
}

/**
 * Given a raw pointer minute inside a timeline lane, snaps cleanly to the grid `snap`
 * (`5m`, `10m`, `15m`) and resolves that exact snap-sized slot (`startMin .. startMin + snap`),
 * nudging to the adjacent vacant `snap` slot only when hovering near the edge of an existing card.
 */
export function resolveVacantHoverSlot({
  rawMin,
  snap = DEFAULT_SNAP,
  previewDuration,
  dayStartMs,
  laneItems,
  blocks,
  candidateContext,
}: {
  rawMin: number;
  snap?: number;
  previewDuration?: number;
  dayStartMs: number;
  laneItems: readonly CalItem[];
  blocks: readonly CalBlock[];
  candidateContext: Pick<CalItem, 'staffId' | 'resourceId' | 'locationId' | 'queueIds'>;
}): HoverSlotResolution | null {
  const s = snap > 0 ? snap : DEFAULT_SNAP;
  const slotDur = previewDuration && previewDuration > 0 ? Math.max(s, previewDuration) : s;
  const clampedRaw = clamp(rawMin, 0, MINUTES_PER_DAY - 1);
  const floored = clamp(Math.floor(clampedRaw / s) * s, 0, MINUTES_PER_DAY - s);

  const testSlot = (slotStartMin: number): HoverSlotResolution => {
    const startMs = dayStartMs + slotStartMin * 60000;
    const minEndMs = startMs + s * 60000;
    const probe: CalItem = {
      id: '__hover_probe',
      start: startMs,
      end: minEndMs,
      status: 'CONFIRMED',
      ...candidateContext,
    };

    // Blocks win over bookings and mark the time unavailable.
    for (const b of blocks) {
      if (!blockAppliesTo(b, probe)) continue;
      if (rangesOverlap(probe.start, probe.end, b.start, b.end)) {
        return {
          startMin: slotStartMin,
          endMin: slotStartMin + s,
          isVacant: false,
          conflict: {
            kind: 'blockoff',
            message: b.reason ? `Blocked: ${b.reason}` : 'Blocked off',
            withId: b.id,
          },
        };
      }
    }

    // Check lane-visible bookings (even unassigned items in their lane).
    for (const it of laneItems) {
      if (!isActiveStatus(it.status)) continue;
      if (rangesOverlap(probe.start, probe.end, it.start, it.end)) {
        return {
          startMin: slotStartMin,
          endMin: slotStartMin + s,
          isVacant: false,
          conflict: { kind: 'overlap', message: 'Booked', withId: it.id },
        };
      }
    }

    // Clip visual preview duration before the next occupied boundary.
    const desiredEndMin = Math.min(MINUTES_PER_DAY, slotStartMin + slotDur);
    let nextCeilingMs = dayStartMs + desiredEndMin * 60000;

    for (const b of blocks) {
      if (!blockAppliesTo(b, probe)) continue;
      if (b.start >= minEndMs && b.start < nextCeilingMs) nextCeilingMs = b.start;
    }
    for (const it of laneItems) {
      if (!isActiveStatus(it.status)) continue;
      if (it.start >= minEndMs && it.start < nextCeilingMs) nextCeilingMs = it.start;
    }

    const endMin = Math.max(
      slotStartMin + s,
      Math.round(minutesIntoDay(nextCeilingMs, dayStartMs)),
    );
    return { startMin: slotStartMin, endMin, isVacant: true };
  };

  const primary = testSlot(floored);
  if (primary.isVacant || primary.conflict?.kind === 'blockoff') {
    return primary;
  }

  // Try closest adjacent snap step (±s) so hovering near a booking edge glides to the vacant spot.
  const midOfFloored = floored + s / 2;
  const preferredOrder =
    clampedRaw >= midOfFloored
      ? [clamp(floored + s, 0, MINUTES_PER_DAY - s), clamp(floored - s, 0, MINUTES_PER_DAY - s)]
      : [clamp(floored - s, 0, MINUTES_PER_DAY - s), clamp(floored + s, 0, MINUTES_PER_DAY - s)];

  for (const alt of preferredOrder) {
    if (alt === floored) continue;
    const altRes = testSlot(alt);
    if (altRes.isVacant) return altRes;
  }

  return primary;
}
