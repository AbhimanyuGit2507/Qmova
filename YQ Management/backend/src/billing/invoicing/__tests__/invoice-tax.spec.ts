import { invoiceNumber, invoiceSeries, invoiceTotals } from '../invoice-tax';
import { type Seller, sellerFromEnv } from '../seller.config';

const paidAt = new Date('2026-06-15T10:00:00Z');
const full = {
  BILLING_SELLER_LEGAL_NAME: 'Example Seller',
  BILLING_SELLER_ADDRESS: '1 Test Street\\nTest City',
  BILLING_SELLER_COUNTRY: 'za',
  BILLING_SELLER_TAX_NUMBER: '4000000000',
  BILLING_SELLER_TAX_RATE_PERCENT: '15',
};
const seller = (over: Record<string, string> = {}): Seller => {
  const { seller: s } = sellerFromEnv({ ...full, ...over });
  if (!s) throw new Error('seller expected');
  return s;
};

describe('seller details', () => {
  it('come only from settings and name what is missing', () => {
    const none = sellerFromEnv({});
    expect(none.seller).toBeNull();
    expect(none.missing).toContain('BILLING_SELLER_LEGAL_NAME');
    expect(sellerFromEnv(full).missing).toEqual([]);
    expect(seller().address).toBe('1 Test Street\nTest City');
  });

  it.each<Record<string, string>>([
    { BILLING_SELLER_TAX_NUMBER: '' },
    { BILLING_SELLER_TAX_RATE_PERCENT: '' },
    { BILLING_SELLER_TAX_RATE_PERCENT: 'abc' },
  ])('without a tax number and rate it is not a tax invoice %j', (over) => {
    expect(invoiceTotals(11500, paidAt, seller(over), {})).toEqual({
      documentType: 'Invoice',
      subtotal: 11500,
      taxAmount: 0,
      total: 11500,
      taxLines: [],
    });
  });
});

describe('invoice tax', () => {
  it('is the part already inside what was charged', () => {
    expect(
      invoiceTotals(11500, paidAt, seller(), { countryCode: 'ZA' }),
    ).toMatchObject({
      documentType: 'Tax Invoice',
      subtotal: 10000,
      taxAmount: 1500,
      total: 11500,
      taxLines: [{ label: 'VAT', ratePercent: 15, amount: 1500 }],
    });
  });

  it('always adds up to the payment, whatever the rounding', () => {
    for (let total = 1; total < 500; total++) {
      const t = invoiceTotals(total, paidAt, seller(), {});
      expect(t.subtotal + t.taxAmount).toBe(total);
    }
  });

  it('is not charged to a customer abroad, and the invoice says so', () => {
    const t = invoiceTotals(9900, paidAt, seller(), { countryCode: 'GB' });
    expect(t).toMatchObject({ taxAmount: 0, subtotal: 9900 });
    expect(t.taxNote).toContain('No VAT charged');
  });

  it('starts on the registration date', () => {
    const s = seller({ BILLING_SELLER_TAX_EFFECTIVE_FROM: '2026-07-01' });
    expect(invoiceTotals(11500, paidAt, s, {}).documentType).toBe('Invoice');
  });

  it('splits Indian GST by state', () => {
    const s = seller({
      BILLING_SELLER_COUNTRY: 'IN',
      BILLING_SELLER_TAX_NUMBER: '29ABCDE1234F1Z5',
      BILLING_SELLER_TAX_RATE_PERCENT: '18',
    });
    const same = invoiceTotals(118_01, paidAt, s, {
      countryCode: 'IN',
      taxNumber: '29ZZZZZ9999Z1Z9',
    });
    expect(same.taxLines.map((l) => l.label)).toEqual(['CGST', 'SGST']);
    expect(same.taxLines[0].amount + same.taxLines[1].amount).toBe(
      same.taxAmount,
    );
    const other = invoiceTotals(11800, paidAt, s, {
      countryCode: 'IN',
      taxNumber: '07ZZZZZ9999Z1Z9',
    });
    expect(other.taxLines).toEqual([
      { label: 'IGST', ratePercent: 18, amount: 1800 },
    ]);
  });
});

describe('invoice numbers', () => {
  it('restart each tax year and fit 16 characters', () => {
    const march = new Date('2027-03-31T00:00:00Z');
    expect(invoiceSeries(seller(), march)).toBe('QM-2027');
    const india = seller({
      BILLING_SELLER_COUNTRY: 'IN',
      BILLING_INVOICE_PREFIX: 'ABCD',
    });
    expect(invoiceSeries(india, march)).toBe('ABCD-2026');
    expect(invoiceNumber('ABCD-2026', 7)).toBe('ABCD-2026-000007');
    expect(invoiceNumber('ABCD-2026', 7)).toHaveLength(16);
  });
});
