import { formatInTimeZone } from 'date-fns-tz';
import {
  expandRecurrence,
  MAX_SERIES_OCCURRENCES,
  RecurrenceRule,
} from '../recurrence';

const iso = (dates: Date[]) => dates.map((d) => d.toISOString());
const local = (dates: Date[], tz: string, fmt = 'yyyy-MM-dd HH:mm') =>
  dates.map((d) => formatInTimeZone(d, tz, fmt));

describe('expandRecurrence', () => {
  describe('daily', () => {
    it('repeats every day for a count', () => {
      const r = expandRecurrence(new Date('2026-03-02T09:00:00Z'), 'UTC', {
        frequency: 'DAILY',
        interval: 1,
        count: 3,
      });
      expect(iso(r)).toEqual([
        '2026-03-02T09:00:00.000Z',
        '2026-03-03T09:00:00.000Z',
        '2026-03-04T09:00:00.000Z',
      ]);
    });

    it('honours the interval and an inclusive until', () => {
      const r = expandRecurrence(new Date('2026-03-02T09:00:00Z'), 'UTC', {
        frequency: 'DAILY',
        interval: 2,
        until: new Date('2026-03-08T09:00:00Z'),
      });
      expect(local(r, 'UTC', 'MM-dd')).toEqual([
        '03-02',
        '03-04',
        '03-06',
        '03-08',
      ]);
    });

    it('returns only the first when until is before the second', () => {
      const r = expandRecurrence(new Date('2026-03-02T09:00:00Z'), 'UTC', {
        frequency: 'DAILY',
        interval: 1,
        until: new Date('2026-03-02T10:00:00Z'),
      });
      expect(r).toHaveLength(1);
    });

    it('returns nothing when until is before the first start', () => {
      const r = expandRecurrence(new Date('2026-03-02T09:00:00Z'), 'UTC', {
        frequency: 'DAILY',
        interval: 1,
        until: new Date('2026-03-01T00:00:00Z'),
      });
      expect(r).toEqual([]);
    });
  });

  describe('weekly', () => {
    it('defaults to the weekday of the first appointment', () => {
      // 2026-03-04 is a Wednesday
      const r = expandRecurrence(new Date('2026-03-04T09:00:00Z'), 'UTC', {
        frequency: 'WEEKLY',
        interval: 1,
        count: 3,
      });
      expect(local(r, 'UTC', 'EEE yyyy-MM-dd')).toEqual([
        'Wed 2026-03-04',
        'Wed 2026-03-11',
        'Wed 2026-03-18',
      ]);
    });

    it('supports several weekdays and skips days before the start', () => {
      // Start Wed 2026-03-04; Mon/Wed/Fri
      const r = expandRecurrence(new Date('2026-03-04T09:00:00Z'), 'UTC', {
        frequency: 'WEEKLY',
        interval: 1,
        weekdays: [5, 1, 3],
        count: 5,
      });
      expect(local(r, 'UTC', 'EEE yyyy-MM-dd')).toEqual([
        'Wed 2026-03-04',
        'Fri 2026-03-06',
        'Mon 2026-03-09',
        'Wed 2026-03-11',
        'Fri 2026-03-13',
      ]);
    });

    it('counts the interval in weeks from the first week', () => {
      const r = expandRecurrence(new Date('2026-03-04T09:00:00Z'), 'UTC', {
        frequency: 'WEEKLY',
        interval: 2,
        weekdays: [1, 3],
        count: 4,
      });
      expect(local(r, 'UTC', 'EEE yyyy-MM-dd')).toEqual([
        'Wed 2026-03-04',
        'Mon 2026-03-16',
        'Wed 2026-03-18',
        'Mon 2026-03-30',
      ]);
    });

    it('treats Sunday as the end of the Monday-first week', () => {
      // Start Sun 2026-03-01; Sundays only, so one per week
      const r = expandRecurrence(new Date('2026-03-01T09:00:00Z'), 'UTC', {
        frequency: 'WEEKLY',
        interval: 1,
        weekdays: [0],
        count: 2,
      });
      expect(local(r, 'UTC', 'EEE yyyy-MM-dd')).toEqual([
        'Sun 2026-03-01',
        'Sun 2026-03-08',
      ]);
    });
  });

  describe('monthly', () => {
    it('repeats on the same day of the month', () => {
      const r = expandRecurrence(new Date('2026-01-15T09:00:00Z'), 'UTC', {
        frequency: 'MONTHLY',
        interval: 1,
        count: 3,
      });
      expect(local(r, 'UTC', 'yyyy-MM-dd')).toEqual([
        '2026-01-15',
        '2026-02-15',
        '2026-03-15',
      ]);
    });

    it('uses the last day of a shorter month and recovers afterwards', () => {
      const r = expandRecurrence(new Date('2026-01-31T09:00:00Z'), 'UTC', {
        frequency: 'MONTHLY',
        interval: 1,
        count: 4,
      });
      expect(local(r, 'UTC', 'yyyy-MM-dd')).toEqual([
        '2026-01-31',
        '2026-02-28',
        '2026-03-31',
        '2026-04-30',
      ]);
    });

    it('handles a leap February and year rollover', () => {
      const r = expandRecurrence(new Date('2027-12-29T09:00:00Z'), 'UTC', {
        frequency: 'MONTHLY',
        interval: 2,
        count: 3,
      });
      expect(local(r, 'UTC', 'yyyy-MM-dd')).toEqual([
        '2027-12-29',
        '2028-02-29',
        '2028-04-29',
      ]);
    });
  });

  describe('daylight saving time', () => {
    const tz = 'America/New_York';

    it('keeps 09:00 local across the spring-forward change (daily)', () => {
      // US clocks go forward on 2026-03-08
      const first = new Date('2026-03-07T14:00:00Z'); // 09:00 EST
      const r = expandRecurrence(first, tz, {
        frequency: 'DAILY',
        interval: 1,
        count: 3,
      });
      expect(local(r, tz)).toEqual([
        '2026-03-07 09:00',
        '2026-03-08 09:00',
        '2026-03-09 09:00',
      ]);
      // the UTC instant moved by an hour
      expect(iso(r)).toEqual([
        '2026-03-07T14:00:00.000Z',
        '2026-03-08T13:00:00.000Z',
        '2026-03-09T13:00:00.000Z',
      ]);
    });

    it('keeps 09:00 local across the fall-back change (weekly)', () => {
      // US clocks go back on 2026-11-01
      const first = new Date('2026-10-25T13:00:00Z'); // 09:00 EDT
      const r = expandRecurrence(first, tz, {
        frequency: 'WEEKLY',
        interval: 1,
        count: 3,
      });
      expect(local(r, tz)).toEqual([
        '2026-10-25 09:00',
        '2026-11-01 09:00',
        '2026-11-08 09:00',
      ]);
      expect(iso(r)[2]).toBe('2026-11-08T14:00:00.000Z');
    });

    it('does not skip or repeat a day around the transition (southern hemisphere)', () => {
      const sydney = 'Australia/Sydney';
      // Sydney clocks go forward on 2026-10-04
      const first = new Date('2026-10-02T23:00:00Z'); // 09:00 AEST on the 3rd
      const r = expandRecurrence(first, sydney, {
        frequency: 'DAILY',
        interval: 1,
        count: 4,
      });
      expect(local(r, sydney)).toEqual([
        '2026-10-03 09:00',
        '2026-10-04 09:00',
        '2026-10-05 09:00',
        '2026-10-06 09:00',
      ]);
    });

    it('moves a time that falls in the skipped hour to a valid local time on the same date', () => {
      // 02:30 local does not exist on 2026-03-08 in New York
      const first = new Date('2026-03-07T07:30:00Z'); // 02:30 EST on the 7th
      const r = expandRecurrence(first, tz, {
        frequency: 'DAILY',
        interval: 1,
        count: 3,
      });
      expect(local(r, tz, 'yyyy-MM-dd')).toEqual([
        '2026-03-07',
        '2026-03-08',
        '2026-03-09',
      ]);
      expect(local([r[2]], tz)).toEqual(['2026-03-09 02:30']);
    });

    it('handles a time inside the repeated hour without throwing', () => {
      // 01:30 local happens twice on 2026-11-01 in New York
      const first = new Date('2026-10-31T05:30:00Z'); // 01:30 EDT on the 31st
      const r = expandRecurrence(first, tz, {
        frequency: 'DAILY',
        interval: 1,
        count: 3,
      });
      expect(local(r, tz, 'yyyy-MM-dd HH:mm')).toEqual([
        '2026-10-31 01:30',
        '2026-11-01 01:30',
        '2026-11-02 01:30',
      ]);
    });

    it('uses the local date, not the UTC date, near midnight', () => {
      // 23:30 in Los Angeles is already the next day in UTC
      const la = 'America/Los_Angeles';
      const first = new Date('2026-06-02T06:30:00Z'); // 2026-06-01 23:30 PDT
      const r = expandRecurrence(first, la, {
        frequency: 'WEEKLY',
        interval: 1,
        count: 2,
      });
      expect(local(r, la, 'EEE yyyy-MM-dd HH:mm')).toEqual([
        'Mon 2026-06-01 23:30',
        'Mon 2026-06-08 23:30',
      ]);
    });
  });

  describe('validation', () => {
    const first = new Date('2026-03-02T09:00:00Z');
    const base: RecurrenceRule = { frequency: 'DAILY', interval: 1, count: 2 };

    it('requires a count or an until date', () => {
      expect(() =>
        expandRecurrence(first, 'UTC', { frequency: 'DAILY', interval: 1 }),
      ).toThrow('count or an until');
    });

    it('rejects a bad interval, count, weekday and time zone', () => {
      expect(() =>
        expandRecurrence(first, 'UTC', { ...base, interval: 0 }),
      ).toThrow(RangeError);
      expect(() =>
        expandRecurrence(first, 'UTC', { ...base, interval: 1.5 }),
      ).toThrow(RangeError);
      expect(() =>
        expandRecurrence(first, 'UTC', { ...base, count: 0 }),
      ).toThrow(RangeError);
      expect(() =>
        expandRecurrence(first, 'UTC', {
          ...base,
          frequency: 'WEEKLY',
          weekdays: [7],
        }),
      ).toThrow(RangeError);
      expect(() => expandRecurrence(first, 'Not/AZone', base)).toThrow(
        'Unknown time zone',
      );
      expect(() => expandRecurrence(new Date('x'), 'UTC', base)).toThrow(
        RangeError,
      );
    });

    it('caps the series size', () => {
      expect(() =>
        expandRecurrence(first, 'UTC', {
          ...base,
          count: MAX_SERIES_OCCURRENCES + 1,
        }),
      ).toThrow(RangeError);
      expect(() =>
        expandRecurrence(first, 'UTC', {
          frequency: 'DAILY',
          interval: 1,
          until: new Date('2030-01-01T00:00:00Z'),
        }),
      ).toThrow('at most');
      expect(
        expandRecurrence(first, 'UTC', {
          ...base,
          count: MAX_SERIES_OCCURRENCES,
        }),
      ).toHaveLength(MAX_SERIES_OCCURRENCES);
    });
  });
});
