import { pricedPeople } from '../visit/party';
import { computeTax, defaultTaxConfigForCurrency } from './tax-engine';

/**
 * What a customer owes for a visit. The desk, the invoice, the online checkout
 * and the end of a journey all read it from here, so they cannot disagree.
 */
export interface BillItem {
  name: string;
  quantity: number;
  unitPrice: number;
}

export interface VisitBill {
  currency: string;
  items: BillItem[];
  /** With tax added on top, when the business prices without tax. */
  total: number;
  /** The tax inside `total`. */
  tax: number;
  paid: number;
  /** What went back to the customer, all of it or a part. */
  refunded: number;
  balanceDue: number;
  /** "Cash", or "Cash, Card" when it was paid in parts. */
  paidWith: string;
}

export interface TaxSettings {
  country?: string;
  defaultTaxRatePercent?: number;
  taxInclusive?: boolean;
}

export interface BillableVisit {
  accompanyingGuests?: number | null;
  metadata?: unknown;
  lineItems?: unknown;
  service?: {
    name: string;
    basePrice?: number | null;
    priceCurrency?: string | null;
    asksPartySize?: boolean | null;
  } | null;
  tenant?: { taxConfig?: unknown } | null;
  /** Once an invoice exists its prices stand, whatever the service costs now. */
  visitInvoice?: {
    total: number;
    totalTax?: number;
    lineItemsSnap?: unknown;
  } | null;
  bookingPayments?: {
    status: string;
    amount: number;
    refundedAmount?: number | null;
    method?: string | null;
  }[];
}

/** Load this with the visit before calling `billOf`. */
export const BILL_INCLUDE = {
  service: true,
  tenant: { select: { taxConfig: true } },
  visitInvoice: {
    select: { total: true, totalTax: true, lineItemsSnap: true },
  },
  bookingPayments: {
    select: { status: true, amount: true, refundedAmount: true, method: true },
  },
} as const;

const fromSnapshot = (raw: unknown): BillItem[] =>
  Array.isArray(raw)
    ? raw.map((i: any) => ({
        name: String(i.name ?? 'Item'),
        quantity: Number(i.quantity ?? i.qty ?? 1),
        unitPrice: Number(i.unitPrice ?? 0),
      }))
    : [];

export function billItems(visit: BillableVisit): BillItem[] {
  const edited = fromSnapshot(visit.lineItems);
  if (edited.length) return edited;
  const invoiced = fromSnapshot(visit.visitInvoice?.lineItemsSnap);
  if (invoiced.length) return invoiced;

  const items: BillItem[] = [];
  const price = visit.service?.basePrice ?? 0;
  if (visit.service && price > 0) {
    items.push({
      name: visit.service.name,
      quantity: pricedPeople(visit.service, visit.accompanyingGuests),
      unitPrice: price,
    });
  }
  // Extras picked while booking (a menu, add-ons).
  const meta = visit.metadata as {
    menuTotal?: number;
    selectedItems?: unknown;
  } | null;
  const extras = Math.round(Number(meta?.menuTotal ?? 0));
  const picked = fromSnapshot(meta?.selectedItems);
  if (
    extras > 0 &&
    picked.reduce((s, i) => s + i.quantity * i.unitPrice, 0) === extras
  ) {
    items.push(...picked);
  } else if (extras > 0) {
    items.push({ name: 'Extras', quantity: 1, unitPrice: extras });
  }
  return items;
}

export function taxSettings(visit: BillableVisit): Required<TaxSettings> {
  const saved = (visit.tenant?.taxConfig ??
    defaultTaxConfigForCurrency(visit.service?.priceCurrency)) as TaxSettings;
  return {
    country: saved.country ?? 'ZA',
    defaultTaxRatePercent: Number(saved.defaultTaxRatePercent) || 0,
    taxInclusive: Boolean(saved.taxInclusive),
  };
}

export function taxFor(items: BillItem[], tax: Required<TaxSettings>) {
  const sum = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
  return computeTax(
    sum,
    tax.country,
    tax.defaultTaxRatePercent,
    tax.taxInclusive,
  );
}

function withTax(items: BillItem[], settings: Required<TaxSettings>) {
  const taxed = taxFor(items, settings);
  return {
    total: Math.round(taxed.total),
    tax: Math.round(taxed.totalTax),
  };
}

/**
 * The tax inside money that was received. A part payment carries its own share
 * of the invoice's tax, not all of it.
 */
export function taxWithin(
  received: number,
  invoice: { subtotal: number; totalTax: number } | null | undefined,
  ratePercent: number,
): number {
  if (invoice) {
    const total = invoice.subtotal + invoice.totalTax;
    return total > 0 ? Math.round((received * invoice.totalTax) / total) : 0;
  }
  return Math.round(received - received / (1 + ratePercent / 100));
}

const METHOD_NAMES: Record<string, string> = {
  CASH: 'Cash',
  CARD_TERMINAL: 'Card',
  EFT: 'EFT',
  OTHER: 'Other',
};

export function paidWith(
  received: { amount: number; method?: string | null }[],
): string {
  const names = received
    .filter((p) => p.amount > 0)
    .map((p) => METHOD_NAMES[p.method ?? ''] ?? 'Online');
  return [...new Set(names)].join(', ');
}

export function billOf(visit: BillableVisit): VisitBill {
  const items = billItems(visit);
  const { total, tax } = visit.visitInvoice
    ? { total: visit.visitInvoice.total, tax: visit.visitInvoice.totalTax ?? 0 }
    : withTax(items, taxSettings(visit));
  const payments = visit.bookingPayments ?? [];
  const received = payments.filter((p) => p.status === 'SUCCEEDED');
  const paid = received.reduce(
    (s, p) => s + p.amount - (p.refundedAmount ?? 0),
    0,
  );
  // "Record as free": staff let this customer off.
  const free = received.some((p) => p.amount === 0);
  let balanceDue = free ? 0 : Math.max(0, total - paid);
  if (total === 0 && received.length === 0) {
    // No price on the service, but an amount was asked for (a deposit, a fee).
    balanceDue =
      payments.find((p) => ['PENDING', 'PENDING_COUNTER'].includes(p.status))
        ?.amount ?? 0;
  }
  return {
    currency: visit.service?.priceCurrency || 'ZAR',
    items,
    total,
    tax,
    paid,
    refunded: payments.reduce((s, p) => s + (p.refundedAmount ?? 0), 0),
    balanceDue,
    paidWith: paidWith(received),
  };
}
