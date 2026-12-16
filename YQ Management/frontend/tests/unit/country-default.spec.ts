import { test, expect } from '@playwright/test';
import { countryForCurrency } from '../../src/lib/country-codes';

test('the business currency picks the dialling country', () => {
  expect(countryForCurrency('ZAR')).toBe('ZA');
  expect(countryForCurrency('inr')).toBe('IN');
  expect(countryForCurrency('EUR')).toBeUndefined();
  expect(countryForCurrency(undefined)).toBeUndefined();
});
