import { test, expect } from '@playwright/test';
import { customerTax } from '../../src/lib/tax-defaults';

test('no tax is shown until the business saves its tax settings', () => {
  for (const saved of [undefined, null, {}, { defaultTaxRatePercent: 0 }, { defaultTaxRatePercent: 'abc' }]) {
    expect(customerTax(saved).taxRate).toBe(0);
  }
});

test('saved tax settings are used as they are', () => {
  expect(customerTax({ defaultTaxRatePercent: 15, taxInclusive: true })).toEqual({ taxRate: 15, isTaxInclusive: true });
  expect(customerTax({ defaultTaxRatePercent: '18' })).toEqual({ taxRate: 18, isTaxInclusive: false });
});
