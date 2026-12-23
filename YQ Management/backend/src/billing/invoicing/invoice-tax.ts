import type { Seller } from './seller.config';

export interface TaxLine {
  label: string;
  ratePercent: number;
  amount: number;
}

export interface InvoiceTotals {
  documentType: 'Tax Invoice' | 'Invoice';
  subtotal: number;
  taxAmount: number;
  total: number;
  taxLines: TaxLine[];
  /** Said on the invoice when a registered seller charged no tax. */
  taxNote?: string;
}

interface Buyer {
  countryCode?: string | null;
  taxNumber?: string | null;
}

/** The first two digits of an Indian GST number are the state code. */
function gstState(taxNumber: string | null | undefined): string | null {
  const m = /^(\d{2})[A-Z0-9]{13}$/i.exec((taxNumber ?? '').trim());
  return m ? m[1] : null;
}

/**
 * Splits what was actually charged into net and tax. Checkout adds nothing on
 * top of the plan price, so the tax is the part already inside the total and
 * an invoice always equals the payment. A buyer with no country on file counts
 * as local, which never under-declares tax.
 */
export function invoiceTotals(
  total: number,
  paidAt: Date,
  seller: Seller,
  buyer: Buyer,
): InvoiceTotals {
  const { tax } = seller;
  const untaxed = { subtotal: total, taxAmount: 0, total, taxLines: [] };
  if (!tax || (tax.effectiveFrom && paidAt < tax.effectiveFrom)) {
    return { documentType: 'Invoice', ...untaxed };
  }
  const buyerCountry = (buyer.countryCode || seller.countryCode).toUpperCase();
  if (buyerCountry !== seller.countryCode) {
    return {
      documentType: 'Tax Invoice',
      ...untaxed,
      taxNote: `No ${tax.label} charged: the customer is outside the seller's country.`,
    };
  }

  const taxAmount = Math.round(
    (total * tax.ratePercent) / (100 + tax.ratePercent),
  );
  let taxLines: TaxLine[] = [
    { label: tax.label, ratePercent: tax.ratePercent, amount: taxAmount },
  ];
  if (seller.countryCode === 'IN') {
    const sellerState = gstState(tax.number);
    const buyerState = gstState(buyer.taxNumber) ?? sellerState;
    if (buyerState === sellerState) {
      const half = Math.floor(taxAmount / 2);
      const ratePercent = tax.ratePercent / 2;
      taxLines = [
        { label: 'CGST', ratePercent, amount: half },
        { label: 'SGST', ratePercent, amount: taxAmount - half },
      ];
    } else {
      taxLines[0].label = 'IGST';
    }
  }
  return {
    documentType: 'Tax Invoice',
    subtotal: total - taxAmount,
    taxAmount,
    total,
    taxLines,
  };
}

/**
 * Number series, one per tax year. India's runs April to March; elsewhere the
 * calendar year is used.
 */
export function invoiceSeries(seller: Seller, issuedAt: Date): string {
  const startsLater =
    seller.countryCode === 'IN' && issuedAt.getUTCMonth() < 3 ? 1 : 0;
  return `${seller.invoicePrefix}-${issuedAt.getUTCFullYear() - startsLater}`;
}

export function invoiceNumber(series: string, sequence: number): string {
  return `${series}-${String(sequence).padStart(6, '0')}`;
}
