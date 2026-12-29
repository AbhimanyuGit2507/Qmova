import { plainName } from './find-guest';

export interface SeatTable {
  id: string;
  seats: number;
}
export interface SeatGuest {
  id: string;
  party: string | null;
  tableId: string | null;
  /** People who come along without a name. */
  extra: number;
}

const people = (gs: SeatGuest[]) => gs.reduce((n, g) => n + 1 + g.extra, 0);

/**
 * Gives everyone without a table a place. Nobody who already has one is moved.
 * Families stay together: first at the table where some of them already sit,
 * then at the fullest table that still has room for all of them. A family too
 * big for any table is split over as few tables as possible, and whoever does
 * not fit at all is left without one.
 */
export function autoSeat(
  tables: SeatTable[],
  guests: SeatGuest[],
): { seated: Map<string, string>; left: string[] } {
  const free = new Map(tables.map((t) => [t.id, t.seats]));
  const homes = new Map<string, Map<string, number>>();
  const groups = new Map<string, SeatGuest[]>();
  for (const g of guests) {
    const party = plainName(g.party ?? '');
    if (g.tableId) {
      free.set(g.tableId, (free.get(g.tableId) ?? 0) - 1 - g.extra);
      if (party) {
        const at = homes.get(party) ?? new Map<string, number>();
        at.set(g.tableId, (at.get(g.tableId) ?? 0) + 1);
        homes.set(party, at);
      }
    } else {
      const key = party || `alone:${g.id}`;
      groups.set(key, [...(groups.get(key) ?? []), g]);
    }
  }

  const seated = new Map<string, string>();
  const left: string[] = [];
  const place = (g: SeatGuest, tableId: string) => {
    seated.set(g.id, tableId);
    free.set(tableId, free.get(tableId)! - 1 - g.extra);
  };
  const order = new Map(tables.map((t, i) => [t.id, i]));
  const room = (id: string) => free.get(id) ?? 0;

  // The biggest families first, while there is still a whole table for them.
  const list = [...groups.entries()].sort(
    (a, b) => people(b[1]) - people(a[1]),
  );
  for (const [key, group] of list) {
    const size = people(group);
    const home = [...(homes.get(key) ?? [])]
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id);
    const together =
      home.find((id) => room(id) >= size) ??
      tables
        .filter((t) => room(t.id) >= size)
        .sort(
          (a, b) =>
            room(a.id) - room(b.id) || order.get(a.id)! - order.get(b.id)!,
        )[0]?.id;
    if (together) {
      group.forEach((g) => place(g, together));
      continue;
    }
    let rest = [...group].sort((a, b) => b.extra - a.extra);
    while (rest.length) {
      const next =
        home.find((id) => rest.some((g) => room(id) > g.extra)) ??
        tables
          .filter((t) => rest.some((g) => room(t.id) > g.extra))
          .sort((a, b) => room(b.id) - room(a.id))[0]?.id;
      if (!next) break;
      rest = rest.filter((g) => {
        if (room(next) <= g.extra) return true;
        place(g, next);
        return false;
      });
    }
    left.push(...rest.map((g) => g.id));
  }
  return { seated, left };
}

/** A seat number for everyone at a table who has none yet, in the order given. */
export function numberSeats(
  guests: {
    id: string;
    tableId: string | null;
    seat: string | null;
    extra: number;
  }[],
): Map<string, string> {
  const used = new Map<string, Set<number>>();
  for (const g of guests)
    if (g.tableId && g.seat) {
      const from = Number(g.seat);
      const at = used.get(g.tableId) ?? new Set<number>();
      if (from > 0) for (let i = 0; i <= g.extra; i++) at.add(from + i);
      used.set(g.tableId, at);
    }
  const out = new Map<string, string>();
  for (const g of guests) {
    if (!g.tableId || g.seat) continue;
    const at = used.get(g.tableId) ?? new Set<number>();
    used.set(g.tableId, at);
    // Whoever comes along sits on the next chairs.
    let n = 1;
    while (
      Array.from({ length: g.extra + 1 }, (_, i) => n + i).some((x) =>
        at.has(x),
      )
    )
      n++;
    for (let i = 0; i <= g.extra; i++) at.add(n + i);
    out.set(g.id, String(n));
  }
  return out;
}
