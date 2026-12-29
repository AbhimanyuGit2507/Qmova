import { numberSeats } from '../auto-seat';

const at = (
  id: string,
  tableId: string | null,
  seat: string | null,
  extra = 0,
) => ({ id, tableId, seat, extra });

describe('numberSeats', () => {
  it('counts from one in every room, in the order of the list', () => {
    expect([
      ...numberSeats([
        at('a', 'r1', null),
        at('b', 'r2', null),
        at('c', 'r1', null),
      ]),
    ]).toEqual([
      ['a', '1'],
      ['b', '1'],
      ['c', '2'],
    ]);
  });
  it('keeps the seats that were given and fills the gaps around them', () => {
    const out = numberSeats([
      at('a', 'r', '2'),
      at('b', 'r', null),
      at('c', 'r', null),
    ]);
    expect(Object.fromEntries(out)).toEqual({ b: '1', c: '3' });
  });
  it('keeps the next chairs free for whoever comes along', () => {
    const out = numberSeats([
      at('a', 'r', '2'),
      at('b', 'r', null, 2),
      at('c', 'r', null),
    ]);
    expect(Object.fromEntries(out)).toEqual({ b: '3', c: '1' });
  });
  it('leaves people without a room alone', () => {
    expect(numberSeats([at('a', null, null)]).size).toBe(0);
  });
});
