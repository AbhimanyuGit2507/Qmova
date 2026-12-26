import { test, expect } from '@playwright/test';
import { capacityUsed, csvCell, matchesStatus, scheduleDayStats } from '../../src/lib/schedule-stats';
import { bookedText, bookingWarnings, viewRange, stepDate } from '../../src/lib/booking-time';
import { mergeWorkingRangesForLocations } from '../../src/components/calendar/calendar-logic';

const JHB = 'Africa/Johannesburg';
const nineToFive = {
  monday: [{ start: '09:00', end: '17:00' }],
  tuesday: [{ start: '09:00', end: '17:00' }],
  wednesday: [{ start: '09:00', end: '17:00' }],
  thursday: [{ start: '09:00', end: '17:00' }],
  friday: [{ start: '09:00', end: '17:00' }],
  saturday: [],
  sunday: [],
};
const branch = { id: 'b1', name: 'Rosebank', timezone: JHB, businessHours: nineToFive, exceptionDates: [{ date: '2027-01-01' }] };

test.describe('what the counters count', () => {
  test('blocked, cancelled and declined bookings are not booked', () => {
    const stats = scheduleDayStats({
      appointments: [{ status: 'CONFIRMED' }, { status: 'BLOCKED' }, { status: 'CANCELLED' }, { status: 'REJECTED' }],
      visits: [],
    });
    expect(stats.booked).toBe(1);
  });
  test('capacity is used by bookings and blocked time, not by cancelled ones', () => {
    expect(
      capacityUsed([{ status: 'CONFIRMED' }, { status: 'BLOCKED' }, { status: 'CANCELLED' }, { status: 'NO_SHOW' }, { status: 'COMPLETED' }]),
    ).toBe(3);
  });
});

test.describe('the status filter', () => {
  test('Booked finds staff bookings and online bookings', () => {
    expect(matchesStatus('BOOKED', 'CONFIRMED')).toBe(true);
    expect(matchesStatus('BOOKED', 'SCHEDULED')).toBe(true);
    expect(matchesStatus('BOOKED', 'CANCELLED')).toBe(false);
  });
  test('Arrived, no-show and cancelled can be found too', () => {
    expect(matchesStatus('ARRIVED', 'CHECKED_IN')).toBe(true);
    expect(matchesStatus('NO_SHOW', 'MISSED')).toBe(true);
    expect(matchesStatus('CANCELLED', 'REJECTED')).toBe(true);
    expect(matchesStatus('ALL', 'ANYTHING')).toBe(true);
  });
});

test.describe('moving through the calendar', () => {
  test('a month on from 31 January is February, not March', () => {
    expect(stepDate(new Date(2027, 0, 31), 'month', 1).getMonth()).toBe(1);
    expect(stepDate(new Date(2027, 2, 31), 'month', -1).getMonth()).toBe(1);
  });
  test('the range covers whole weeks and the edges of a month', () => {
    const [ws, we] = viewRange(new Date(2026, 11, 30), 'week');
    expect([ws.getDate(), we.getDate()]).toEqual([27, 2]);
    const [ms, me] = viewRange(new Date(2027, 0, 15), 'month');
    expect([ms.getMonth(), ms.getDate(), me.getMonth(), me.getDate()]).toEqual([11, 27, 1, 6]);
  });
});

test.describe('the booking form', () => {
  const at = (date: string, time: string, now = '2026-12-26T18:00:00Z') =>
    bookingWarnings({ start: new Date(`${date}T${time}:00+02:00`), minutes: 30, branch, now: new Date(now) });

  test('says nothing about an ordinary time', () => {
    expect(at('2026-12-30', '08:59')).toHaveLength(1);
    expect(at('2026-12-30', '09:00')).toEqual([]);
    expect(at('2026-12-30', '16:30')).toEqual([]);
  });
  test('warns about the past, closed hours, closed days and holidays', () => {
    expect(at('2026-12-23', '10:00')[0]).toMatch(/already passed/);
    expect(at('2026-12-30', '18:00')[0]).toMatch(/Rosebank is open 09:00 to 17:00/);
    expect(at('2026-12-27', '10:00')[0]).toMatch(/Rosebank is closed on Sunday 27 December/);
    expect(at('2027-01-01', '10:00')[0]).toMatch(/Rosebank is closed on Friday 1 January/);
  });
  test('names the day and time by the branch clock', () => {
    expect(bookedText('2026-12-30T06:35:00.000Z', JHB)).toBe('Wed 30 Dec, 08:35');
  });
});

test('a holiday closes the calendar like a day off', () => {
  expect(mergeWorkingRangesForLocations([branch], 'b1', 5)).toEqual([[540, 1020]]);
  expect(mergeWorkingRangesForLocations([branch], 'b1', 5, '2027-01-01')).toEqual([]);
});

test('an exported cell is quoted and cannot start a formula', () => {
  expect(csvCell('Say "hi"')).toBe('"Say ""hi"""');
  expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
  expect(csvCell('+27821110000')).toBe('"+27821110000"');
});
