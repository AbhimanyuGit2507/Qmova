import { test, expect } from '@playwright/test';
import { DEFAULT_PLAN_CATALOG } from '@yq/shared';
import {
  formatMinor,
  planAmount,
  planLines,
  plansWithFeature,
  yearlySaving,
  type BillingPlan,
} from '../../src/components/billing/plan-display';
import { invoiceHtml, type InvoiceDocument } from '../../src/components/billing/invoice';
import { paymentReturnState } from '../../src/components/billing/payment-return';
import { parseRefundAmount, refundableOf } from '../../src/components/billing/refund-amount';

const basic = {
  ...DEFAULT_PLAN_CATALOG.find((p) => p.type === 'BASIC')!,
  id: 'basic',
  prices: [{ currency: 'USD', monthlyPrice: 5500, annualPrice: 55000 }],
} as BillingPlan;

test.describe('plan prices shown', () => {
  test('come from the price book, then the plan itself, never a built-in table', () => {
    expect(planAmount(basic, 'monthly', 'USD')).toBe(5500);
    expect(planAmount(basic, 'yearly', 'USD')).toBe(55000);
    expect(planAmount(basic, 'monthly', 'ZAR')).toBe(69900);
    expect(planAmount(basic, 'monthly', 'EUR')).toBeNull();
  });

  test('yearly without its own price is twelve months, with no made-up discount', () => {
    const plan = { ...basic, annualPrice: 0 };
    expect(planAmount(plan, 'yearly', 'ZAR')).toBe(69900 * 12);
    expect(yearlySaving(plan, 'ZAR')).toBe(0);
    expect(yearlySaving(basic, 'ZAR')).toBe(16);
  });

  test('small amounts are cents too', () => {
    expect(formatMinor(4900, 'USD')).toBe('$49');
    expect(formatMinor(9950, 'USD')).toBe('$99.50');
    expect(formatMinor(9900, 'USD', true)).toBe('$99.00');
  });

  test("cards list the plan's real limits", () => {
    expect(planLines(basic)).toEqual(
      expect.arrayContaining(['3 services', '3 staff members', '1,000 tickets a day']),
    );
  });
});

test.describe('invoice print page', () => {
  const doc: InvoiceDocument = {
    documentType: 'Tax Invoice',
    number: 'INV-000001',
    issuedAt: '2026-12-01T10:00:00Z',
    paidAt: '2026-11-28T10:00:00Z',
    currency: 'USD',
    subtotal: 10000,
    taxAmount: 1500,
    total: 11500,
    taxLines: [{ label: 'VAT', ratePercent: 15, amount: 1500 }],
    lines: [{ description: 'Growth <script>x</script>', amount: 10000 }],
    seller: { name: 'Seller & Co' },
    buyer: { name: '"><img src=x onerror=alert(1)>' },
    paymentRef: 'TXN-1',
  };

  test('escapes everything people typed', () => {
    const html = invoiceHtml(doc);
    expect(html).not.toMatch(/<script|<img/);
    expect(html).toContain('Seller &amp; Co');
  });

  test('shows the tax the server worked out and invents none', () => {
    expect(invoiceHtml(doc)).toContain('VAT 15%');
    const receipt = invoiceHtml({
      ...doc,
      documentType: 'Payment receipt',
      number: null,
      seller: null,
      taxLines: [],
      taxAmount: 0,
      total: 10000,
      subtotal: 10000,
    });
    expect(receipt).not.toMatch(/VAT|Subtotal|From|Number:/);
  });
});

test.describe('coming back from checkout', () => {
  test('is paid only when the server says so', () => {
    const tx = (status: string) => [{ id: '1', transactionRef: 'T1', status }];
    expect(paymentReturnState(tx('COMPLETE'), 'T1')).toBe('paid');
    expect(paymentReturnState(tx('PENDING'), 'T1')).toBe('checking');
    expect(paymentReturnState(tx('FAILED'), 'T1')).toBe('failed');
    expect(paymentReturnState(tx('COMPLETE'), 'other')).toBe('checking');
    expect(paymentReturnState(tx('COMPLETE'))).toBe('checking');
  });
});

test.describe('refund amount', () => {
  test('never goes over what is left', () => {
    expect(refundableOf({ amount: 10000, refundedAmount: 2500 })).toBe(7500);
    expect(parseRefundAmount('75', 7500)).toBe(7500);
    expect(parseRefundAmount('75.01', 7500)).toBeNull();
  });

  test('reads cents exactly and refuses anything unclear', () => {
    expect(parseRefundAmount('19,99', 7500)).toBe(1999);
    expect(parseRefundAmount('0.5', 7500)).toBe(50);
    for (const bad of ['', '0', '-5', '1.234', '1 000', 'abc', '1e3']) {
      expect(parseRefundAmount(bad, 7500)).toBeNull();
    }
  });
});

test('a locked feature names the plans that have it, straight from the plan list', () => {
  expect(plansWithFeature('apiAccess')).toBe('It is part of the Enterprise plan.');
  expect(plansWithFeature('crmWebhooks')).toBe('It is part of the Plus and Enterprise plans.');
  expect(plansWithFeature('whatsappChat')).toBe('It is part of the Growth, Plus and Enterprise plans.');
  expect(plansWithFeature('nothing')).toBe('');
});
