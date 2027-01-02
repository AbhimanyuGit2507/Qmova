import React, { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { format } from 'date-fns';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AlertTriangle, GripVertical, HelpCircle } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { getCalendarColors } from '@/lib/visit-status';
import { useNow } from '@/lib/use-now';
import { fromBranchWall, locationZone, toBranchWall } from '@/lib/branch-time';
import { isBooking } from '@/lib/schedule-stats';
import { awayText, bookedText } from '@/lib/booking-time';
import { cn } from '@/lib/utils';
import { Select, SelectItem } from '@/components/ui';
import {
  DEFAULT_SNAP,
  MINUTES_PER_DAY,
  SNAP_OPTIONS,
  bothRanges,
  clamp,
  closedRanges,
  detectConflict,
  isOutsideWorkingRanges,
  mergeWorkingRangesForLocations,
  minutesIntoDay,
  normalizeSnap,
  packOverlaps,
  personRangesForDay,
  resolveVacantHoverSlot,
  snapMinutes,
  timelineHourRange,
  type CalBlock,
  type CalItem,
  type Conflict,
  type TimelineHoursMode,
} from './calendar-logic';
import { BlockDetailsDialog, BlockOffDialog, type BlockOffDraft, type BlockOffValues } from './BlockOffDialog';
import { AgendaList, type AgendaGroup } from './AgendaList';

const HOUR_PX = 84;
const GUTTER_PX = 56;
const MIN_CARD_PX = 24;
const DRAG_THRESHOLD_PX = 5;
const EDGE_PX = 36;
const HOURS_MODE_STORAGE_KEY = 'qmova_calendar_hours_mode';

interface HoverSlot {
  laneIdx: number;
  startMin: number;
  endMin: number;
  isVacant: boolean;
  outsideHours: boolean;
  conflictMessage?: string;
}

const IMMOVABLE = new Set([
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
  'MISSED',
  'REJECTED',
  'IN_PROGRESS',
  'SERVING',
  'IN_SERVICE',
  'BLOCKED',
]);

type GroupBy = 'provider' | 'space';

interface Lane {
  key: string;
  label: string;
  sub?: string;
  color?: string | null;
  /** Whose time this is, to show when they are away. */
  person?: AnyFixMe;
  /** Set when this person or space belongs to one branch. */
  branchId?: string | null;
  date: Date;
  isToday: boolean;
  /** Does an item belong in this lane? */
  match: (i: CalItem) => boolean;
  /** Fields a drop into this lane changes. */
  patch: { staffId?: string | null; resourceId?: string | null };
  /** Does a lane-specific block (one provider/space) show here? */
  blockMatch: (b: CalBlock) => boolean;
}

interface Entry extends CalItem {
  raw: AnyFixMe;
  name: string;
  service: string;
  staffName: string;
  spaceName: string;
}

interface DragState {
  id: string;
  laneIdx: number;
  startMin: number;
  mode: 'pointer' | 'keyboard';
}

interface Override {
  start: number;
  end: number;
  staffId: string | null;
  resourceId: string | null;
}

/** Someone on the waitlist being dragged in from beside the calendar. */
export interface WaitingDrag {
  id: string;
  name: string;
  service: string;
  minutes: number;
  locationId: string | null;
  staffId: string | null;
}

export interface CalendarHandle {
  /** Take over a drag that started outside. `onDrop` gets the time and column it was dropped on. */
  dragIn: (
    e: React.PointerEvent,
    who: WaitingDrag,
    onDrop: (start: Date, column: { staffId?: string | null; resourceId?: string | null }) => void,
  ) => void;
}

export interface CalendarV2Props {
  view: 'day' | 'week';
  currentDate: Date;
  /** Appointments to display (filters already applied). */
  appointments: AnyFixMe[];
  /** Every appointment in range, for conflict checks. Defaults to `appointments`. */
  allAppointments?: AnyFixMe[];
  staff: AnyFixMe[];
  resources: AnyFixMe[];
  blockOffs: AnyFixMe[];
  services: AnyFixMe[];
  locations: AnyFixMe[];
  activeLocationId: string | null;
  selectedId?: string | null;
  onSelect: (apt: AnyFixMe) => void;
  /** Click on an empty slot: start the create flow at this time, for this column's person or space. */
  onCreateAt: (start: Date, column: { staffId?: string | null; resourceId?: string | null }) => void;
  /** A booking to bring into view and point out, such as one just made. */
  highlightId?: string | null;
  /** May this person block time for a whole branch? */
  canBlock?: boolean;
  handle?: React.Ref<CalendarHandle>;
  isLoading?: boolean;
  /** Stretch calendar grid to fill a viewport-locked flex parent instead of capping at 100vh-18rem. */
  fillHeight?: boolean;
  /** Inline filter controls (search, status, service) merged into the calendar toolbar row. */
  extraFilters?: React.ReactNode;
  serviceFilter?: string;
  hasExtraFilters?: boolean;
  onResetFilters?: () => void;
  className?: string;
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function sameDay(ms: number, d: Date): boolean {
  const x = new Date(ms);
  return x.getFullYear() === d.getFullYear() && x.getMonth() === d.getMonth() && x.getDate() === d.getDate();
}

function hourLabel(h: number): string {
  return format(new Date(2000, 0, 1, h % 24), 'h a');
}

function timeRange(startMs: number, endMs: number): string {
  return `${format(startMs, 'h:mm a')} - ${format(endMs, 'h:mm a')}`;
}

function candidateFor(
  ctx: { lanes: Lane[]; allItems: CalItem[]; blocks: CalBlock[] },
  item: Entry,
  laneIdx: number,
  startMin: number,
): { cand: Entry; conflict: Conflict | null } {
  const lane = ctx.lanes[laneIdx];
  const start = lane.date.getTime() + startMin * 60000;
  const cand: Entry = {
    ...item,
    start,
    end: start + (item.end - item.start),
    staffId: lane.patch.staffId !== undefined ? lane.patch.staffId : item.staffId,
    resourceId: lane.patch.resourceId !== undefined ? lane.patch.resourceId : item.resourceId,
  };
  if (lane.branchId && item.locationId && lane.branchId !== item.locationId)
    return { cand, conflict: { kind: 'other-branch', message: `${lane.label} is at another location` } };
  return { cand, conflict: detectConflict(cand, ctx.allItems, ctx.blocks) };
}

function blockLabel(b: CalBlock): string {
  if (b.reason) return b.reason;
  if (b.kind === 'blocked-appointment') return 'Blocked';
  return b.end - b.start >= 6 * 3600000 ? 'Closed' : 'Time off';
}

export function CalendarV2({
  view,
  currentDate,
  appointments,
  allAppointments,
  staff,
  resources,
  blockOffs,
  services,
  locations,
  activeLocationId,
  selectedId,
  onSelect,
  onCreateAt,
  highlightId = null,
  canBlock = false,
  handle,
  isLoading,
  fillHeight = false,
  extraFilters,
  serviceFilter = 'ALL',
  hasExtraFilters = false,
  onResetFilters,
  className,
}: CalendarV2Props) {
  const queryClient = useQueryClient();
  const realNow = useNow(30_000);
  // The grid is drawn in branch wall time: each record uses its own branch's zone.
  const zoneFor = useCallback(
    (locationId?: string | null) => locationZone(locations, locationId, activeLocationId),
    [locations, activeLocationId],
  );
  const calendarZone = zoneFor();
  const now = toBranchWall(realNow, calendarZone).getTime();

  const [groupBy, setGroupBy] = useState<GroupBy>('provider');
  const [providerFilter, setProviderFilter] = useState<string>('ALL');
  const [snap, setSnap] = useState<number>(DEFAULT_SNAP);
  const [hoursMode, setHoursMode] = useState<TimelineHoursMode>(() => {
    if (typeof window === 'undefined') return 'operating';
    try {
      return window.localStorage.getItem(HOURS_MODE_STORAGE_KEY) === '24h' ? '24h' : 'operating';
    } catch {
      return 'operating';
    }
  });
  const [hoverSlot, setHoverSlot] = useState<HoverSlot | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const [conflicts, setConflicts] = useState<Record<string, string>>({});
  const [selection, setSelection] = useState<{ laneIdx: number; a: number; b: number } | null>(null);
  const [blockDraft, setBlockDraft] = useState<BlockOffDraft | null>(null);
  const [blockSaving, setBlockSaving] = useState(false);
  const [openBlock, setOpenBlock] = useState<CalBlock | null>(null);
  const [incoming, setIncoming] = useState<{ entry: Entry; x: number; y: number } | null>(null);
  const [announce, setAnnounce] = useState('');

  // A new booking must be visible, whoever the calendar was narrowed to.
  const [pointedOut, setPointedOut] = useState(highlightId);
  if (highlightId !== pointedOut) {
    setPointedOut(highlightId);
    if (highlightId) setProviderFilter('ALL');
  }

  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const laneRefs = useRef<Array<HTMLDivElement | null>>([]);
  const suppressClick = useRef(false);

  // ---- Normalise data ------------------------------------------------------
  const serviceById = useMemo(() => new Map<string, AnyFixMe>(services.map((s) => [s.id, s])), [services]);
  const selectedService = serviceFilter !== 'ALL' ? serviceById.get(serviceFilter) : undefined;
  const staffById = useMemo(() => new Map<string, AnyFixMe>(staff.map((s) => [s.id, s])), [staff]);
  const resourceById = useMemo(() => new Map<string, AnyFixMe>(resources.map((r) => [r.id, r])), [resources]);

  const eligibleStaff = useMemo(() => {
    if (serviceFilter === 'ALL') return staff;
    const anyServiceScoped = staff.some((s) => Array.isArray(s.services) && s.services.length > 0);
    if (!anyServiceScoped) return staff;
    return staff.filter(
      (s) =>
        (Array.isArray(s.services) && s.services.some((svc: AnyFixMe) => svc.id === serviceFilter)) ||
        appointments.some((a) => (a.staffId ?? a.staff?.id) === s.id),
    );
  }, [staff, serviceFilter, appointments]);

  const normalize = useCallback(
    (a: AnyFixMe): Entry | null => {
      const zone = zoneFor(a.locationId);
      const startMs = toBranchWall(a.scheduledStart ?? a.scheduledTime ?? a.createdAt, zone).getTime();
      if (Number.isNaN(startMs)) return null;
      let endMs = toBranchWall(a.scheduledEnd ?? '', zone).getTime();
      if (Number.isNaN(endMs) || endMs <= startMs) {
        endMs = startMs + (a.service?.expectedDuration ?? serviceById.get(a.serviceId)?.expectedDuration ?? 30) * 60000;
      }
      const o = overrides[a.id];
      const staffId = o ? o.staffId : (a.staffId ?? a.staff?.id ?? null);
      const resourceId = o ? o.resourceId : (a.resourceId ?? a.resource?.id ?? null);
      const svc = a.service ?? serviceById.get(a.serviceId);
      return {
        id: a.id,
        start: o ? o.start : startMs,
        end: o ? o.end : endMs,
        staffId,
        resourceId,
        status: a.status ?? a.currentState ?? 'SCHEDULED',
        locationId: a.locationId ?? null,
        queueIds: (svc?.queues ?? []).map((q: AnyFixMe) => q.id),
        raw: a,
        name: a.customer?.name || a.customerName || 'Walk-in',
        service: svc?.name ?? '',
        staffName: staffId ? (staffById.get(staffId)?.name ?? a.staff?.name ?? 'Provider') : '',
        spaceName: resourceId ? (resourceById.get(resourceId)?.name ?? a.resource?.name ?? 'Space') : '',
      };
    },
    [overrides, serviceById, staffById, resourceById, zoneFor],
  );

  const { items, blockedAppts } = useMemo(() => {
    const out: Entry[] = [];
    const blocked: CalBlock[] = [];
    appointments.forEach((a) => {
      const e = normalize(a);
      if (!e) return;
      if (e.status === 'BLOCKED') {
        blocked.push({
          id: e.id,
          start: e.start,
          end: e.end,
          reason: a.customerNotes || null,
          locationId: e.locationId,
          staffId: e.staffId,
          resourceId: e.resourceId,
          kind: 'blocked-appointment',
        });
      } else {
        out.push(e);
      }
    });
    return { items: out, blockedAppts: blocked };
  }, [appointments, normalize]);

  const allItems: CalItem[] = useMemo(() => {
    const source = allAppointments ?? appointments;
    const list: CalItem[] = [];
    source.forEach((a) => {
      const e = normalize(a);
      if (e && e.status !== 'BLOCKED') list.push(e);
    });
    return list;
  }, [allAppointments, appointments, normalize]);

  const blocks: CalBlock[] = useMemo(() => {
    const seen = new Set<string>();
    const out: CalBlock[] = [];
    blockOffs.forEach((b) => {
      if (!b?.id || seen.has(b.id)) return;
      seen.add(b.id);
      const start = toBranchWall(b.startTime, zoneFor(b.locationId)).getTime();
      const end = toBranchWall(b.endTime, zoneFor(b.locationId)).getTime();
      if (Number.isNaN(start) || Number.isNaN(end)) return;
      out.push({
        id: b.id,
        start,
        end,
        reason: b.reason,
        locationId: b.locationId,
        queueId: b.queueId,
        kind: end - start >= 6 * 3600000 ? 'closure' : 'blockoff',
        repeats: !!b.repeatId,
        fromGoogle: b.source === 'GOOGLE',
      });
    });
    return [...out, ...blockedAppts];
  }, [blockOffs, blockedAppts, zoneFor]);

  const weekDays = useMemo(() => {
    const ws = startOfDay(currentDate);
    ws.setDate(ws.getDate() - ws.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(ws);
      d.setDate(d.getDate() + i);
      return d;
    });
  }, [currentDate]);

  // ---- Lanes ---------------------------------------------------------------
  const providerOk = useCallback(
    (i: CalItem) =>
      providerFilter === 'ALL' || (providerFilter === 'NONE' ? !i.staffId : i.staffId === providerFilter),
    [providerFilter],
  );

  const lanes: Lane[] = useMemo(() => {
    const today = new Date(now);
    if (view === 'week') {
      const person = staffById.get(providerFilter);
      return weekDays.map((d) => ({
        key: d.toISOString(),
        label: format(d, 'EEE'),
        sub: format(d, 'd MMM'),
        date: d,
        isToday: sameDay(today.getTime(), d),
        person,
        match: (i: CalItem) => sameDay(i.start, d) && providerOk(i),
        patch: {},
        blockMatch: (b: CalBlock) => !b.staffId || b.staffId === providerFilter,
      }));
    }
    const day = startOfDay(currentDate);
    const isToday = sameDay(today.getTime(), day);
    const base = { date: day, isToday };

    if (groupBy === 'space') {
      const ids = new Set(resources.map((r) => r.id));
      const list: Lane[] = resources.map((r) => ({
        ...base,
        key: r.id,
        label: r.name,
        sub: r.type || undefined,
        match: (i: CalItem) => sameDay(i.start, day) && i.resourceId === r.id && providerOk(i),
        patch: { resourceId: r.id },
        branchId: r.locationId,
        blockMatch: (b: CalBlock) => !b.resourceId || b.resourceId === r.id,
      }));
      // Spaces that appear on appointments but are not in the list.
      const extra = new Map<string, string>();
      items.forEach((i) => {
        if (i.resourceId && !ids.has(i.resourceId)) extra.set(i.resourceId, i.spaceName);
      });
      extra.forEach((name, id) =>
        list.push({
          ...base,
          key: id,
          label: name,
          match: (i: CalItem) => sameDay(i.start, day) && i.resourceId === id && providerOk(i),
          patch: { resourceId: id },
          blockMatch: (b: CalBlock) => !b.resourceId || b.resourceId === id,
        }),
      );
      const hasNoSpace =
        list.length === 0 || items.some((i) => sameDay(i.start, day) && !i.resourceId && providerOk(i));
      if (hasNoSpace) {
        list.push({
          ...base,
          key: '__no-space',
          label: list.length === 0 && selectedService ? selectedService.name : 'No space',
          sub: list.length === 0 ? 'Open space schedule' : 'Unassigned',
          match: (i: CalItem) => sameDay(i.start, day) && !i.resourceId && providerOk(i),
          patch: { resourceId: null },
          blockMatch: (b: CalBlock) => !b.resourceId,
        });
      }
      return list;
    }

    const ids = new Set(eligibleStaff.map((s) => s.id));
    const members = eligibleStaff.filter((s) => providerFilter === 'ALL' || s.id === providerFilter);
    const list: Lane[] = members.map((s) => ({
      ...base,
      key: s.id,
      label: s.name,
      sub: s.title || undefined,
      color: s.color,
      person: s,
      branchId: s.locationId,
      match: (i: CalItem) => sameDay(i.start, day) && i.staffId === s.id,
      patch: { staffId: s.id },
      blockMatch: (b: CalBlock) => !b.staffId || b.staffId === s.id,
    }));
    const extra = new Map<string, string>();
    items.forEach((i) => {
      if (i.staffId && !ids.has(i.staffId) && (providerFilter === 'ALL' || providerFilter === i.staffId)) {
        extra.set(i.staffId, i.staffName);
      }
    });
    extra.forEach((name, id) =>
      list.push({
        ...base,
        key: id,
        label: name,
        match: (i: CalItem) => sameDay(i.start, day) && i.staffId === id,
        patch: { staffId: id },
        blockMatch: (b: CalBlock) => !b.staffId || b.staffId === id,
      }),
    );
    const hasUnassigned = items.some((i) => sameDay(i.start, day) && !i.staffId);
    if (providerFilter === 'NONE' || (providerFilter === 'ALL' && (hasUnassigned || list.length === 0))) {
      const noProvidersConfigured = list.length === 0;
      list.push({
        ...base,
        key: '__unassigned',
        label: noProvidersConfigured
          ? selectedService?.name || 'All Bookings'
          : 'Unassigned',
        sub: noProvidersConfigured
          ? 'Open schedule (no provider assigned)'
          : 'No provider',
        match: (i: CalItem) => sameDay(i.start, day) && !i.staffId,
        patch: { staffId: null },
        blockMatch: (b: CalBlock) => !b.staffId,
      });
    }
    return list;
  }, [view, weekDays, currentDate, groupBy, eligibleStaff, staffById, selectedService, resources, items, providerFilter, providerOk, now]);

  const laneItems = useMemo(() => lanes.map((l) => items.filter(l.match)), [lanes, items]);

  // ---- Hours ---------------------------------------------------------------
  const dayInfo = useMemo(
    () =>
      lanes.map((l) => {
        const dayStart = l.date.getTime();
        const working = mergeWorkingRangesForLocations(
          locations,
          activeLocationId,
          l.date.getDay(),
          format(l.date, 'yyyy-MM-dd'),
        );
        const person = l.person
          ? personRangesForDay(l.person, l.date.getDay(), format(l.date, 'yyyy-MM-dd'))
          : null;
        return {
          dayStart,
          working,
          closed: closedRanges(working),
          /** When the branch is open and this person is in. */
          bookable: bothRanges(working, person),
          /** When the branch is open but this person is not in. */
          away: person ? (bothRanges(working, closedRanges(person)) ?? []) : [],
          dayOff: person?.length === 0,
        };
      }),
    [lanes, locations, activeLocationId],
  );

  const [startHour, endHour] = useMemo(() => {
    const workingSpans: Array<[number, number]> = [];
    const contentSpans: Array<[number, number]> = [];
    lanes.forEach((l, idx) => {
      const dayStart = l.date.getTime();
      laneItems[idx].forEach((i) =>
        contentSpans.push([
          clamp(minutesIntoDay(i.start, dayStart), 0, MINUTES_PER_DAY),
          clamp(minutesIntoDay(i.end, dayStart), 0, MINUTES_PER_DAY),
        ]),
      );
      blocks.forEach((b) => {
        if (b.kind === 'closure') return;
        const s = minutesIntoDay(b.start, dayStart);
        const e = minutesIntoDay(b.end, dayStart);
        if (e > 0 && s < MINUTES_PER_DAY) {
          contentSpans.push([clamp(s, 0, MINUTES_PER_DAY), clamp(e, 0, MINUTES_PER_DAY)]);
        }
      });
      dayInfo[idx].working?.forEach((r) => workingSpans.push(r));
    });
    return timelineHourRange({ mode: hoursMode, workingSpans, contentSpans });
  }, [lanes, laneItems, blocks, dayInfo, hoursMode]);

  const toggleHoursMode = useCallback((next: TimelineHoursMode) => {
    setHoursMode(next);
    setHoverSlot(null);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(HOURS_MODE_STORAGE_KEY, next);
      } catch {
        // ignore storage failures
      }
    }
  }, []);

  const gridHeight = (endHour - startHour) * HOUR_PX;
  const yOf = useCallback((min: number) => ((min - startHour * 60) / 60) * HOUR_PX, [startHour]);

  const hours = useMemo(() => Array.from({ length: endHour - startHour }, (_, i) => startHour + i), [startHour, endHour]);

  // Scroll to "now" or first working hour / appointment when switching date, view, or hoursMode.
  const firstScrollKey = `${view}-${format(currentDate, 'yyyy-MM-dd')}-${hoursMode}`;
  const scrolledFor = useRef('');
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || scrolledFor.current === firstScrollKey || lanes.length === 0) return;
    scrolledFor.current = firstScrollKey;
    const today = toBranchWall(Date.now(), calendarZone);
    const nowMin = today.getHours() * 60 + today.getMinutes();
    const todayShown = lanes.some((l) => l.isToday);
    let target = startHour * 60;
    const firstWorking = dayInfo.reduce<number>(
      (min, info) => (info.working && info.working[0] ? Math.min(min, info.working[0][0]) : min),
      Infinity,
    );
    if (todayShown && nowMin >= startHour * 60 && nowMin <= endHour * 60) {
      target = nowMin - 90;
    } else if (Number.isFinite(firstWorking)) {
      target = firstWorking - 30;
    } else {
      const firstStart = items
        .filter((i) => lanes.some((l) => sameDay(i.start, l.date)))
        .reduce((min, i) => Math.min(min, minutesIntoDay(i.start, startOfDay(new Date(i.start)).getTime())), Infinity);
      if (Number.isFinite(firstStart)) target = firstStart - 30;
    }
    el.scrollTop = Math.max(0, yOf(target));
  }, [firstScrollKey, lanes, items, dayInfo, startHour, endHour, yOf, calendarZone]);

  // Bring a booking that was just made into view, once it has loaded.
  const broughtInto = useRef<string | null>(null);
  const highlightShown = !!highlightId && items.some((i) => i.id === highlightId);
  useEffect(() => {
    if (!highlightId) broughtInto.current = null;
    if (!highlightShown || broughtInto.current === highlightId) return;
    broughtInto.current = highlightId;
    // The list (phone) and the grid are both in the page; only one is drawn.
    const cards = rootRef.current?.querySelectorAll<HTMLElement>('[data-booking]') ?? [];
    const card = Array.from(cards).find((c) => c.dataset.booking === highlightId && c.offsetParent);
    card?.scrollIntoView({ block: 'center', inline: 'nearest' });
  }, [highlightId, highlightShown]);

  // ---- Move logic ----------------------------------------------------------
  const latest = useRef({ lanes, laneItems, startHour, snap, items, allItems, blocks, dayInfo });
  useEffect(() => {
    latest.current = { lanes, laneItems, startHour, snap, items, allItems, blocks, dayInfo };
  });

  const buildCandidate = useCallback(
    (item: Entry, laneIdx: number, startMin: number) =>
      candidateFor({ lanes: latest.current.lanes, allItems: latest.current.allItems, blocks: latest.current.blocks }, item, laneIdx, startMin),
    [],
  );

  const flagConflict = useCallback((id: string, message: string) => {
    setConflicts((c) => ({ ...c, [id]: message }));
    window.setTimeout(() => {
      setConflicts((c) => {
        const { [id]: _drop, ...rest } = c;
        return rest;
      });
    }, 4000);
  }, []);

  const commitMove = useCallback(
    async (item: Entry, laneIdx: number, startMin: number) => {
      const { cand, conflict } = buildCandidate(item, laneIdx, startMin);
      const changedTime = cand.start !== item.start;
      const staffChanged = cand.staffId !== item.staffId;
      const resourceChanged = cand.resourceId !== item.resourceId;
      if (!changedTime && !staffChanged && !resourceChanged) return;
      if (conflict) {
        flagConflict(item.id, conflict.message);
        toast.error(`Can't move ${item.name}: ${conflict.message}`);
        setAnnounce(`Cannot move: ${conflict.message}`);
        return;
      }
      setOverrides((o) => ({
        ...o,
        [item.id]: { start: cand.start, end: cand.end, staffId: cand.staffId, resourceId: cand.resourceId },
      }));
      const body: Record<string, unknown> = {
        scheduledStart: fromBranchWall(new Date(cand.start), zoneFor(item.locationId)).toISOString(),
        scheduledEnd: fromBranchWall(new Date(cand.end), zoneFor(item.locationId)).toISOString(),
      };
      if (staffChanged) body.staffId = cand.staffId;
      if (resourceChanged) body.resourceId = cand.resourceId;
      const clearOverride = () =>
        setOverrides((o) => {
          const { [item.id]: _drop, ...rest } = o;
          return rest;
        });
      try {
        await fetchApi(`/appointments/${item.id}`, { method: 'PATCH', body: JSON.stringify(body) });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['appointments'] }),
          queryClient.invalidateQueries({ queryKey: ['schedule-view'] }),
        ]);
        clearOverride();
        const person = cand.staffId ? staffById.get(cand.staffId) : null;
        const away = person && awayText(person, new Date(cand.start), (cand.end - cand.start) / 60000);
        toast.success(`${item.name} moved to ${bookedText(new Date(cand.start))}`, {
          description: away ? `Please check: ${away}` : undefined,
        });
        setAnnounce(`Moved ${item.name} to ${format(cand.start, 'h:mm a')}`);
      } catch (err) {
        clearOverride();
        const message = err instanceof Error && err.message ? err.message : 'The change was rejected';
        flagConflict(item.id, message);
        toast.error(`Could not reschedule ${item.name}: ${message}`);
        setAnnounce(`Could not reschedule: ${message}`);
      }
    },
    [buildCandidate, flagConflict, queryClient, zoneFor, staffById],
  );

  const movable = (i: Entry) => !IMMOVABLE.has(i.status);

  const laneIndexAt = (clientX: number): number => {
    const refs = laneRefs.current;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < latest.current.lanes.length; i++) {
      const r = refs[i]?.getBoundingClientRect();
      if (!r) continue;
      if (clientX >= r.left && clientX <= r.right) return i;
      const dist = Math.min(Math.abs(clientX - r.left), Math.abs(clientX - r.right));
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    return best;
  };

  const pointerMinute = (laneIdx: number, clientY: number): number => {
    const r = laneRefs.current[laneIdx]?.getBoundingClientRect();
    const top = r?.top ?? 0;
    return latest.current.startHour * 60 + ((clientY - top) / HOUR_PX) * 60;
  };

  const startPointerDrag = (e: React.PointerEvent, item: Entry, laneIdx: number) => {
    if (e.button !== 0 || !movable(item)) return;
    e.stopPropagation();
    setHoverSlot(null);
    const lane = latest.current.lanes[laneIdx];
    const grab = pointerMinute(laneIdx, e.clientY) - minutesIntoDay(item.start, lane.date.getTime());
    const startX = e.clientX;
    const startY = e.clientY;
    const duration = (item.end - item.start) / 60000;
    let moved = false;
    let last: { laneIdx: number; startMin: number } = {
      laneIdx,
      startMin: minutesIntoDay(item.start, lane.date.getTime()),
    };

    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - startX, ev.clientY - startY) < DRAG_THRESHOLD_PX) return;
      moved = true;
      const li = laneIndexAt(ev.clientX);
      const raw = pointerMinute(li, ev.clientY) - grab;
      const startMin = clamp(snapMinutes(raw, latest.current.snap), 0, MINUTES_PER_DAY - duration);
      last = { laneIdx: li, startMin };
      setDrag({ id: item.id, laneIdx: li, startMin, mode: 'pointer' });
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
    const onUp = () => {
      cleanup();
      setDrag(null);
      if (moved) {
        suppressClick.current = true;
        window.setTimeout(() => (suppressClick.current = false), 0);
        void commitMove(item, last.laneIdx, last.startMin);
      }
    };
    const onCancel = () => {
      cleanup();
      setDrag(null);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  const dragIn: CalendarHandle['dragIn'] = (e, who, onDrop) => {
    if (e.button !== 0) return;
    const entry: Entry = {
      id: `waiting-${who.id}`,
      start: 0,
      end: who.minutes * 60000,
      // Looking at one person's week, a drop means a time with them.
      staffId: staffById.has(providerFilter) ? providerFilter : who.staffId,
      resourceId: null,
      status: 'CONFIRMED',
      locationId: who.locationId,
      raw: null,
      name: who.name,
      service: who.service,
      staffName: '',
      spaceName: '',
    };
    const [startX, startY] = [e.clientX, e.clientY];
    let moved = false;
    let over: { laneIdx: number; startMin: number } | null = null;

    const onMove = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - startX, ev.clientY - startY) < DRAG_THRESHOLD_PX) return;
      moved = true;
      setHoverSlot(null);
      setIncoming({ entry, x: ev.clientX, y: ev.clientY });
      const grid = scrollRef.current;
      const box = grid?.getBoundingClientRect();
      const inside =
        !!grid &&
        !!box &&
        ev.clientX >= box.left + GUTTER_PX &&
        ev.clientX <= box.right &&
        ev.clientY >= box.top &&
        ev.clientY <= box.bottom;
      if (!inside) {
        over = null;
        setDrag(null);
        return;
      }
      // Reach the hours above and below by holding near the edge.
      if (ev.clientY < box.top + EDGE_PX * 2) grid.scrollTop -= 12;
      else if (ev.clientY > box.bottom - EDGE_PX) grid.scrollTop += 12;
      const laneIdx = laneIndexAt(ev.clientX);
      const startMin = clamp(
        snapMinutes(pointerMinute(laneIdx, ev.clientY), latest.current.snap),
        0,
        MINUTES_PER_DAY - who.minutes,
      );
      over = { laneIdx, startMin };
      setDrag({ id: entry.id, laneIdx, startMin, mode: 'pointer' });
    };
    const stop = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('keydown', onKey);
      setDrag(null);
      setIncoming(null);
    };
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') stop();
    };
    const onUp = () => {
      stop();
      if (!over) return;
      const { cand, conflict } = buildCandidate(entry, over.laneIdx, over.startMin);
      if (conflict) {
        toast.error(`Can't book ${who.name} here: ${conflict.message}`);
        return;
      }
      onDrop(new Date(cand.start), { staffId: cand.staffId, resourceId: cand.resourceId });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('keydown', onKey);
  };
  useImperativeHandle(handle, () => ({ dragIn }));

  const onCardKeyDown = (e: React.KeyboardEvent, item: Entry, laneIdx: number) => {
    const lane = latest.current.lanes[laneIdx];
    const duration = (item.end - item.start) / 60000;
    if (!drag || drag.id !== item.id) {
      if (e.key === ' ' || e.key.toLowerCase() === 'm') {
        e.preventDefault();
        if (!movable(item)) {
          setAnnounce(`${item.name} cannot be moved`);
          return;
        }
        const startMin = minutesIntoDay(item.start, lane.date.getTime());
        setDrag({ id: item.id, laneIdx, startMin, mode: 'keyboard' });
        setAnnounce(
          `Moving ${item.name}, now ${format(item.start, 'h:mm a')}. Use arrow keys to change time or lane, Enter to confirm, Escape to cancel.`,
        );
      } else if (e.key === 'Enter') {
        e.preventDefault();
        onSelect(item.raw);
      }
      return;
    }
    // Keyboard move mode.
    const step = e.shiftKey ? 60 : latest.current.snap;
    let { laneIdx: li, startMin } = drag;
    let handled = true;
    switch (e.key) {
      case 'ArrowUp':
        startMin -= step;
        break;
      case 'ArrowDown':
        startMin += step;
        break;
      case 'ArrowLeft':
        li = Math.max(0, li - 1);
        break;
      case 'ArrowRight':
        li = Math.min(latest.current.lanes.length - 1, li + 1);
        break;
      case 'Enter':
        e.preventDefault();
        setDrag(null);
        void commitMove(item, drag.laneIdx, drag.startMin);
        return;
      case 'Escape':
        e.preventDefault();
        setDrag(null);
        setAnnounce('Move cancelled');
        return;
      default:
        handled = false;
    }
    if (!handled) return;
    e.preventDefault();
    startMin = clamp(snapMinutes(startMin, latest.current.snap), 0, MINUTES_PER_DAY - duration);
    setDrag({ id: item.id, laneIdx: li, startMin, mode: 'keyboard' });
    const { cand, conflict } = buildCandidate(item, li, startMin);
    const target = latest.current.lanes[li];
    setAnnounce(
      `${format(cand.start, 'h:mm a')} in ${target.label}${conflict ? `. Conflict: ${conflict.message}` : ''}`,
    );
  };

  // ---- Empty-grid interactions ----------------------------------------------
  const onLanePointerMove = (e: React.PointerEvent<HTMLDivElement>, laneIdx: number) => {
    if (drag || selection || e.pointerType === 'touch') return;
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('[data-cal-card="true"]')) {
      if (hoverSlot !== null) setHoverSlot(null);
      return;
    }

    const cur = latest.current;
    const lane = cur.lanes[laneIdx];
    const info = cur.dayInfo[laneIdx];
    if (!lane || !info) return;

    const rawMin = pointerMinute(laneIdx, e.clientY);
    const resolved = resolveVacantHoverSlot({
      rawMin,
      snap: cur.snap,
      previewDuration: cur.snap,
      dayStartMs: lane.date.getTime(),
      laneItems: cur.laneItems[laneIdx] || [],
      blocks: cur.blocks,
      candidateContext: {
        staffId: lane.patch.staffId ?? null,
        resourceId: lane.patch.resourceId ?? null,
        locationId: activeLocationId && activeLocationId !== 'all' ? activeLocationId : null,
      },
    });
    if (!resolved) {
      if (hoverSlot !== null) setHoverSlot(null);
      return;
    }

    const outsideHours = isOutsideWorkingRanges(resolved.startMin, resolved.endMin, info.bookable);
    const conflictMessage = resolved.conflict?.message;

    setHoverSlot((prev) => {
      if (
        prev &&
        prev.laneIdx === laneIdx &&
        prev.startMin === resolved.startMin &&
        prev.endMin === resolved.endMin &&
        prev.isVacant === resolved.isVacant &&
        prev.outsideHours === outsideHours &&
        prev.conflictMessage === conflictMessage
      ) {
        return prev;
      }
      return {
        laneIdx,
        startMin: resolved.startMin,
        endMin: resolved.endMin,
        isVacant: resolved.isVacant,
        outsideHours,
        conflictMessage,
      };
    });
  };

  const blockLocationId =
    activeLocationId && activeLocationId !== 'all'
      ? activeLocationId
      : locations.length === 1
        ? (locations[0].id as string)
        : null;

  const onLanePointerDown = (e: React.PointerEvent<HTMLDivElement>, laneIdx: number) => {
    if (e.button !== 0 || e.target !== e.currentTarget) return;
    const curSnap = latest.current.snap;
    const rawMin = pointerMinute(laneIdx, e.clientY);
    const matchingHover =
      hoverSlot && hoverSlot.laneIdx === laneIdx && hoverSlot.isVacant ? hoverSlot.startMin : null;
    const anchor =
      matchingHover ??
      clamp(Math.floor(clamp(rawMin, 0, MINUTES_PER_DAY - 1) / curSnap) * curSnap, 0, MINUTES_PER_DAY - curSnap);
    setHoverSlot(null);
    const startY = e.clientY;
    let current = anchor + curSnap;
    let dragged = false;
    setSelection({ laneIdx, a: anchor, b: current });

    const onMove = (ev: PointerEvent) => {
      if (!dragged && Math.abs(ev.clientY - startY) < DRAG_THRESHOLD_PX) return;
      dragged = true;
      const raw = snapMinutes(pointerMinute(laneIdx, ev.clientY), latest.current.snap);
      current = clamp(raw, 0, MINUTES_PER_DAY);
      setSelection({ laneIdx, a: anchor, b: current });
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
    const onCancel = () => {
      cleanup();
      setSelection(null);
    };
    const onUp = () => {
      cleanup();
      setSelection(null);
      const lane = latest.current.lanes[laneIdx];
      if (!dragged) {
        const startMs = lane.date.getTime() + anchor * 60000;
        const probe: CalItem = {
          id: '__probe',
          start: startMs,
          end: startMs + latest.current.snap * 60000,
          staffId: lane.patch.staffId ?? null,
          resourceId: lane.patch.resourceId ?? null,
          status: 'CONFIRMED',
          locationId: activeLocationId && activeLocationId !== 'all' ? activeLocationId : null,
        };
        const c = detectConflict(probe, [], latest.current.blocks);
        if (c) {
          setOpenBlock(latest.current.blocks.find((b) => b.id === c.withId) ?? null);
          return;
        }
        onCreateAt(new Date(startMs), lane.patch);
        return;
      }
      const lo = Math.min(anchor, current);
      const hi = Math.max(anchor, current);
      if (hi - lo < latest.current.snap) return;
      if (!canBlock) {
        toast.info('Only an owner or admin can block time for the whole branch.');
        return;
      }
      if (!blockLocationId) {
        toast.error('Choose one location at the top of the page to block time there.');
        return;
      }
      setBlockDraft({
        start: new Date(lane.date.getTime() + lo * 60000),
        end: new Date(lane.date.getTime() + hi * 60000),
      });
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
  };

  const submitBlockOff = async (v: BlockOffValues) => {
    const locationId = blockLocationId;
    if (!locationId) return;
    setBlockSaving(true);
    try {
      const made = await fetchApi<{ count: number; booked: number }>('/block-offs', {
        method: 'POST',
        body: JSON.stringify({
          locationId,
          startTime: fromBranchWall(v.start, zoneFor(locationId)).toISOString(),
          endTime: fromBranchWall(v.end, zoneFor(locationId)).toISOString(),
          reason: v.reason || undefined,
          repeat: v.repeat,
        }),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['block-offs'] }),
        queryClient.invalidateQueries({ queryKey: ['schedule-view'] }),
      ]);
      const [count, booked] = [made?.count ?? 1, made?.booked ?? 0];
      toast.success(
        count > 1
          ? `Time blocked on ${count} days, until ${format(new Date(`${v.repeat!.until}T00:00`), 'd MMM yyyy')}`
          : `Time blocked on ${bookedText(v.start)}`,
        {
          duration: booked ? 10000 : undefined,
          description: booked
            ? `${booked} ${booked === 1 ? 'booking is' : 'bookings are'} already in that time and ${booked === 1 ? 'stays' : 'stay'}. Move ${booked === 1 ? 'it' : 'them'} if needed.`
            : undefined,
        },
      );
      setBlockDraft(null);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'Could not block off this time');
    } finally {
      setBlockSaving(false);
    }
  };

  const mayRemove = (b: CalBlock) => b.kind === 'blocked-appointment' || canBlock;
  const removeBlock = async (andLater: boolean) => {
    if (!openBlock) return;
    setBlockSaving(true);
    try {
      const res = await fetchApi<{ count?: number }>(
        openBlock.kind === 'blocked-appointment'
          ? `/appointments/${openBlock.id}/blocked-time`
          : `/block-offs/${openBlock.id}${andLater ? '?also=later' : ''}`,
        { method: 'DELETE' },
      );
      await queryClient.invalidateQueries({ queryKey: ['schedule-view'] });
      const count = res?.count ?? 1;
      toast.success(count > 1 ? `${count} blocked times removed` : 'Blocked time removed');
      setOpenBlock(null);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'Could not remove this blocked time');
    } finally {
      setBlockSaving(false);
    }
  };

  // ---- Agenda (mobile) -------------------------------------------------------
  const agendaGroups: AgendaGroup[] = useMemo(() => {
    const days = view === 'week' ? weekDays : [startOfDay(currentDate)];
    return days.map((d) => {
      const dayItems = items.filter((i) => sameDay(i.start, d) && providerOk(i));
      const dayBlocks = blocks.filter((b) => b.start < d.getTime() + 86400000 && b.end > d.getTime());
      const entries = [
        ...dayItems.map((i) => ({
          id: i.id,
          start: i.start,
          end: i.end,
          title: i.name,
          subtitle: i.service,
          provider: i.staffName || undefined,
          status: i.status,
          raw: i.raw,
        })),
        ...dayBlocks.map((b) => ({
          id: `block-${b.id}`,
          start: Math.max(b.start, d.getTime()),
          end: Math.min(b.end, d.getTime() + 86400000),
          title: blockLabel(b),
          isBlock: true,
          raw: b,
        })),
      ].sort((a, b) => a.start - b.start);
      const date = format(d, 'yyyy-MM-dd');
      const off = staff
        .filter((s) => (providerFilter === 'ALL' || s.id === providerFilter) && personRangesForDay(s, d.getDay(), date)?.length === 0)
        .map((s) => s.name as string);
      return {
        key: d.toISOString(),
        // On a day the branch is closed everyone is off; that needs no list of names.
        note: off.length && off.length < staff.length ? `Off: ${off.join(', ')}` : undefined,
        label: format(d, 'EEEE, MMM d'),
        isToday: sameDay(now, d),
        entries,
      };
    });
  }, [view, weekDays, currentDate, items, blocks, providerOk, now, staff, providerFilter]);

  // ---- Render ------------------------------------------------------------------
  const nowMin = (() => {
    const d = new Date(now);
    return d.getHours() * 60 + d.getMinutes();
  })();

  const dragItem = drag ? (items.find((i) => i.id === drag.id) ?? incoming?.entry ?? null) : null;
  const dragPreview = drag && dragItem ? candidateFor({ lanes, allItems, blocks }, dragItem, drag.laneIdx, drag.startMin) : null;

  const columns = `${GUTTER_PX}px repeat(${lanes.length}, minmax(${view === 'week' ? 112 : 168}px, 1fr))`;
  const minWidth = GUTTER_PX + lanes.length * (view === 'week' ? 112 : 168);

  return (
    <div ref={rootRef} className={cn(fillHeight ? 'flex h-full min-h-0 flex-col gap-2' : 'space-y-3', className)}>
      {/* Controls */}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {extraFilters}
        <div className="w-36 sm:w-40">
          <Select
            value={providerFilter}
            onValueChange={(v) => setProviderFilter(v ?? 'ALL')}
            placeholder="All providers"
            className="h-8 rounded-lg text-xs"
            aria-label="Filter by provider"
          >
            <SelectItem value="ALL">All providers</SelectItem>
            {eligibleStaff.map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
            <SelectItem value="NONE">Unassigned</SelectItem>
          </Select>
        </div>
        {(hasExtraFilters || providerFilter !== 'ALL') && (
          <button
            type="button"
            onClick={() => {
              setProviderFilter('ALL');
              onResetFilters?.();
            }}
            className="h-8 cursor-pointer rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-on-surface-variant transition-colors hover:bg-muted hover:text-on-surface"
          >
            Reset
          </button>
        )}
        <div className="ml-auto hidden items-center gap-1.5 md:flex">
          {view === 'day' && (
            <div role="group" aria-label="Group lanes by" className="flex items-center gap-0.5 rounded-lg border border-border bg-surface-container-low p-0.5">
              {(['provider', 'space'] as GroupBy[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  aria-pressed={groupBy === g}
                  onClick={() => setGroupBy(g)}
                  className={cn(
                    'rounded-md px-2 py-1 text-xs font-semibold capitalize transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                    groupBy === g ? 'bg-primary text-primary-foreground shadow-xs' : 'text-on-surface-variant hover:text-on-surface',
                  )}
                >
                  By {g}
                </button>
              ))}
            </div>
          )}
          <div
            role="group"
            aria-label="Timeline hours"
            title="Switch between operational hours and full 24-hour timeline"
            className="flex items-center gap-0.5 rounded-lg border border-border bg-surface-container-low p-0.5"
          >
            {(
              [
                { id: 'operating', label: 'Open hours' },
                { id: '24h', label: '24h' },
              ] as { id: TimelineHoursMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={hoursMode === opt.id}
                onClick={() => toggleHoursMode(opt.id)}
                className={cn(
                  'rounded-md px-2 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                  hoursMode === opt.id
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div role="group" aria-label="Move bookings in steps of" className="flex items-center gap-0.5 rounded-lg border border-border bg-surface-container-low p-0.5">
            <span className="px-2 text-xs font-medium text-on-surface-variant">Step</span>
            {SNAP_OPTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={snap === s}
                    onClick={() => {
                      const next = normalizeSnap(s);
                      setSnap(next);
                      setHoverSlot(null);
                    }}
                    className={cn(
                      'cursor-pointer rounded-md px-2 py-1 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50',
                      snap === s ? 'bg-primary text-primary-foreground shadow-xs' : 'text-on-surface-variant hover:text-on-surface',
                    )}
                  >
                    {s}m
                  </button>
            ))}
          </div>
          <span
            tabIndex={0}
            role="note"
            aria-label="Drag a card to reschedule. Drag across empty time to block it off, click to book. Keyboard: focus a card, Space to move, arrows to adjust, Enter to confirm."
            title="Drag a card to reschedule. Drag across empty time to block it off, click to book. Keyboard: focus a card, Space to move, arrows to adjust, Enter to confirm."
            className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-card text-on-surface-variant hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50 cursor-help"
          >
            <HelpCircle className="size-3.5" aria-hidden />
          </span>
        </div>
      </div>

      {/* Mobile agenda */}
      <AgendaList groups={agendaGroups} onSelect={onSelect} onSelectBlock={setOpenBlock} highlightId={highlightId} className="md:hidden" />

      {/* Time grid */}
      <div
        className={cn(
          'hidden overflow-hidden rounded-xl border border-border bg-card shadow-xs',
          fillHeight ? 'md:flex md:min-h-0 md:flex-1 md:flex-col' : 'md:block',
        )}
      >
        <div
          ref={scrollRef}
          tabIndex={0}
          role="region"
          aria-label="Schedule"
          className={cn(
            'overflow-auto custom-scrollbar',
            fillHeight ? 'min-h-0 flex-1' : 'max-h-[calc(100vh-18rem)] min-h-[420px]',
          )}
        >
          <div style={{ minWidth }}>
            {/* Lane headers */}
            <div className="sticky top-0 z-20 grid border-b border-border bg-surface-container-lowest" style={{ gridTemplateColumns: columns }}>
              <div className="sticky left-0 z-30 border-r border-border bg-surface-container-lowest" />
              {lanes.map((l, idx) => (
                <div
                  key={l.key}
                  className={cn(
                    'min-w-0 border-r border-border px-3 py-2.5 last:border-r-0',
                    l.isToday && view === 'week' && 'bg-primary/5',
                  )}
                >
                  <div className="flex items-center gap-2">
                    {view === 'day' && (
                      <span
                        className="size-2.5 shrink-0 rounded-full bg-outline"
                        style={l.color ? { backgroundColor: l.color } : undefined}
                        aria-hidden
                      />
                    )}
                    <div className="min-w-0">
                      <p className={cn('truncate text-sm font-semibold', l.isToday && view === 'week' ? 'text-primary' : 'text-on-surface')}>
                        {l.label}
                      </p>
                      <p className="truncate text-xs text-on-surface-variant">
                        {dayInfo[idx].dayOff ? (
                          <span className="font-semibold text-warning">Day off · </span>
                        ) : (
                          l.sub && `${l.sub} · `
                        )}
                        {laneItems[idx].filter((i) => isBooking(i.status)).length} booked
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Body */}
            <div className="grid" style={{ gridTemplateColumns: columns }}>
              <div className="sticky left-0 z-10 border-r border-border bg-surface-container-lowest" style={{ height: gridHeight }}>
                <div className="relative h-full">
                  {hours.map((h, i) => (
                    <span
                      key={h}
                      className="absolute right-2 text-xs tabular-nums text-on-surface-variant"
                      style={{ top: i * HOUR_PX, transform: i === 0 ? undefined : 'translateY(-50%)' }}
                    >
                      {hourLabel(h)}
                    </span>
                  ))}
                  {hoverSlot && !drag && !selection && hoverSlot.startMin >= startHour * 60 && hoverSlot.startMin <= endHour * 60 && (
                    <span
                      aria-hidden
                      className="pointer-events-none absolute right-1 z-20 rounded border border-outline/70 bg-surface-container-lowest px-1.5 py-0.5 text-xs font-semibold tabular-nums text-on-surface shadow-sm"
                      style={{
                        top: clamp(yOf(hoverSlot.startMin), 8, gridHeight - 10),
                        transform: 'translateY(-50%)',
                      }}
                    >
                      {format(
                        new Date(
                          (lanes[hoverSlot.laneIdx]?.date.getTime() ?? startOfDay(currentDate).getTime()) +
                            hoverSlot.startMin * 60000,
                        ),
                        'h:mm a',
                      )}
                    </span>
                  )}
                </div>
              </div>

              {lanes.map((lane, laneIdx) => {
                const info = dayInfo[laneIdx];
                const placed = packOverlaps(laneItems[laneIdx]);
                const dayEnd = lane.date.getTime() + 86400000;
                const laneBlocks = blocks.filter((b) => b.start < dayEnd && b.end > lane.date.getTime() && lane.blockMatch(b));
                return (
                  <div
                    key={lane.key}
                    ref={(el) => {
                      laneRefs.current[laneIdx] = el;
                    }}
                    role="group"
                    aria-label={`${lane.label}, ${format(lane.date, 'EEEE d MMMM')}`}
                    onPointerMove={(e) => onLanePointerMove(e, laneIdx)}
                    onPointerLeave={() => {
                      setHoverSlot((prev) => (prev?.laneIdx === laneIdx ? null : prev));
                    }}
                    onPointerDown={(e) => onLanePointerDown(e, laneIdx)}
                    className={cn(
                      'relative cursor-crosshair select-none border-r border-border last:border-r-0',
                      lane.isToday && view === 'week' && 'bg-primary/[0.03]',
                    )}
                    style={{
                      height: gridHeight,
                      backgroundImage: [
                        'linear-gradient(to bottom, var(--color-border) 1px, transparent 1px)',
                        'linear-gradient(to bottom, color-mix(in srgb, var(--color-border) 35%, transparent) 1px, transparent 1px)',
                      ].join(', '),
                      backgroundSize: `100% ${HOUR_PX}px, 100% ${(snap / 60) * HOUR_PX}px`,
                    }}
                  >
                    {/* Outside operational hours shading */}
                    {info.closed.map(([s, e], i) => {
                      const top = clamp(yOf(s), 0, gridHeight);
                      const bottom = clamp(yOf(e), 0, gridHeight);
                      const bandH = bottom - top;
                      if (bandH <= 0) return null;
                      return (
                        <div
                          key={`closed-${i}`}
                          aria-hidden
                          className="pointer-events-none absolute inset-x-0 border-y border-border/50 bg-muted/50"
                          style={{
                            top,
                            height: bandH,
                            backgroundImage:
                              'repeating-linear-gradient(-45deg, transparent 0 8px, color-mix(in srgb, var(--color-outline-variant) 30%, transparent) 8px 9px)',
                          }}
                        >
                          {laneIdx === 0 && bandH >= 44 && (
                            <span className="m-1.5 inline-block rounded bg-surface-container-lowest/80 px-1.5 py-0.5 text-xs font-medium text-on-surface-variant/85">
                              Outside hours
                            </span>
                          )}
                        </div>
                      );
                    })}

                    {/* The branch is open, but this person is not in */}
                    {info.away.map(([s, e], i) => {
                      const top = clamp(yOf(s), 0, gridHeight);
                      const bandH = clamp(yOf(e), 0, gridHeight) - top;
                      if (bandH <= 0) return null;
                      const what = info.dayOff ? 'Day off' : 'Not in';
                      return (
                        <div
                          key={`away-${i}`}
                          role="img"
                          aria-label={`${lane.person.name}: ${what.toLowerCase()}, ${timeRange(info.dayStart + s * 60000, info.dayStart + e * 60000)}`}
                          className="pointer-events-none absolute inset-x-0 border-y border-warning/25 bg-warning-soft/60"
                          style={{ top, height: bandH }}
                        >
                          {bandH >= 24 && (
                            <span className="m-1 inline-block rounded bg-surface-container-lowest/85 px-1.5 py-0.5 text-xs font-medium text-on-surface-variant">
                              {what}
                            </span>
                          )}
                        </div>
                      );
                    })}

                    {/* Block-offs, breaks and closures */}
                    {laneBlocks.map((b) => {
                      const s = clamp(minutesIntoDay(b.start, lane.date.getTime()), 0, MINUTES_PER_DAY);
                      const e = clamp(minutesIntoDay(b.end, lane.date.getTime()), 0, MINUTES_PER_DAY);
                      const top = clamp(yOf(s), 0, gridHeight);
                      const bottom = clamp(yOf(e), 0, gridHeight);
                      if (bottom <= top) return null;
                      return (
                        <div
                          key={b.id}
                          role="group"
                          aria-label={`${blockLabel(b)}, not bookable, ${timeRange(b.start, b.end)}`}
                          title={`${blockLabel(b)}\n${timeRange(b.start, b.end)}`}
                          className="pointer-events-none absolute inset-x-0 z-[1] overflow-hidden border-y border-outline-variant bg-surface-container/60"
                          style={{
                            top,
                            height: bottom - top,
                            backgroundImage:
                              'repeating-linear-gradient(135deg, transparent 0 6px, var(--color-outline-variant) 6px 7px)',
                          }}
                        >
                          <button
                            type="button"
                            onPointerDown={(ev) => ev.stopPropagation()}
                            onClick={() => setOpenBlock(b)}
                            className="pointer-events-auto m-1 inline-block max-w-[calc(100%-0.5rem)] cursor-pointer truncate rounded bg-surface-container-lowest/90 px-1.5 py-0.5 text-xs font-semibold text-on-surface-variant hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {blockLabel(b)}
                          </button>
                        </div>
                      );
                    })}

                    {/* Appointment cards */}
                    {laneItems[laneIdx].map((item) => {
                      const pos = placed.get(item.id) ?? { col: 0, cols: 1 };
                      const s = minutesIntoDay(item.start, lane.date.getTime());
                      const e = minutesIntoDay(item.end, lane.date.getTime());
                      const top = clamp(yOf(s), 0, gridHeight);
                      const height = Math.max(MIN_CARD_PX, clamp(yOf(e), 0, gridHeight) - top);
                      const colors = getCalendarColors(item.status);
                      const isDragging = drag?.id === item.id;
                      const conflictMsg = conflicts[item.id];
                      const saving = !!overrides[item.id];
                      const outsideHours = isOutsideWorkingRanges(s, e, info.bookable);
                      const compact = height < 44 || pos.cols > 2;
                      const label = [
                        item.name,
                        item.service,
                        timeRange(item.start, item.end),
                        outsideHours && 'outside operational hours',
                        item.staffName && `with ${item.staffName}`,
                        item.spaceName && `in ${item.spaceName}`,
                        item.status.replace(/_/g, ' ').toLowerCase(),
                        conflictMsg && `conflict: ${conflictMsg}`,
                      ]
                        .filter(Boolean)
                        .join(', ');
                      return (
                        <div
                          key={item.id}
                          data-cal-card="true"
                          data-booking={item.id}
                          role="button"
                          tabIndex={0}
                          aria-label={label}
                          aria-roledescription={movable(item) ? 'movable appointment' : undefined}
                          aria-pressed={isDragging && drag?.mode === 'keyboard' ? true : undefined}
                          title={conflictMsg ? `Conflict: ${conflictMsg}` : `${item.name}\n${timeRange(item.start, item.end)}${outsideHours ? ' · Outside hours' : ''}`}
                          onPointerDown={(ev) => startPointerDrag(ev, item, laneIdx)}
                          onKeyDown={(ev) => onCardKeyDown(ev, item, laneIdx)}
                          onBlur={() => {
                            if (drag?.id === item.id && drag.mode === 'keyboard') setDrag(null);
                          }}
                          onClick={() => {
                            if (suppressClick.current) return;
                            onSelect(item.raw);
                          }}
                          className={cn(
                            'absolute z-[5] cursor-pointer overflow-hidden rounded-lg border border-l-4 px-1.5 py-1 text-left shadow-sm transition-[box-shadow,opacity] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/60',
                            colors.bg,
                            colors.border,
                            colors.accent,
                            movable(item) && 'cursor-grab touch-none active:cursor-grabbing',
                            isDragging && 'opacity-40',
                            saving && 'opacity-70',
                            (selectedId === item.id || highlightId === item.id) && 'ring-2 ring-primary',
                            conflictMsg && 'border-danger ring-2 ring-danger',
                          )}
                          style={{
                            top,
                            height: height - 1,
                            left: `calc(${(pos.col / pos.cols) * 100}% + 2px)`,
                            width: `calc(${100 / pos.cols}% - 4px)`,
                          }}
                        >
                          <div className="flex items-center gap-1">
                            {conflictMsg ? (
                              <AlertTriangle className="size-3 shrink-0 text-danger" aria-hidden />
                            ) : (
                              movable(item) && <GripVertical className="size-3 shrink-0 text-on-surface-variant/60" aria-hidden />
                            )}
                            <p className="truncate text-xs font-semibold text-on-surface">{item.name}</p>
                            {outsideHours && !compact && (
                              <span className="ml-auto shrink-0 rounded bg-amber-500/15 px-1 py-0.5 text-xs font-semibold uppercase tracking-wide text-amber-500">
                                Off-hours
                              </span>
                            )}
                          </div>
                          {!compact && (
                            <>
                              <p className="truncate text-xs text-on-surface-variant">
                                {format(item.start, 'h:mm')} - {format(item.end, 'h:mm a')}
                              </p>
                              {item.service && <p className="truncate text-xs text-on-surface-variant">{item.service}</p>}
                              {conflictMsg && <p className="truncate text-xs font-semibold text-danger">Conflict</p>}
                            </>
                          )}
                          {compact && height >= 34 && pos.cols <= 2 && (
                            <p className="truncate text-xs text-on-surface-variant">{format(item.start, 'h:mm a')}</p>
                          )}
                        </div>
                      );
                    })}

                    {/* Interactive white wireline hover slot preview */}
                    {hoverSlot && hoverSlot.laneIdx === laneIdx && !drag && !selection && (() => {
                      const top = clamp(yOf(hoverSlot.startMin), 0, gridHeight);
                      const bottom = clamp(yOf(hoverSlot.endMin), 0, gridHeight);
                      const slotHeight = Math.max(6, bottom - top);
                      const startDate = new Date(lane.date.getTime() + hoverSlot.startMin * 60000);
                      const endDate = new Date(lane.date.getTime() + hoverSlot.endMin * 60000);
                      const mins = hoverSlot.endMin - hoverSlot.startMin;

                      if (!hoverSlot.isVacant) {
                        return (
                          <div
                            aria-hidden
                            className="pointer-events-none absolute inset-x-1 z-[4] border-t border-dashed border-outline/80"
                            style={{ top }}
                          >
                            <span className="mt-0.5 inline-block rounded border border-border bg-surface-container-lowest/95 px-1.5 py-0.5 text-xs font-medium tabular-nums text-on-surface-variant shadow-xs">
                              {format(startDate, 'h:mm a')} · {hoverSlot.conflictMessage || 'Unavailable'}
                            </span>
                          </div>
                        );
                      }

                      const labelInside = slotHeight >= 22;
                      return (
                        <div
                          aria-hidden
                          className="pointer-events-none absolute inset-x-1 z-[4] rounded-md border-2 border-dashed border-outline bg-surface-container-high/55"
                          style={{ top, height: slotHeight }}
                        >
                          <div
                            className={cn(
                              'flex items-center justify-between gap-1.5 px-2 text-xs font-semibold tabular-nums text-on-surface',
                              labelInside
                                ? 'h-full'
                                : 'absolute left-1.5 -top-6 rounded-md border border-outline/70 bg-surface-container-lowest/95 px-2 py-0.5 shadow-sm',
                            )}
                          >
                            <span className="truncate">
                              + {format(startDate, 'h:mm')}–{format(endDate, 'h:mm a')}
                            </span>
                            <span className="flex shrink-0 items-center gap-1 text-xs font-medium text-on-surface-variant">
                              <span>{mins}m</span>
                              {hoverSlot.outsideHours && (
                                <span className="rounded bg-amber-500/15 px-1 py-0.5 text-xs uppercase text-amber-500">
                                  Off-hours
                                </span>
                              )}
                            </span>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Drag / keyboard move preview */}
                    {dragPreview && drag && dragItem && drag.laneIdx === laneIdx && (
                      <div
                        aria-hidden
                        className={cn(
                          'pointer-events-none absolute inset-x-1 z-[18] overflow-hidden rounded-lg border-2 border-dashed px-1.5 py-1 text-xs font-semibold',
                          dragPreview.conflict
                            ? 'border-danger bg-danger-soft text-danger'
                            : 'border-primary bg-primary/15 text-primary',
                        )}
                        style={{
                          top: clamp(yOf(drag.startMin), 0, gridHeight),
                          height: Math.max(
                            MIN_CARD_PX,
                            ((dragItem.end - dragItem.start) / 3600000) * HOUR_PX - 1,
                          ),
                        }}
                      >
                        <p className="truncate">{format(dragPreview.cand.start, 'h:mm a')}</p>
                        <p className="truncate font-medium">
                          {dragPreview.conflict ? `Conflict: ${dragPreview.conflict.message}` : dragItem.name}
                        </p>
                      </div>
                    )}

                    {/* New block-off / slot selection */}
                    {selection && selection.laneIdx === laneIdx && selection.a !== selection.b && (
                      <div
                        aria-hidden
                        className="pointer-events-none absolute inset-x-1 z-[18] rounded-lg border-2 border-dashed border-outline bg-surface-container-high/70 px-1.5 py-1 text-xs font-semibold text-on-surface-variant"
                        style={{
                          top: yOf(Math.min(selection.a, selection.b)),
                          height: Math.max(8, Math.abs(yOf(selection.b) - yOf(selection.a))),
                        }}
                      >
                        Block {format(new Date(lane.date.getTime() + Math.min(selection.a, selection.b) * 60000), 'h:mm a')} -{' '}
                        {format(new Date(lane.date.getTime() + Math.max(selection.a, selection.b) * 60000), 'h:mm a')}
                      </div>
                    )}

                    {/* Current time */}
                    {lane.isToday && nowMin >= startHour * 60 && nowMin <= endHour * 60 && (
                      <div
                        aria-hidden
                        className="pointer-events-none absolute inset-x-0 z-[15] border-t-2 border-danger"
                        style={{ top: yOf(nowMin) }}
                      >
                        {laneIdx === 0 && <span className="absolute -left-1 -top-[5px] size-2 rounded-full bg-danger" />}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        {isLoading && <div className="h-0.5 w-full animate-pulse bg-primary/50" />}
      </div>

      <div className="sr-only" role="status" aria-live="polite">
        {announce}
      </div>

      <BlockOffDialog
        draft={blockDraft}
        submitting={blockSaving}
        onCancel={() => setBlockDraft(null)}
        onSubmit={submitBlockOff}
      />
      <BlockDetailsDialog
        block={openBlock}
        title={openBlock ? blockLabel(openBlock) : ''}
        canRemove={!!openBlock && mayRemove(openBlock)}
        busy={blockSaving}
        onClose={() => setOpenBlock(null)}
        onRemove={(andLater) => void removeBlock(andLater)}
      />

      {/* Follows the pointer until it is over the grid */}
      {incoming && !drag && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-[150] max-w-52 rounded-lg border-2 border-dashed border-primary bg-surface-container-lowest px-2 py-1 text-xs font-semibold text-primary shadow-lg"
          style={{ left: incoming.x + 10, top: incoming.y + 6 }}
        >
          <p className="truncate">{incoming.entry.name}</p>
          <p className="truncate font-medium text-on-surface-variant">Drop on a time</p>
        </div>
      )}
    </div>
  );
}
