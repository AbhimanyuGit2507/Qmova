import { computeTax, defaultTaxConfigForCurrency } from '../tax-engine';

describe('defaultTaxConfigForCurrency', () => {
  it('ZAR is South African VAT 15% inclusive, matching the booking page', () => {
    const c = defaultTaxConfigForCurrency('zar');
    expect(c).toEqual({
      country: 'ZA',
      defaultTaxRatePercent: 15,
      taxInclusive: true,
    });
    const t = computeTax(
      5000,
      c.country,
      c.defaultTaxRatePercent,
      c.taxInclusive,
    );
    expect(t.totalTax).toBeCloseTo(652.17, 2);
    expect(t.total).toBe(5000);
  });
  it('no currency means ZAR; unknown currencies carry no tax', () => {
    expect(defaultTaxConfigForCurrency().defaultTaxRatePercent).toBe(15);
    expect(defaultTaxConfigForCurrency('JPY').defaultTaxRatePercent).toBe(0);
  });
  it('INR keeps GST 18% exclusive', () => {
    expect(defaultTaxConfigForCurrency('INR')).toMatchObject({
      country: 'IN',
      defaultTaxRatePercent: 18,
      taxInclusive: false,
    });
  });
});
