import { tr } from '@/lib/i18n';
import { customerTax } from './tax-defaults';

/** The tax line on a bill, by the name the business chose: "VAT (15% included)". */
export function taxLabel(saved?: AnyFixMe): string {
  const { taxRate, isTaxInclusive } = customerTax(saved);
  const name = saved?.taxRegime && saved.taxRegime !== 'Tax' ? saved.taxRegime : tr('Tax');
  return `${name} (${taxRate}%${isTaxInclusive ? ` ${tr('Included')}` : ''})`;
}
