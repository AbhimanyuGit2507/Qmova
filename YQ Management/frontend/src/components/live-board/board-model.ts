import {
  getLateInfo,
  getStepProgression,
  getSteps,
  isEffectivelyInService,
  isPureAppointment,
} from '../visit-sheet/helpers.ts';

/**
 * Pure rules for the Live Board: which column a visit or booking sits in,
 * for the Flow view (Booked, Waiting, In Service, Done) and the Stage view
 * (one column per stage of a single offering).
 */

export type FlowColumnId = 'booked' | 'waiting' | 'inService' | 'done';

export const FLOW_COLUMNS: { id: FlowColumnId; label: string }[] = [
  { id: 'booked', label: 'Booked' },
  { id: 'waiting', label: 'Waiting' },
  { id: 'inService', label: 'In Service' },
  { id: 'done', label: 'Done' },
];

/** Not shown on the board: cancelled, no-show and requests still waiting for approval. */
const HIDDEN_STATES = ['CANCELLED', 'NO_SHOW', 'MISSED', 'REJECTED', 'ABANDONED', 'PENDING_APPROVAL', 'BLOCKED'];
const BOOKED_STATES = ['SCHEDULED', 'CREATED', 'CONFIRMED', 'RESCHEDULED', 'PENDING_PAYMENT', 'PENDING_VERIFICATION'];
const OPEN_BOOKING_STATUSES = ['SCHEDULED', 'CONFIRMED', 'RESCHEDULED'];

const stateOf = (v: AnyFixMe): string => v?.currentState || v?.status || '';

export function flowColumnOf(v: AnyFixMe): FlowColumnId | null {
  const state = stateOf(v);
  if (state === 'COMPLETED') return 'done';
  if (!state || HIDDEN_STATES.includes(state)) return null;
  if (isPureAppointment(v)) {
    if (state === 'IN_PROGRESS') return 'inService';
    return state === 'CHECKED_IN' ? 'waiting' : 'booked';
  }
  if (isEffectivelyInService(v, getLateInfo(v), getStepProgression(v))) return 'inService';
  if (BOOKED_STATES.includes(state)) return 'booked';
  return 'waiting';
}

/** Bookings made at the desk have no visit row until check-in: show them as Booked cards. */
export function bookingsWithoutVisit(appointments: AnyFixMe[], visits: AnyFixMe[]): AnyFixMe[] {
  const linked = new Set(visits.map((v) => v.appointmentId).filter(Boolean));
  return appointments
    .filter((a) => a?.id && !linked.has(a.id) && OPEN_BOOKING_STATUSES.includes(a.status))
    .map((a) => ({ ...a, _type: 'Appointment', currentState: a.status, scheduledTime: a.scheduledStart }));
}

const ms = (d: unknown) => (d ? new Date(d as string).getTime() : 0);

/** Booked by start time; waiting by priority, then arrival; done newest first. */
function compareIn(col: FlowColumnId) {
  return (a: AnyFixMe, b: AnyFixMe) => {
    if (col === 'done') return ms(b.completedAt || b.updatedAt) - ms(a.completedAt || a.updatedAt);
    if (col === 'booked') return ms(a.scheduledTime || a.createdAt) - ms(b.scheduledTime || b.createdAt);
    const p = (b.priority || 0) - (a.priority || 0);
    if (p !== 0) return p;
    const at = (v: AnyFixMe) => ms(v.serviceStart || v.waitingStart || v.checkInTime || v.scheduledTime || v.createdAt);
    return at(a) - at(b);
  };
}

export interface BoardFilters {
  search?: string;
  serviceId?: string | null;
}

export function matchesFilters(v: AnyFixMe, f: BoardFilters): boolean {
  if (f.serviceId && (v.serviceId || v.service?.id) !== f.serviceId) return false;
  const q = f.search?.trim().toLowerCase();
  if (!q) return true;
  return [v.customer?.name, v.customerName, v.customer?.phone, v.displayId, v.ticketNumber]
    .filter(Boolean)
    .some((s) => String(s).toLowerCase().includes(q));
}

export function groupByFlow(items: AnyFixMe[], f: BoardFilters = {}): Record<FlowColumnId, AnyFixMe[]> {
  const out: Record<FlowColumnId, AnyFixMe[]> = { booked: [], waiting: [], inService: [], done: [] };
  for (const v of items) {
    if (!matchesFilters(v, f)) continue;
    const col = flowColumnOf(v);
    if (col) out[col].push(v);
  }
  for (const c of FLOW_COLUMNS) out[c.id].sort(compareIn(c.id));
  return out;
}

// ── Stage view ───────────────────────────────────────────────────────────────

export interface StageColumn {
  id: string;
  name: string;
}

export const DONE_STAGE = 'done';

/** One column per stage of the offering's flow, in order, then Done. */
export function stageColumnsFromFlow(flow: AnyFixMe): StageColumn[] {
  const steps: AnyFixMe[] = Array.isArray(flow?.steps) ? flow.steps : [];
  return steps
    .slice()
    .sort((a, b) => (a.stepOrder ?? 0) - (b.stepOrder ?? 0))
    .map((s) => ({ id: s.id, name: s.name || 'Stage' }));
}

/** The Stage view needs at least two stages to be worth showing. */
export const hasStagePipeline = (flow: AnyFixMe) => stageColumnsFromFlow(flow).length >= 2;

/** Column of a visit in the Stage view: its current stage, Done, or null when hidden. */
export function stageColumnOf(v: AnyFixMe, columns: StageColumn[]): string | null {
  const flowCol = flowColumnOf(v);
  if (flowCol === null) return null;
  if (flowCol === 'done') return DONE_STAGE;
  if (columns.length === 0) return null;
  const ids = new Set(columns.map((c) => c.id));
  const current = getStepProgression(v).current;
  const templateId = current?.templateStepId || current?.templateStep?.id;
  if (templateId && ids.has(templateId)) return templateId;
  // Not started yet, or a stage that was since removed: the first open step that still exists.
  const next = getSteps(v).find(
    (s) => ids.has(s.templateStepId) && !['DONE', 'COMPLETED', 'SKIPPED'].includes(s.status),
  );
  return next?.templateStepId ?? columns[0].id;
}

export function groupByStage(
  items: AnyFixMe[],
  columns: StageColumn[],
  f: BoardFilters = {},
): Record<string, AnyFixMe[]> {
  const out: Record<string, AnyFixMe[]> = { [DONE_STAGE]: [] };
  for (const c of columns) out[c.id] = [];
  for (const v of items) {
    if (!matchesFilters(v, f)) continue;
    const col = stageColumnOf(v, columns);
    if (col && out[col]) out[col].push(v);
  }
  for (const key of Object.keys(out)) out[key].sort(compareIn(key === DONE_STAGE ? 'done' : 'waiting'));
  return out;
}

/** "2/4" stage progress for a card, or null when the visit has no stages. */
export function stageProgressLabel(v: AnyFixMe): string | null {
  const steps = getSteps(v);
  if (steps.length < 2) return null;
  const done = steps.filter((s) => ['DONE', 'COMPLETED', 'SKIPPED'].includes(s.status)).length;
  return `${Math.min(done + 1, steps.length)}/${steps.length}`;
}

/** The column a narrow screen should open on: the queue, else the first with anyone in it. */
export function openingColumnId(columns: { id: string; items: unknown[] }[]): string | undefined {
  const filled = columns.filter((c) => c.items.length > 0);
  return (filled.find((c) => c.id === 'waiting') ?? filled[0])?.id;
}

/** " · 4 people" when a ticket is for more than one person. */
export const partyText = (visit: { accompanyingGuests?: number | null }) =>
  visit.accompanyingGuests ? ` · ${visit.accompanyingGuests + 1} people` : '';
