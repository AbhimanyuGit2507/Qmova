import { BadRequestException } from '@nestjs/common';
import type { SaveStepsDto, SaveStepDto } from './dto/save-steps.dto';

/** Fields a Completed (CHECK_OUT) stage may change; same rule as updateStep. */
export const CHECK_OUT_EDITABLE = [
  'name',
  'description',
  'customerView',
  'customerInstruction',
  'notifyCustomerOnActivation',
  'notificationTemplate',
] as const;

export interface ExistingStep {
  id: string;
  type: string;
}

export interface PlannedStep {
  ref: string;
  /** Set when the stage already exists. */
  id?: string;
  stepOrder: number;
  isCheckOut: boolean;
  data: Record<string, unknown>;
}

export interface PlannedTransition {
  from: string;
  to: string | null;
  condition?: Record<string, unknown> | null;
  label?: string;
  isDefault: boolean;
  priority: number;
}

export interface StepSavePlan {
  steps: PlannedStep[];
  deleteIds: string[];
  transitions: PlannedTransition[];
  /** Stages that count against the plan's stage limit, before and after. */
  intermediateBefore: number;
  intermediateAfter: number;
}

const isIntermediate = (type?: string) =>
  type !== 'CHECK_IN' && type !== 'CHECK_OUT';

const bad = (message: string) => new BadRequestException(message);

/**
 * Validates a full stage list against what is saved and works out the
 * writes. Pure: no database access, so every rule is unit-tested.
 */
export function planStepSave(
  existing: ExistingStep[],
  dto: SaveStepsDto,
): StepSavePlan {
  const byId = new Map(existing.map((s) => [s.id, s]));
  const refs = new Set<string>();
  const usedIds = new Set<string>();
  let checkIns = 0;

  for (const step of dto.steps) {
    if (refs.has(step.ref)) throw bad(`Stage ref "${step.ref}" is used twice.`);
    refs.add(step.ref);

    const saved = step.id ? byId.get(step.id) : undefined;
    if (step.id && !saved) {
      throw bad(`Stage ${step.id} does not belong to this offering.`);
    }
    if (step.id) {
      if (usedIds.has(step.id)) throw bad(`Stage ${step.id} is listed twice.`);
      usedIds.add(step.id);
    }

    const type = saved?.type === 'CHECK_OUT' ? 'CHECK_OUT' : step.type;
    if (step.type === 'CHECK_OUT' && saved?.type !== 'CHECK_OUT') {
      throw bad('Only the existing Completed stage can be a Completed stage.');
    }
    if (!saved && step.type === 'PAYMENT') {
      throw bad(
        'Payment is set on the offering (check-in or check-out), not as a stage.',
      );
    }
    if ((type ?? saved?.type) === 'CHECK_IN') checkIns += 1;
  }
  if (checkIns > 1) throw bad('An offering can have only one check-in stage.');

  // The Completed stage is kept even when the client leaves it out.
  const checkOut = existing.find((s) => s.type === 'CHECK_OUT');
  const knownRefs = new Set(refs);
  const refToId = new Map<string, string>();
  for (const s of dto.steps) if (s.id) refToId.set(s.ref, s.id);
  if (checkOut && !usedIds.has(checkOut.id)) {
    knownRefs.add(checkOut.id);
    refToId.set(checkOut.id, checkOut.id);
  }

  let order = 1;
  const steps: PlannedStep[] = dto.steps.map((step) => {
    const saved = step.id ? byId.get(step.id) : undefined;
    const isCheckOut = saved?.type === 'CHECK_OUT';
    const {
      id: _id,
      ref: _ref,
      ...fields
    } = step as SaveStepDto & Record<string, unknown>;
    const data: Record<string, unknown> = isCheckOut
      ? Object.fromEntries(
          CHECK_OUT_EDITABLE.filter((k) => k in fields).map((k) => [
            k,
            fields[k],
          ]),
        )
      : { ...fields };
    const type = isCheckOut ? 'CHECK_OUT' : (step.type ?? saved?.type);
    // Check-in is always 0; the Completed stage is placed last by ensureBookends.
    const stepOrder = type === 'CHECK_IN' ? 0 : isCheckOut ? 0 : order++;
    return { ref: step.ref, id: step.id, stepOrder, isCheckOut, data };
  });

  const deleteIds = existing
    .filter((s) => s.type !== 'CHECK_OUT' && !usedIds.has(s.id))
    .map((s) => s.id);

  const priorities = new Map<string, number>();
  const defaults = new Set<string>();
  const transitions = dto.transitions.map((t) => {
    if (!knownRefs.has(t.from)) {
      throw bad(
        `A connection starts at "${t.from}", which is not in this offering.`,
      );
    }
    if (t.to != null && !knownRefs.has(t.to)) {
      throw bad(
        `A connection points to "${t.to}", which is not in this offering.`,
      );
    }
    if (t.isDefault) {
      if (defaults.has(t.from)) {
        throw bad('A stage can have only one default connection.');
      }
      defaults.add(t.from);
    }
    const priority = t.priority ?? priorities.get(t.from) ?? 0;
    priorities.set(t.from, (priorities.get(t.from) ?? 0) + 1);
    return {
      from: t.from,
      to: t.to ?? null,
      condition: t.condition ?? null,
      label: t.label,
      isDefault: t.isDefault ?? false,
      priority,
    };
  });

  const intermediateAfter = dto.steps.filter((s) => {
    const saved = s.id ? byId.get(s.id) : undefined;
    return isIntermediate(
      saved?.type === 'CHECK_OUT' ? 'CHECK_OUT' : (s.type ?? saved?.type),
    );
  }).length;

  return {
    steps,
    deleteIds,
    transitions,
    intermediateBefore: existing.filter((s) => isIntermediate(s.type)).length,
    intermediateAfter,
  };
}
