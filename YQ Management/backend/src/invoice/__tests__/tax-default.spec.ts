import { computeTax, defaultTaxConfigForCurrency } from '../tax-engine';

describe('defaultTaxConfigForCurrency', () => {
  it('charges and shows no tax until the business sets it up', () => {
    // A business that is not registered for VAT may not put VAT on an invoice.
    for (const currency of ['zar', 'GBP', 'EUR', 'INR', 'JPY', undefined]) {
      const c = defaultTaxConfigForCurrency(currency);
      const t = computeTax(
        5000,
        c.country,
        c.defaultTaxRatePercent,
        c.taxInclusive,
      );
      expect(t.totalTax).toBe(0);
      expect(t.total).toBe(5000);
    }
  });

  it('keeps the country that goes with the currency', () => {
    expect(defaultTaxConfigForCurrency('zar').country).toBe('ZA');
    expect(defaultTaxConfigForCurrency().country).toBe('ZA');
    expect(defaultTaxConfigForCurrency('GBP').country).toBe('GB');
    expect(defaultTaxConfigForCurrency('INR').country).toBe('IN');
    expect(defaultTaxConfigForCurrency('JPY').country).toBe('OTHER');
  });
});
