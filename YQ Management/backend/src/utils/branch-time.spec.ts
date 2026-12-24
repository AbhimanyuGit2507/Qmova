import { branchClock, branchDate, branchMoment, pickTime } from './branch-time';
import { formatMoney } from './money';

const JHB = 'Africa/Johannesburg';
const slots = [
  '2026-12-25T07:00:00.000Z',
  '2026-12-25T07:30:00.000Z',
  '2026-12-25T12:00:00.000Z',
  '2026-12-25T14:30:00.000Z',
].map((time) => ({ time }));

describe('times as the branch reads them', () => {
  it('uses the clock of the branch, not of the server', () => {
    expect(branchMoment(slots[0].time, JHB)).toBe('Fri 25 Dec at 09:00');
    expect(branchClock(slots[2].time, 'America/New_York')).toBe('7:00 am');
  });

  it('knows the branch day around midnight', () => {
    expect(branchDate('2026-12-24T22:30:00Z', JHB)).toBe('2026-12-25');
    expect(branchDate('2026-12-24T22:30:00Z', JHB, 1)).toBe('2026-12-26');
  });

  it.each([
    ['9', 0],
    ['09:00', 0],
    ['9am', 0],
    ['at 9', 0],
    ['930', 1],
    ['09h30', 1],
    ['9.30', 1],
    ['2', 2],
    ['14:00', 2],
    ['2 pm', 2],
    ['1630', 3],
    ['4:30pm', 3],
  ])('understands "%s"', (typed, index) => {
    expect(pickTime(typed, slots, JHB)).toBe(slots[index]);
  });

  it.each(['10', '25:00', 'nine', 'Busi Khoza', '', '9pm'])(
    'does not guess for "%s"',
    (typed) => {
      expect(pickTime(typed, slots, JHB)).toBeUndefined();
    },
  );
});

describe('money in a message', () => {
  it('uses the symbol of the currency', () => {
    expect(formatMoney(45000, 'ZAR')).toBe('R450.00');
    expect(formatMoney(123456, 'USD')).toBe('$1,234.56');
    expect(formatMoney(45000, null)).toBe('R450.00');
  });
});
