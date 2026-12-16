interface Timed {
  emaExpectedDuration?: number | null;
  expectedDuration?: number | null;
}

/** Minutes the next person waits when `ahead` are in front of them. */
export const waitMinutes = (ahead: Timed[]): number =>
  ahead.reduce((sum, t) => sum + (t.emaExpectedDuration || t.expectedDuration || 10), 0);
