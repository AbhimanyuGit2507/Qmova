/**
 * Who issues Qmova's subscription invoices. Every value comes from the
 * environment and nothing here is guessed: without a legal name and address no
 * invoice is made (the customer gets a payment receipt), and without a tax
 * number and rate no document is called a tax invoice.
 */
export interface Seller {
  legalName: string;
  address: string;
  /** ISO 3166 two-letter code. */
  countryCode: string;
  registrationNumber?: string;
  /** Tax classification of the service, e.g. the SAC code on Indian invoices. */
  serviceCode?: string;
  invoicePrefix: string;
  tax?: SellerTax;
}

export interface SellerTax {
  /** What the tax is called, e.g. VAT or GST. */
  label: string;
  number: string;
  ratePercent: number;
  /** Payments before this day are not taxed (registration date). */
  effectiveFrom?: Date;
}

const DEFAULT_PREFIX = 'QM';

export function sellerFromEnv(env: NodeJS.ProcessEnv = process.env): {
  seller: Seller | null;
  /** Settings still missing for a full tax invoice. */
  missing: string[];
} {
  const read = (key: string) => (env[key] ?? '').trim();
  const missing = [
    'BILLING_SELLER_LEGAL_NAME',
    'BILLING_SELLER_ADDRESS',
    'BILLING_SELLER_COUNTRY',
    'BILLING_SELLER_TAX_NUMBER',
    'BILLING_SELLER_TAX_RATE_PERCENT',
  ].filter((key) => !read(key));

  const legalName = read('BILLING_SELLER_LEGAL_NAME');
  const address = read('BILLING_SELLER_ADDRESS').replace(/\\n/g, '\n');
  const countryCode = read('BILLING_SELLER_COUNTRY').toUpperCase();
  if (!legalName || !address || !/^[A-Z]{2}$/.test(countryCode)) {
    return { seller: null, missing };
  }

  const prefix = read('BILLING_INVOICE_PREFIX').toUpperCase();
  const seller: Seller = {
    legalName,
    address,
    countryCode,
    registrationNumber: read('BILLING_SELLER_REGISTRATION_NUMBER') || undefined,
    serviceCode: read('BILLING_SELLER_SERVICE_CODE') || undefined,
    // Indian invoice numbers may have 16 characters at most, hence 4 here.
    invoicePrefix: /^[A-Z0-9]{1,4}$/.test(prefix) ? prefix : DEFAULT_PREFIX,
  };

  const number = read('BILLING_SELLER_TAX_NUMBER');
  const rate = Number(read('BILLING_SELLER_TAX_RATE_PERCENT'));
  if (number && rate > 0 && rate < 100) {
    const from = read('BILLING_SELLER_TAX_EFFECTIVE_FROM');
    const effectiveFrom = from ? new Date(from) : undefined;
    if (effectiveFrom && Number.isNaN(effectiveFrom.getTime())) {
      throw new Error(
        'BILLING_SELLER_TAX_EFFECTIVE_FROM must be a date such as 2026-04-01',
      );
    }
    seller.tax = {
      label:
        read('BILLING_SELLER_TAX_LABEL') ||
        (countryCode === 'IN' ? 'GST' : 'VAT'),
      number,
      ratePercent: rate,
      effectiveFrom,
    };
  }
  return { seller, missing };
}
