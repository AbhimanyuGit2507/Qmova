/** Cents as a customer reads them: "R450.00", "$45.00". */
export function formatMoney(
  cents: number,
  currency: string | null | undefined,
): string {
  try {
    return new Intl.NumberFormat('en', {
      style: 'currency',
      currency: currency || 'ZAR',
      currencyDisplay: 'narrowSymbol',
    })
      .format(cents / 100)
      .replace(/^(\D)\s/, '$1');
  } catch {
    return `${currency} ${(cents / 100).toFixed(2)}`;
  }
}
