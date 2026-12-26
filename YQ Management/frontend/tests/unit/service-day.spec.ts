import { expect, test } from '@playwright/test';
import { openRangesOn, placesOn } from '../../src/lib/service-day';
import { walkInWarning, type LineOutlook } from '../../src/hooks/useLineOutlook';

const MON = '2026-12-14';
const SUN = '2026-12-13';
const branch = {
  businessHours: { monday: [{ start: '09:00', end: '12:00' }, { start: '13:00', end: '17:00' }] },
  exceptionDates: [{ date: '2026-12-21' }],
};

test('places follow the hours, the length and how many at once', () => {
  expect(placesOn({ expectedDuration: 30, concurrentSlots: 1 }, branch, MON)).toBe(14);
  expect(placesOn({ expectedDuration: 30, concurrentSlots: 3 }, branch, MON)).toBe(42);
  // 45 minutes and 15 to clean up: three before lunch, four after.
  expect(placesOn({ expectedDuration: 45, bufferDuration: 15 }, branch, MON)).toBe(7);
});

test('a closed day has no places, holidays included', () => {
  expect(placesOn({ expectedDuration: 30 }, branch, SUN)).toBe(0);
  expect(placesOn({ expectedDuration: 30 }, branch, '2026-12-21')).toBe(0);
});

test('a service with its own hours does not follow the branch', () => {
  const own = {
    expectedDuration: 60,
    useLocationHours: false,
    businessHoursOverride: { sunday: [{ start: '10:00', end: '14:00' }] },
  };
  expect(placesOn(own, branch, SUN)).toBe(4);
  expect(openRangesOn(own, branch, MON)).toEqual([]);
});

const line = (queueId: string, warning: string | null) =>
  ({ queueId, services: [{ id: 's1', warning }] }) as LineOutlook;

test('a walk-in is only warned about when no line can take them', () => {
  expect(walkInWarning([line('a', 'full'), line('b', null)], 's1')).toBeNull();
  expect(walkInWarning([line('a', 'full'), line('b', 'late')], 's1')).toBe('full');
  expect(walkInWarning([line('a', 'full'), line('b', null)], 's1', 'a')).toBe('full');
  expect(walkInWarning([line('a', 'full')], 'other')).toBeNull();
  expect(walkInWarning([], 's1')).toBeNull();
});
