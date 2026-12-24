import { test, expect } from '@playwright/test';
import { waitMinutes } from '../../src/lib/tv-wait';

test('one estimate: the next arrival waits for everyone in the list', () => {
  const tokens = [{ expectedDuration: 30 }, {}, { emaExpectedDuration: 5, expectedDuration: 30 }];
  expect(waitMinutes(tokens.slice(0, 1))).toBe(30);
  expect(waitMinutes(tokens)).toBe(45);
});

test('a learned average never shows as a broken number', () => {
  expect(waitMinutes([{ emaExpectedDuration: 8.17 }, { emaExpectedDuration: 8.17 }])).toBe(17);
});
