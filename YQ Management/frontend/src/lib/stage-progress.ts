interface Stage {
  status: string;
  type?: string | null;
  templateStep?: { type?: string | null } | null;
}

const isOrder = (s: Stage) => (s.type ?? s.templateStep?.type) === 'ORDER';

/**
 * One count for every progress widget. A pre-order is not a stage the guest
 * moves through on site, so it is left out unless it is the only stage. Skipped
 * stages are left out too: this visit doesn't need them.
 */
export function stageProgress<T extends Stage>(steps: T[]) {
  const needed = steps.filter((s) => s.status !== 'SKIPPED');
  const onSite = needed.filter((s) => !isOrder(s));
  const stages = onSite.length > 0 ? onSite : needed;
  return { stages, done: stages.filter((s) => s.status === 'DONE').length, total: stages.length };
}

/** The guest is being asked to choose an order, not to walk to a desk. */
export function isOrdering(steps: Stage[]): boolean {
  return steps.some((s) => s.status === 'ACTIVE' && isOrder(s));
}
