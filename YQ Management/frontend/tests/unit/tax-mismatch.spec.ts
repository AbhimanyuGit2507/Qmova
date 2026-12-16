import { test, expect } from '@playwright/test';
import { taxMismatch } from '../../src/lib/tax-defaults';

test('a South African business saved with India tax is flagged', () => {
  expect(taxMismatch('IN', ['ZA'])?.country).toBe('ZA');
  expect(taxMismatch('IN', [], 'Africa/Johannesburg')?.country).toBe('ZA');
});

test('no flag when it matches, nothing is saved, or the choice or country is unknown', () => {
  expect(taxMismatch('ZA', ['ZA'])).toBeNull();
  expect(taxMismatch(undefined, ['ZA'])).toBeNull();
  expect(taxMismatch('OTHER', ['ZA'])).toBeNull();
  expect(taxMismatch('IN', [], 'Pacific/Fiji')).toBeNull();
});
