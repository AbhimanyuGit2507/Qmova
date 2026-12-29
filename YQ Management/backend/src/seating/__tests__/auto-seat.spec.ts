import { autoSeat, type SeatGuest } from '../auto-seat';

const g = (
  id: string,
  party: string | null = null,
  more: Partial<SeatGuest> = {},
): SeatGuest => ({
  id,
  party,
  tableId: null,
  extra: 0,
  ...more,
});
const tables = (...seats: number[]) =>
  seats.map((n, i) => ({ id: `t${i + 1}`, seats: n }));

describe('giving guests a table', () => {
  it('keeps families together', () => {
    const { seated, left } = autoSeat(tables(4, 4), [
      g('a1', 'A'),
      g('b1', 'B'),
      g('a2', 'a '),
      g('b2', 'B'),
      g('a3', 'A'),
      g('b3', 'B'),
    ]);
    expect(left).toEqual([]);
    expect(new Set(['a1', 'a2', 'a3'].map((id) => seated.get(id))).size).toBe(
      1,
    );
    expect(new Set(['b1', 'b2', 'b3'].map((id) => seated.get(id))).size).toBe(
      1,
    );
  });

  it('never moves anyone and joins the family where it already sits', () => {
    const { seated } = autoSeat(tables(2, 10), [
      g('a1', 'A', { tableId: 't2' }),
      g('a2', 'A'),
    ]);
    expect(seated.has('a1')).toBe(false);
    expect(seated.get('a2')).toBe('t2');
  });

  it('counts people without a name', () => {
    const { seated, left } = autoSeat(tables(3), [
      g('a', null, { extra: 2 }),
      g('b'),
    ]);
    expect(seated.get('a')).toBe('t1');
    expect(left).toEqual(['b']);
  });

  it('splits a family only when no table is big enough', () => {
    const { seated, left } = autoSeat(
      tables(4, 3),
      'abcdef'.split('').map((id) => g(id, 'Big')),
    );
    expect(left).toEqual([]);
    const used = [...seated.values()];
    expect(used.filter((t) => t === 't1')).toHaveLength(4);
    expect(used.filter((t) => t === 't2')).toHaveLength(2);
  });

  it('never fills a table past its seats, however odd the list', () => {
    for (let round = 0; round < 200; round++) {
      const ts = tables(
        ...Array.from({ length: 6 }, () => 1 + Math.floor(Math.random() * 9)),
      );
      const gs = Array.from({ length: 40 }, (_, i) =>
        g(
          `g${i}`,
          Math.random() < 0.7 ? `f${Math.floor(Math.random() * 9)}` : null,
          {
            extra: Math.random() < 0.2 ? 2 : 0,
          },
        ),
      );
      const { seated, left } = autoSeat(ts, gs);
      expect(seated.size + left.length).toBe(gs.length);
      for (const t of ts) {
        const used = gs
          .filter((x) => seated.get(x.id) === t.id)
          .reduce((n, x) => n + 1 + x.extra, 0);
        expect(used).toBeLessThanOrEqual(t.seats);
      }
      // Whoever is left really has no room anywhere.
      const room = Math.max(
        ...ts.map(
          (t) =>
            t.seats -
            gs
              .filter((x) => seated.get(x.id) === t.id)
              .reduce((n, x) => n + 1 + x.extra, 0),
        ),
      );
      for (const id of left)
        expect(gs.find((x) => x.id === id)!.extra + 1).toBeGreaterThan(room);
    }
  });

  it('leaves everyone without a table when there are none', () =>
    expect(autoSeat([], [g('a')]).left).toEqual(['a']));
});
