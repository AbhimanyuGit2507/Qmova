import { expect, test } from '@playwright/test';
import { change, hourRange, weekLabel } from '../../src/lib/weekly-report';

test('says in words how the week compares, and nothing when it was not measured', () => {
  expect(change(12, 20, 'min')).toBe('8 min less than the week before');
  expect(change(40, 31)).toBe('9 more than the week before');
  expect(change(5, 5)).toBe('Same as the week before');
  expect(change(null, 5)).toBe('');
});

test('shows the week on the business calendar', () => {
  expect(
    weekLabel({ from: '2026-12-13T22:00:00.000Z', to: '2026-12-20T22:00:00.000Z', timezone: 'Africa/Johannesburg' }),
  ).toBe('Mon 14 Dec to Sun 20 Dec');
  expect(hourRange(23)).toBe('23:00 to 00:00');
});
