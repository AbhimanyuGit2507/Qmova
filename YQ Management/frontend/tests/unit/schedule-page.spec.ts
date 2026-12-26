import { test, expect } from '@playwright/test';
import { capacityUsed, csvCell, matchesStatus, scheduleDayStats } from '../../src/lib/schedule-stats';
import { awayText, bookedText, bookingWarnings, viewRange, stepDate } from '../../src/lib/booking-time';
import { bothRanges, mergeWorkingRangesForLocations, personRangesForDay } from '../../src/components/calendar/calendar-logic';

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

test.describe('when a provider works', () => {
  const morning = [{ start: '08:00', end: '12:00' }];
  const doctor = {
    name: 'Dr Zungu',
    weeklySchedule: { ...nineToFive, wednesday: morning, thursday: [{ start: '09:00', end: '12:00' }, { start: '13:00', end: '17:00' }] },
    exceptionDates: ['2027-01-04'],
  };

  test('their own hours, a day off, and nothing when no hours were set', () => {
    expect(personRangesForDay(doctor, 3, '2026-12-30')).toEqual([[480, 720]]);
    expect(personRangesForDay(doctor, 1, '2027-01-04')).toEqual([]);
    expect(personRangesForDay(doctor, 6, '2027-01-02')).toEqual([]);
    expect(personRangesForDay({ weeklySchedule: null }, 1, '2026-12-28')).toBeNull();
    expect(personRangesForDay({ weeklySchedule: null, exceptionDates: ['2026-12-28'] }, 1, '2026-12-28')).toEqual([]);
  });
  test('only the time both the branch and the person are there counts', () => {
    expect(bothRanges([[540, 1020]], [[480, 720]])).toEqual([[540, 720]]);
    expect(bothRanges([[540, 1020]], [[480, 600], [900, 1100]])).toEqual([[540, 600], [900, 1020]]);
    expect(bothRanges(null, [[480, 720]])).toEqual([[480, 720]]);
    expect(bothRanges([[540, 1020]], null)).toEqual([[540, 1020]]);
    expect(bothRanges(null, null)).toBeNull();
    expect(bothRanges([], [[480, 720]])).toEqual([]);
  });
  test('the form says why they are not there', () => {
    const wall = (d: number, h: number, m = 0, month = 11) => new Date(month === 11 ? 2026 : 2027, month, d, h, m);
    expect(awayText(doctor, wall(30, 11), 60)).toBeNull();
    expect(awayText(doctor, wall(30, 11, 30), 60)).toBe('Dr Zungu works 08:00 to 12:00 on Wednesdays.');
    expect(awayText(doctor, wall(31, 12), 30)).toBe('Dr Zungu works 09:00 to 12:00 and 13:00 to 17:00 on Thursdays.');
    expect(awayText(doctor, wall(4, 10, 0, 0), 30)).toBe('Dr Zungu is off on Monday 4 January.');
    const both = bookingWarnings({ start: new Date('2027-01-04T18:00:00+02:00'), minutes: 30, branch, person: doctor, now: new Date('2026-12-26') });
    expect(both).toHaveLength(2);
  });
});
