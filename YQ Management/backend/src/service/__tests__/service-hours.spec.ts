import {
  isOpenAt,
  openRanges,
  readWeek,
  suggestedWeek,
  weekProblem,
  restOfDay,
} from '@yq/shared';
import { ServiceService } from '../service.service';
import { checkHours } from '../service-hours';

const at = (clock: string) => {
  const [h, m] = clock.split(':').map(Number);
  return h * 60 + m;
};
const FRI = 5;
const SAT = 6;

describe('reading opening hours', () => {
  it('reads every shape that was ever saved', () => {
    const nine = [{ start: '09:00', end: '17:00' }];
    expect(readWeek({ Monday: nine })?.monday).toEqual(nine);
    expect(
      readWeek({ monday: { start: '09:00', end: '17:00' } })?.monday,
    ).toEqual(nine);
    expect(
      readWeek([{ day: 'MONDAY', startTime: '09:00', endTime: '17:00' }])
        ?.monday,
    ).toEqual(nine);
    expect(
      readWeek({ monday: { ...nine[0], closed: true }, tuesday: null })?.monday,
    ).toEqual([]);
    expect(readWeek(null)).toBeNull();
    expect(readWeek({})).toBeNull();
    expect(readWeek([])).toBeNull();
  });

  it('stays open after midnight', () => {
    const bar = readWeek({ friday: [{ start: '18:00', end: '02:00' }] })!;
    expect(isOpenAt(bar, FRI, at('23:59'))).toBe(true);
    expect(isOpenAt(bar, SAT, at('01:59'))).toBe(true);
    expect(isOpenAt(bar, SAT, at('02:00'))).toBe(false);
    expect(isOpenAt(bar, FRI, at('01:00'))).toBe(false);
    expect(restOfDay(bar, FRI, at('23:00'))).toEqual({
      left: 180,
      closes: at('02:00'),
    });
    // An hour before it shuts, tonight does not count.
    expect(restOfDay(bar, FRI + 1, at('01:00')).left).toBe(60);
  });

  it('keeps a break after midnight in the same night', () => {
    const bar = readWeek({
      friday: [
        { start: '18:00', end: '00:30' },
        { start: '00:45', end: '02:00' },
      ],
    })!;
    expect(openRanges(bar, SAT)).toEqual([
      { from: 0, to: 30 },
      { from: 45, to: 120 },
    ]);
  });

  it('is open all day from midnight to midnight', () => {
    const day = readWeek({ friday: [{ start: '00:00', end: '00:00' }] })!;
    expect(openRanges(day, FRI)).toEqual([{ from: 0, to: 1440 }]);
    expect(openRanges(day, SAT)).toEqual([]);
  });

  it('suggests Saturdays to a salon and not to an office', () => {
    expect(suggestedWeek('salon').saturday).toHaveLength(1);
    expect(suggestedWeek('general').saturday).toEqual([]);
  });

  it.each([
    ['a day that does not exist', { funday: [] }],
    [
      'a time that does not exist',
      { monday: [{ start: '9am', end: '17:00' }] },
    ],
    ['words', 'always'],
  ])('refuses %s', (_what, hours) => {
    expect(weekProblem(hours)).toEqual(expect.any(String));
    expect(() => checkHours(hours)).toThrow();
  });

  it('accepts closed days and no hours at all', () => {
    expect(weekProblem({ monday: [], sunday: null })).toBeNull();
    expect(weekProblem(null)).toBeNull();
  });
});

describe('times a customer can book', () => {
  // The next Monday that is at least a week away.
  const monday = new Date(Date.now() + 7 * 864e5);
  while (monday.getUTCDay() !== 1) monday.setUTCDate(monday.getUTCDate() + 1);
  const date = monday.toISOString().slice(0, 10);

  const times = async (hours: unknown, more: object = {}, person?: object) => {
    const prisma: any = {
      service: {
        findUnique: jest.fn().mockResolvedValue({
          id: 's1',
          tenantId: 't1',
          allowAppointments: true,
          useLocationHours: true,
          expectedDuration: 60,
          appointmentGranularityMins: 60,
          concurrentSlots: 1,
          location: { timezone: 'Africa/Johannesburg', businessHours: hours },
          ...more,
        }),
      },
      staff: { findFirst: jest.fn().mockResolvedValue(person ?? null) },
      visit: { findMany: jest.fn().mockResolvedValue([]) },
      appointment: { findMany: jest.fn().mockResolvedValue([]) },
      blockOff: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const svc = new ServiceService(prisma, {} as any, {} as any);
    const slots = await svc.getAvailableSlots(
      's1',
      date,
      person ? 'p1' : undefined,
    );
    return slots.filter((s) => s.available).map((s) => s.localTime);
  };
  const lunch = {
    monday: [
      { start: '10:00', end: '12:00' },
      { start: '13:00', end: '15:00' },
    ],
  };

  it('never offers the lunch break, however many people work', async () => {
    const want = ['10:00', '11:00', '13:00', '14:00'];
    expect(await times(lunch)).toEqual(want);
    expect(await times(lunch, { concurrentSlots: 5 })).toEqual(want);
  });

  it('offers the last hours of a night until closing', async () => {
    expect(await times({ monday: [{ start: '21:00', end: '01:00' }] })).toEqual(
      ['21:00', '22:00', '23:00'],
    );
    expect(await times({ sunday: [{ start: '21:00', end: '02:00' }] })).toEqual(
      ['00:00', '01:00'],
    );
  });

  it('keeps to the hours of the chosen person', async () => {
    const person = (weeklySchedule: unknown, exceptionDates: unknown = []) =>
      times(lunch, {}, { weeklySchedule, exceptionDates });
    expect(
      await person({ monday: [{ start: '11:00', end: '14:00' }] }),
    ).toEqual(['11:00', '13:00']);
    expect(
      await person({ tuesday: [{ start: '11:00', end: '14:00' }] }),
    ).toEqual([]);
    expect(await person(null)).toHaveLength(4);
    expect(await person(null, [{ date }])).toEqual([]);
  });

  it('is closed on a holiday', async () => {
    expect(
      await times(null, {
        location: { timezone: 'UTC', exceptionDates: [date] },
      }),
    ).toEqual([]);
  });
});
