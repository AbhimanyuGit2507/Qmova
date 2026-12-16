interface Stage {
  status: string;
  type?: string | null;
  templateStep?: { type?: string | null } | null;
}

const isOrder = (s: Stage) => (s.type ?? s.templateStep?.type) === 'ORDER';

/**
 * One count for every progress widget. A pre-order is not a stage the guest
 * moves through on site, so it is left out unless it is the only stage.
 */
export function stageProgress<T extends Stage>(steps: T[]) {
  const onSite = steps.filter((s) => !isOrder(s));
  const stages = onSite.length > 0 ? onSite : steps;
  const done = stages.filter((s) => s.status === 'DONE' || s.status === 'SKIPPED').length;
  const fulfilled = stages.filter((s) => s.status === 'DONE').length;
  return { stages, done, fulfilled, total: stages.length };
}

/** The guest is being asked to choose an order, not to walk to a desk. */
export function isOrdering(steps: Stage[]): boolean {
  return steps.some((s) => s.status === 'ACTIVE' && isOrder(s));
}
