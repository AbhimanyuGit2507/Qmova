import {
  evaluateTransitionCondition,
  type TransitionEvaluationContext,
} from './transition-condition.helper';

interface Rule {
  toStepId: string | null;
  condition?: unknown;
}

const always = (rules: Rule[]) => rules.filter((r) => !r.condition);

/**
 * Where a finished stage's own rules send the visit: stage ids, [] to end it,
 * or null when no rule applies and it carries on in order. A rule with a
 * condition beats the ones without.
 */
export function routeFrom(
  rules: Rule[],
  ctx: TransitionEvaluationContext,
): string[] | null {
  const matched = rules.filter(
    (r) => r.condition && evaluateTransitionCondition(r.condition, ctx),
  );
  const chosen = matched.length > 0 ? matched : always(rules);
  if (chosen.length === 0) return null;
  return [
    ...new Set(chosen.map((r) => r.toStepId).filter((id) => id !== null)),
  ];
}

/**
 * The stages a visit passes through when no condition is met, in order. The
 * rest are only reached by a rule, so they are added when that happens.
 */
export function mainLine<T extends { id: string; transitions?: Rule[] }>(
  stages: T[],
): T[] {
  const line: T[] = [];
  let at: T | undefined = stages[0];
  while (at && !line.includes(at)) {
    line.push(at);
    const rules = always(at.transitions ?? []);
    if (rules.length > 1) break; // splits here; each side is added on arrival
    const index = stages.indexOf(at);
    at =
      rules.length === 1
        ? stages.find((s) => s.id === rules[0].toStepId)
        : stages[index + 1];
  }
  return line;
}

/**
 * An optional stage may be left out by the team. Customers can only leave out
 * what they do themselves, never the check on their car or their results.
 */
export const customerCanSkip = (
  stage?: { type: string; trigger: string; isOptional: boolean } | null,
): boolean =>
  Boolean(stage?.isOptional) &&
  (['FORM', 'ORDER'].includes(stage!.type) ||
    stage!.trigger === 'MANUAL_CUSTOMER');
