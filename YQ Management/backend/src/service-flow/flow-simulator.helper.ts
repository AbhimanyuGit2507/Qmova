import {
  evaluateTransitionCondition,
  type TransitionEvaluationContext,
} from '../visit-step/transition-condition.helper';

export interface SimStepNode {
  id: string;
  stepOrder: number;
  name: string;
  type: string;
  isOptional?: boolean;
  isRepeatable?: boolean;
  expectedDuration?: number | null;
  queueId?: string | null;
  transitions: Array<{
    toStepId: string | null;
    condition?: unknown;
    label?: string | null;
    isDefault?: boolean;
    priority?: number;
  }>;
}

export interface FlowSimulationInput extends TransitionEvaluationContext {
  outcomesByStep?: Record<string, string>;
  maxSteps?: number;
}

export interface FlowSimulationResult {
  flowId: string;
  visitedSteps: Array<{
    stepId: string;
    name: string;
    type: string;
    expectedDuration: number;
    queueId: string | null;
    repeatIndex: number;
  }>;
  unreachableStepIds: string[];
  nonRepeatableCycles: string[];
  totalExpectedDurationMins: number;
  terminatedBy: 'COMPLETED' | 'STEP_LIMIT' | 'CYCLE_GUARD' | 'EMPTY_FLOW';
}

export function simulateServiceFlow(
  flowId: string,
  rawSteps: SimStepNode[],
  input: FlowSimulationInput = {},
): FlowSimulationResult {
  const steps = rawSteps
    .filter((s) => s.type !== 'CHECK_IN' && s.type !== 'CHECK_OUT')
    .slice()
    .sort((a, b) => a.stepOrder - b.stepOrder);

  if (steps.length === 0) {
    return {
      flowId,
      visitedSteps: [],
      unreachableStepIds: [],
      nonRepeatableCycles: [],
      totalExpectedDurationMins: 0,
      terminatedBy: 'EMPTY_FLOW',
    };
  }

  const byId = new Map(steps.map((s) => [s.id, s]));
  const usesExplicitEdges = steps.some((s) => s.transitions.length > 0);
  const checkInTargets = rawSteps
    .filter((s) => s.type === 'CHECK_IN')
    .flatMap((s) =>
      s.transitions
        .map((t) => t.toStepId)
        .filter((id): id is string => Boolean(id && byId.has(id))),
    );

  // Reachability BFS from entry point(s): CHECK_IN targets if wired, otherwise first ordered stage.
  const startNodes =
    checkInTargets.length > 0
      ? checkInTargets.map((id) => byId.get(id)!)
      : [steps[0]];
  const reachable = new Set<string>();
  const bfsQueue = startNodes.map((s) => s.id);
  while (bfsQueue.length > 0) {
    const id = bfsQueue.shift()!;
    if (reachable.has(id)) continue;
    reachable.add(id);
    const node = byId.get(id);
    if (!node) continue;
    if (node.transitions.length > 0) {
      for (const tr of node.transitions) {
        if (
          tr.toStepId &&
          byId.has(tr.toStepId) &&
          !reachable.has(tr.toStepId)
        ) {
          bfsQueue.push(tr.toStepId);
        }
      }
    } else if (!usesExplicitEdges) {
      const idx = steps.findIndex((s) => s.id === id);
      if (idx !== -1 && idx < steps.length - 1) {
        bfsQueue.push(steps[idx + 1].id);
      }
    }
  }

  const unreachableStepIds = steps
    .filter((s) => !reachable.has(s.id))
    .map((s) => s.id);

  // Dry-run execution walk
  const maxSteps = Math.min(Math.max(1, input.maxSteps ?? 20), 50);
  const visitedCount = new Map<string, number>();
  const visitedSteps: FlowSimulationResult['visitedSteps'] = [];
  const nonRepeatableCycles: string[] = [];
  let terminatedBy: FlowSimulationResult['terminatedBy'] = 'COMPLETED';
  let totalExpectedDurationMins = 0;

  let current: SimStepNode | undefined = startNodes[0];
  while (current) {
    if (visitedSteps.length >= maxSteps) {
      terminatedBy = 'STEP_LIMIT';
      break;
    }

    const prevCount = visitedCount.get(current.id) ?? 0;
    if (prevCount > 0 && !current.isRepeatable) {
      nonRepeatableCycles.push(current.id);
      terminatedBy = 'CYCLE_GUARD';
      break;
    }
    if (current.isRepeatable && prevCount >= 5) {
      terminatedBy = 'STEP_LIMIT';
      break;
    }

    visitedCount.set(current.id, prevCount + 1);
    const dur = current.expectedDuration ?? 0;
    totalExpectedDurationMins += dur;
    visitedSteps.push({
      stepId: current.id,
      name: current.name,
      type: current.type,
      expectedDuration: dur,
      queueId: current.queueId ?? null,
      repeatIndex: prevCount,
    });

    const stepOutcome = input.outcomesByStep?.[current.id] ?? input.outcome;
    const ctx: TransitionEvaluationContext = {
      ...input,
      outcome: stepOutcome,
    };

    let nextId: string | null = null;
    if (current.transitions.length > 0) {
      const sorted = current.transitions
        .slice()
        .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
      const matched = sorted.find(
        (t) => t.toStepId && evaluateTransitionCondition(t.condition, ctx),
      );
      if (matched?.toStepId) {
        nextId = matched.toStepId;
      } else {
        const def = sorted.find((t) => t.isDefault && t.toStepId);
        nextId = def?.toStepId ?? null;
      }
    } else if (!usesExplicitEdges) {
      const idx = steps.findIndex((s) => s.id === current!.id);
      if (idx !== -1 && idx < steps.length - 1) {
        nextId = steps[idx + 1].id;
      }
    }

    current = nextId && byId.has(nextId) ? byId.get(nextId) : undefined;
  }

  return {
    flowId,
    visitedSteps,
    unreachableStepIds,
    nonRepeatableCycles,
    totalExpectedDurationMins,
    terminatedBy,
  };
}
