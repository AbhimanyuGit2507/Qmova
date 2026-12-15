import { test, expect } from '@playwright/test';
import { normalizeSlots } from '../../src/lib/slots';

test.describe('normalizeSlots', () => {
  test('reads {time, available} objects', () => {
    expect(
      normalizeSlots([
        { time: '2026-12-16T09:00:00.000Z', available: true },
        { time: '2026-12-16T09:15:00.000Z', available: false },
      ]),
    ).toEqual([
      { time: '2026-12-16T09:00:00.000Z', available: true },
      { time: '2026-12-16T09:15:00.000Z', available: false },
    ]);
  });
  test('accepts bare ISO strings', () => {
    expect(normalizeSlots(['2026-12-16T09:00:00.000Z'])).toEqual([
      { time: '2026-12-16T09:00:00.000Z', available: true },
    ]);
  });
  test('drops junk and non-arrays', () => {
    expect(normalizeSlots([null, 3, { time: 'nope' }, 'bad'])).toEqual([]);
    expect(normalizeSlots(undefined)).toEqual([]);
    expect(normalizeSlots({ slots: [] })).toEqual([]);
  });
});
