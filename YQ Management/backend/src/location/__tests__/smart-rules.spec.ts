import { fromZonedTime } from 'date-fns-tz';
import { openTimeLeft, readSmartRules, shortestWait } from '../smart-rules';

const TZ = 'Africa/Johannesburg';
// Monday 2026-12-14 at the given local time
const at = (hhmm: string) => fromZonedTime(`2026-12-14T${hhmm}:00`, TZ);
const branch = (businessHours: unknown) => ({
  useLocationHours: true,
  location: { timezone: TZ, businessHours },
});

describe('smart rules', () => {
  it('only stops walk-ins without being asked', () => {
    expect(readSmartRules(null)).toEqual({
      autoQueueBeforeStart: false,
      stopWalkInsPastClosing: true,
      completeOnCallNext: false,
    });
    expect(
      readSmartRules({
        completeOnCallNext: 'true',
        autoQueueBeforeStart: true,
        stopWalkInsPastClosing: false,
      }),
    ).toEqual({
      completeOnCallNext: false,
      autoQueueBeforeStart: true,
      stopWalkInsPastClosing: false,
    });
  });

  it('counts the open minutes left today, in branch time', () => {
    const svc = branch({
      monday: [
        { start: '09:00', end: '12:00' },
        { start: '13:00', end: '17:00' },
      ],
    });
    expect(openTimeLeft(svc, at('16:20'))).toEqual({
      left: 40,
      closesAt: '17:00',
    });
    // Lunch is not closing time, and before opening the whole day is left.
    expect(openTimeLeft(svc, at('11:00'))?.left).toBe(300);
    expect(openTimeLeft(svc, at('12:30'))?.left).toBe(240);
    expect(openTimeLeft(svc, at('08:00'))?.left).toBe(420);
    expect(openTimeLeft(svc, at('17:00'))).toEqual({ left: 0, closesAt: null });
  });

  it('has nothing left on a holiday', () => {
    const svc = branch({ monday: [{ start: '09:00', end: '17:00' }] });
    const holiday = {
      ...svc,
      location: { ...svc.location, exceptionDates: ['2026-12-14'] },
    };
    expect(openTimeLeft(holiday, at('10:00'))?.left).toBe(0);
  });

  it('reads the legacy {start,end} shape and the service override', () => {
    expect(
      openTimeLeft(
        branch({ monday: { start: '08:00', end: '18:00' } }),
        at('17:00'),
      )?.left,
    ).toBe(60);
    expect(
      openTimeLeft(
        {
          useLocationHours: false,
          businessHoursOverride: { monday: [{ start: '08:00', end: '10:00' }] },
          location: { timezone: TZ, businessHours: null },
        },
        at('09:30'),
      )?.left,
    ).toBe(30);
    expect(openTimeLeft(branch(null), at('09:30'))).toBeNull();
  });

  it('goes by the better of the two guesses at the wait', () => {
    const pace = { expectedDuration: 20, concurrentSlots: 2 };
    // Two at once: 6 people are 3 rounds of 20 minutes.
    expect(shortestWait(pace, { waiting: 6, wait: 120, team: 1 })).toBe(60);
    // Today goes faster than planned.
    expect(shortestWait(pace, { waiting: 6, wait: 35, team: 1 })).toBe(35);
    expect(shortestWait(pace, { waiting: 0, wait: 0, team: 1 })).toBe(0);
    // Three people on the team can each take one.
    expect(shortestWait(pace, { waiting: 6, wait: 120, team: 3 })).toBe(40);
  });
});
