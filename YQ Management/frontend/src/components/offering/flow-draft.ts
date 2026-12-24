/**
 * Unsaved visit-flow draft for the Offering Studio. The stage list and the
 * visual canvas edit the same array; nothing is sent until the Save bar runs
 * PUT /service-flows/by-service/:serviceId/steps with toSavePayload().
 * Pure functions only, so every rule is unit-tested.
 */
import type { JourneyStep, StepTransition } from '@/types/journey';

/** A stage as the draft holds it. `pending` is the validated body from the inspector. */
export type DraftStep = JourneyStep & { pending?: Record<string, unknown> };

const TEMP_PREFIX = 'tmp-';

export const isTempId = (id: string) => id.startsWith(TEMP_PREFIX);

export function newTempId(): string {
  return `${TEMP_PREFIX}${Math.random().toString(36).slice(2, 10)}`;
}

/** Fields the save endpoint accepts on a stage (mirrors CreateStepDto). */
const STEP_FIELDS = [
  'name', 'description', 'type', 'trigger', 'queueId', 'isOptional', 'isRepeatable', 'requiresQrScan',
  'requiresStaffAction', 'allowedStaffRoles', 'prerequisites', 'category', 'customerView', 'deferredByDays', 'deferredByHours',
  'expectedDuration', 'bufferDuration', 'concurrentSlots', 'expiresAfterDays', 'expiresAfterHours',
  'entitlementUnit', 'entitlementFixed', 'entitlementFormula', 'allowPartialRedemption',
  'preventDoubleRedemption', 'customerInstruction', 'staffInstruction', 'locationDescription', 'floorNumber',
  'roomNumber', 'buildingWing', 'mapImageUrl', 'notifyCustomerOnActivation', 'notificationTemplate',
  'notifyStaffOnActivation', 'stepPrice', 'stepPriceCurrency', 'isPriceVariable', 'outcomeOptions',
  'orderItems', 'orderMultiSelect', 'orderShowPrices', 'orderCatalogId', 'formConfig', 'notificationRules',
] as const;

const isEnd = (s: JourneyStep) => s.type === 'CHECK_OUT';
const isStart = (s: JourneyStep) => s.type === 'CHECK_IN';

/** Check-in first, Completed last, the rest in saved order. */
function ordered(steps: DraftStep[]): DraftStep[] {
  return [...steps.filter(isStart), ...steps.filter((s) => !isStart(s) && !isEnd(s)), ...steps.filter(isEnd)];
}

export function draftFromFlow(flow: { steps?: JourneyStep[] } | null | undefined): DraftStep[] {
  const steps = [...(flow?.steps ?? [])].sort((a, b) => a.stepOrder - b.stepOrder);
  return ordered(steps.map((s) => ({ ...s, transitions: [...(s.transitions ?? [])] })));
}

/** Adds a stage built from a validated inspector body, just before Completed. */
export function addStep(steps: DraftStep[], dto: Record<string, unknown>, id = newTempId()): DraftStep[] {
  const step: DraftStep = {
    ...(dto as Partial<JourneyStep>),
    id,
    name: String(dto.name ?? ''),
    type: (dto.type as JourneyStep['type']) ?? 'SERVICE',
    stepOrder: 0,
    transitions: [],
    pending: dto,
  } as DraftStep;
  return renumber(ordered([...steps, step]));
}

export function updateStep(steps: DraftStep[], id: string, dto: Record<string, unknown>): DraftStep[] {
  return steps.map((s) => (s.id === id ? { ...s, ...(dto as Partial<JourneyStep>), pending: dto } : s));
}

/** Removes a stage and every connection that pointed at it. Completed cannot be removed. */
export function removeStep(steps: DraftStep[], id: string): DraftStep[] {
  return renumber(
    steps
      .filter((s) => s.id !== id || isEnd(s))
      .map((s) => ({ ...s, transitions: (s.transitions ?? []).filter((t) => t.toStepId !== id) })),
  );
}

/** Moves a middle stage up (-1) or down (+1). Check-in and Completed stay put. */
export function moveStep(steps: DraftStep[], id: string, dir: -1 | 1): DraftStep[] {
  const list = ordered(steps);
  const i = list.findIndex((s) => s.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return steps;
  if ([list[i], list[j]].some((s) => isStart(s) || isEnd(s))) return steps;
  [list[i], list[j]] = [list[j], list[i]];
  return renumber(list);
}

export function setTransitions(steps: DraftStep[], fromId: string, transitions: StepTransition[]): DraftStep[] {
  return steps.map((s) => (s.id === fromId ? { ...s, transitions } : s));
}

/** The canvas also draws lines from the booking and empty-state nodes; those have nothing to edit. */
export function isStageEdge(steps: DraftStep[], edge: { source: string; target: string }): boolean {
  return [edge.source, edge.target].every((id) => steps.some((s) => s.id === id));
}

/**
 * Applies the connector editor to the edge `fromId` → `toId`. A plain next-stage
 * edge has no stored transition yet, so one is created when there is something to keep.
 */
export function saveTransition(
  steps: DraftStep[],
  fromId: string,
  toId: string,
  patch: Pick<StepTransition, 'label' | 'isDefault' | 'condition'>,
): DraftStep[] {
  const current = steps.find((s) => s.id === fromId)?.transitions ?? [];
  const exists = current.some((t) => t.toStepId === toId);
  if (!exists && !patch.label && !patch.isDefault && !patch.condition) return steps;
  const rest = current.map((t) => (patch.isDefault ? { ...t, isDefault: false } : t));
  const next = exists
    ? rest.map((t) => (t.toStepId === toId ? { ...t, ...patch } : t))
    : [...rest, { toStepId: toId, ...patch } as StepTransition];
  return setTransitions(steps, fromId, next);
}

function renumber(steps: DraftStep[]): DraftStep[] {
  return steps.map((s, i) => (s.stepOrder === i ? s : { ...s, stepOrder: i }));
}

function pick(source: Record<string, unknown>, keepNull = false): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of STEP_FIELDS) {
    if (source[k] !== undefined && (keepNull || source[k] !== null)) out[k] = source[k];
  }
  return out;
}

export interface SaveStepsBody {
  steps: Record<string, unknown>[];
  transitions: { from: string; to: string | null; condition?: Record<string, unknown> | null; label?: string; isDefault?: boolean; priority?: number }[];
  expectedUpdatedAt?: string;
}

/**
 * Body for PUT /service-flows/by-service/:serviceId/steps. Unedited saved
 * stages send only their name, so values the inspector never touched are
 * left as they are.
 */
export function toSavePayload(steps: DraftStep[], expectedUpdatedAt?: string | null): SaveStepsBody {
  const list = ordered(steps);
  return {
    steps: list.map((s) => {
      const temp = isTempId(s.id);
      const fields = s.pending ? pick(s.pending, !temp) : temp ? pick(s as unknown as Record<string, unknown>) : {};
      return { ...fields, ref: s.id, ...(temp ? {} : { id: s.id }), name: (fields.name as string) ?? s.name };
    }),
    transitions: list.flatMap((s) =>
      (s.transitions ?? []).map((t, i) => ({
        from: s.id,
        to: t.toStepId ?? null,
        condition: t.condition ?? null,
        ...(t.label ? { label: t.label } : {}),
        isDefault: Boolean(t.isDefault),
        priority: t.priority ?? i,
      })),
    ),
    ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}),
  };
}

export function isFlowDirty(draft: DraftStep[], saved: DraftStep[]): boolean {
  return JSON.stringify(toSavePayload(draft)) !== JSON.stringify(toSavePayload(saved));
}
