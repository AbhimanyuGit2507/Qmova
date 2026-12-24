import { countryForZone } from './country-codes';

const PRESETS = {
  IN: { taxRegime: 'GST', defaultTaxRatePercent: '18', taxInclusive: false },
  ZA: { taxRegime: 'VAT', defaultTaxRatePercent: '15', taxInclusive: true },
  US: { taxRegime: 'Sales Tax', defaultTaxRatePercent: '8', taxInclusive: false },
  GB: { taxRegime: 'VAT', defaultTaxRatePercent: '20', taxInclusive: false },
  OTHER: { taxRegime: 'Tax', defaultTaxRatePercent: '0', taxInclusive: false },
};

export function taxPreset(country?: string | null) {
  const key = country && country in PRESETS ? (country as keyof typeof PRESETS) : 'OTHER';
  return PRESETS[key];
}

/** Starting values for a tenant that has saved no tax settings. */
export function taxDefaults(operatingCountries?: string[] | null, timezone?: string | null) {
  const found = operatingCountries?.[0] || countryForZone(timezone);
  const country = found && found in PRESETS ? found : 'OTHER';
  return { country, ...taxPreset(country) };
}

/** The defaults to offer when the saved tax country is not the business's own. */
export function taxMismatch(saved?: string | null, operatingCountries?: string[] | null, timezone?: string | null) {
  if (!saved || saved === 'OTHER') return null;
  const expected = taxDefaults(operatingCountries, timezone);
  return expected.country === 'OTHER' || expected.country === saved ? null : expected;
}

/** Tax shown to customers: only what the business saved, never a guess from the currency. */
export function customerTax(saved?: { defaultTaxRatePercent?: unknown; taxInclusive?: unknown } | null) {
  const rate = Number(saved?.defaultTaxRatePercent);
  return { taxRate: Number.isFinite(rate) && rate > 0 ? rate : 0, isTaxInclusive: Boolean(saved?.taxInclusive) };
}
