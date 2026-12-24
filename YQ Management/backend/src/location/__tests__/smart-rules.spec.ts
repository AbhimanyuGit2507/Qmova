import { fromZonedTime } from 'date-fns-tz';
import {
  minutesUntilClose,
  readSmartRules,
  waitRunsPastClose,
} from '../smart-rules';

const TZ = 'Africa/Johannesburg';
// Monday 2026-12-14 at the given local time
const at = (hhmm: string) => fromZonedTime(`2026-12-14T${hhmm}:00`, TZ);
const branch = (businessHours: unknown) => ({
  useLocationHours: true,
  location: { timezone: TZ, businessHours },
});

describe('smart rules', () => {
  it('every rule is off unless exactly true', () => {
    expect(readSmartRules(null)).toEqual({
      autoQueueBeforeStart: false,
      stopWalkInsPastClosing: false,
      completeOnCallNext: false,
    });
    expect(
      readSmartRules({
        completeOnCallNext: 'true',
        autoQueueBeforeStart: true,
      }),
    ).toMatchObject({ completeOnCallNext: false, autoQueueBeforeStart: true });
  });

  it('counts the open minutes left today, in branch time', () => {
    const svc = branch({
      monday: [
        { start: '09:00', end: '12:00' },
        { start: '13:00', end: '17:00' },
      ],
    });
    expect(minutesUntilClose(svc, at('16:20'))).toBe(40);
    expect(minutesUntilClose(svc, at('11:00'))).toBe(300); // lunch is not closing time
    expect(minutesUntilClose(svc, at('12:30'))).toBeNull(); // lunch break
  });

  it('reads the legacy {start,end} shape and the service override', () => {
    expect(
      minutesUntilClose(
        branch({ monday: { start: '08:00', end: '18:00' } }),
        at('17:00'),
      ),
    ).toBe(60);
    expect(
      minutesUntilClose(
        {
          useLocationHours: false,
          businessHoursOverride: { monday: [{ start: '08:00', end: '10:00' }] },
          location: { timezone: TZ, businessHours: null },
        },
        at('09:30'),
      ),
    ).toBe(30);
    expect(minutesUntilClose(branch(null), at('09:30'))).toBeNull();
  });

  it('flags a walk-in only when the wait reaches closing', () => {
    const base = { expectedDuration: 20, concurrentSlots: 2 };
    // 4 waiting over 2 lanes = 2 rounds x 20 min = 40 min
    expect(waitRunsPastClose({ ...base, waiting: 4, minutesLeft: 60 })).toBe(
      false,
    );
    expect(waitRunsPastClose({ ...base, waiting: 6, minutesLeft: 60 })).toBe(
      true,
    );
    expect(waitRunsPastClose({ ...base, waiting: 99, minutesLeft: null })).toBe(
      false,
    );
  });
});
