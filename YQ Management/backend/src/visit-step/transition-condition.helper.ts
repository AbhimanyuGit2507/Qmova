export interface TransitionEvaluationContext {
  outcome?: unknown;
  formData?: Record<string, unknown> | null;
  metadata?: Record<string, unknown> | null;
  tags?: string[] | null;
  paymentStatus?: string | null;
  accompanyingGuests?: number | null;
}

export type PredicateOp =
  'eq' | 'neq' | 'in' | 'gt' | 'lt' | 'contains' | 'exists';

function resolvePath(source: Record<string, unknown>, path: string): unknown {
  if (path in source) return source[path];
  return path.split('.').reduce<unknown>((acc, key) => {
    if (
      acc &&
      typeof acc === 'object' &&
      key in (acc as Record<string, unknown>)
    ) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, source);
}

function evalFieldPredicate(
  field: string,
  op: PredicateOp,
  expected: unknown,
  ctx: TransitionEvaluationContext,
): boolean {
  const combined: Record<string, unknown> = {
    ...(ctx.metadata ?? {}),
    ...(ctx.formData ?? {}),
    outcome: ctx.outcome,
    paymentStatus: ctx.paymentStatus,
    accompanyingGuests: ctx.accompanyingGuests ?? 0,
    tags: ctx.tags ?? [],
  };
  const actual = resolvePath(combined, field);

  switch (op) {
    case 'exists':
      return actual !== undefined && actual !== null && actual !== '';
    case 'eq':
      return actual === expected;
    case 'neq':
      return actual !== expected;
    case 'in':
      return Array.isArray(expected) && expected.includes(actual);
    case 'gt':
      return (
        typeof actual === 'number' &&
        typeof expected === 'number' &&
        actual > expected
      );
    case 'lt':
      return (
        typeof actual === 'number' &&
        typeof expected === 'number' &&
        actual < expected
      );
    case 'contains':
      if (Array.isArray(actual)) return actual.includes(expected);
      if (typeof actual === 'string' && typeof expected === 'string') {
        return actual.toLowerCase().includes(expected.toLowerCase());
      }
      return false;
    default:
      return false;
  }
}

/**
 * Evaluates a FlowStepTransition.condition JSON rule.
 * Supports legacy `{ outcome }`, tag/payment checks, field predicates, and `{ all / any }` combinators.
 */
export function evaluateTransitionCondition(
  rawCondition: unknown,
  ctx: TransitionEvaluationContext,
): boolean {
  if (rawCondition === null || rawCondition === undefined) return true;
  if (typeof rawCondition !== 'object' || Array.isArray(rawCondition)) {
    return false;
  }

  const c = rawCondition as Record<string, unknown>;
  if (Object.keys(c).length === 0) return true;

  if (Array.isArray(c.all)) {
    return c.all.every((sub) => evaluateTransitionCondition(sub, ctx));
  }
  if (Array.isArray(c.any)) {
    return c.any.some((sub) => evaluateTransitionCondition(sub, ctx));
  }

  if (typeof c.outcome === 'string' && ctx.outcome !== c.outcome) {
    return false;
  }
  if (typeof c.tag === 'string') {
    const tags = Array.isArray(ctx.tags) ? ctx.tags : [];
    if (!tags.includes(c.tag)) return false;
  }
  if (
    typeof c.paymentStatus === 'string' &&
    ctx.paymentStatus !== c.paymentStatus
  ) {
    return false;
  }
  if (typeof c.field === 'string') {
    const op = (typeof c.op === 'string' ? c.op : 'eq') as PredicateOp;
    if (!evalFieldPredicate(c.field, op, c.value, ctx)) {
      return false;
    }
  }

  return true;
}
