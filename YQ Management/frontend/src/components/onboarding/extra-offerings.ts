export interface ExtraOffering {
  name: string;
  durationMins: string;
}

/** With the first offering, that makes five. */
export const MAX_EXTRA = 4;

export function extraServices(rows: ExtraOffering[]) {
  return rows
    .filter((r) => r.name.trim())
    .slice(0, MAX_EXTRA)
    .map((r) => {
      const mins = Math.round(Number(r.durationMins));
      return { name: r.name.trim(), expectedDuration: mins > 0 && mins <= 1440 ? mins : 30 };
    });
}
