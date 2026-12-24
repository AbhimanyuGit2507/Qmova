import { billOf, taxWithin } from '../visit-bill';

const service = {
  name: 'Major service',
  basePrice: 180000,
  priceCurrency: 'ZAR',
};
const paid = (amount: number, refundedAmount = 0) => ({
  status: 'SUCCEEDED',
  amount,
  refundedAmount,
});

describe('billOf', () => {
  it('charges per person and adds extras picked while booking', () => {
    const bill = billOf({
      service: { ...service, basePrice: 45000, asksPartySize: true },
      accompanyingGuests: 1,
      metadata: { menuTotal: 5000 },
    });
    expect(bill.total).toBe(95000);
    expect(bill.balanceDue).toBe(95000);
  });

  it('keeps parts added in the workshop when the service price is paid', () => {
    const bill = billOf({
      service,
      lineItems: [
        { name: 'Major service', qty: 1, unitPrice: 180000 },
        { name: 'Brake pads', qty: 2, unitPrice: 45000 },
      ],
      bookingPayments: [paid(180000)],
    });
    expect(bill.total).toBe(270000);
    expect(bill.balanceDue).toBe(90000);
  });

  it('adds tax on top only when prices are saved without it', () => {
    const tax = { country: 'ZA', defaultTaxRatePercent: 15 };
    expect(
      billOf({
        service,
        tenant: { taxConfig: { ...tax, taxInclusive: false } },
      }).total,
    ).toBe(207000);
    expect(
      billOf({ service, tenant: { taxConfig: { ...tax, taxInclusive: true } } })
        .total,
    ).toBe(180000);
  });

  it('holds the invoiced price when the service gets dearer later', () => {
    const bill = billOf({
      service: { ...service, basePrice: 200000 },
      visitInvoice: { total: 180000, lineItemsSnap: [] },
      bookingPayments: [paid(180000)],
    });
    expect(bill.balanceDue).toBe(0);
  });

  it('owes again what was refunded, and nothing when recorded as free', () => {
    expect(
      billOf({ service, bookingPayments: [paid(180000, 30000)] }).balanceDue,
    ).toBe(30000);
    expect(billOf({ service, bookingPayments: [paid(0)] }).balanceDue).toBe(0);
  });

  it('ignores an unfinished online attempt once the money is in', () => {
    const attempt = { status: 'PENDING', amount: 180000 };
    expect(
      billOf({ service, bookingPayments: [attempt, paid(180000)] }).balanceDue,
    ).toBe(0);
  });

  it('asks for a fee on a service without a price', () => {
    expect(
      billOf({
        service: { ...service, basePrice: 0 },
        bookingPayments: [{ status: 'PENDING_COUNTER', amount: 5000 }],
      }).balanceDue,
    ).toBe(5000);
  });
});

describe('tax inside money received', () => {
  const invoice = { subtotal: 100_00, totalTax: 15_00 };

  it('gives each part payment its own share', () => {
    expect(taxWithin(57_50, invoice, 15)).toBe(7_50);
    expect(taxWithin(57_50, invoice, 15) * 2).toBe(invoice.totalTax);
  });

  it('works from the rate when there is no invoice yet', () => {
    expect(taxWithin(115_00, null, 15)).toBe(15_00);
    expect(taxWithin(115_00, null, 0)).toBe(0);
  });
});
