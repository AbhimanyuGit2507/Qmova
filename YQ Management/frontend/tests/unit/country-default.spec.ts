import { test, expect } from '@playwright/test';
import { countryForZone } from '../../src/lib/country-codes';

test('the branch timezone picks the phone country', () => {
  expect(countryForZone('Africa/Johannesburg')).toBe('ZA');
  expect(countryForZone('Asia/Kolkata')).toBe('IN');
  expect(countryForZone('Africa/Nairobi')).toBe('KE');
  expect(countryForZone('America/Chicago')).toBe('US');
  expect(countryForZone('Australia/Perth')).toBe('AU');
});

test('an unset or unknown zone leaves the browser default in charge', () => {
  for (const zone of [undefined, null, '', 'UTC', 'Mars/Olympus']) {
    expect(countryForZone(zone)).toBeUndefined();
  }
});
