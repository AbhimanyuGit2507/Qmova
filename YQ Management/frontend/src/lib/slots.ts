export interface SlotOption {
  /** ISO start time, the value sent to the API. */
  time: string;
  available: boolean;
}

/**
 * The slots endpoint returns `{ time, available }` objects; older callers and
 * some tests pass bare ISO strings. Anything unusable is dropped.
 */
export function normalizeSlots(raw: unknown): SlotOption[] {
  if (!Array.isArray(raw)) return [];
  const out: SlotOption[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      if (!Number.isNaN(Date.parse(item))) out.push({ time: item, available: true });
    } else if (item && typeof item === 'object') {
      const time = (item as { time?: unknown }).time;
      if (typeof time === 'string' && !Number.isNaN(Date.parse(time))) {
        out.push({
          time,
          available: (item as { available?: unknown }).available !== false,
        });
      }
    }
  }
  return out;
}
