import { Prisma } from '@prisma/client';

type Db = Pick<Prisma.TransactionClient, 'bookingPayment'>;

/**
 * Whether the business still holds money for this visit. The customer may
 * cancel either way: what happens to the money is for the team to decide.
 */
export async function holdsMoneyFor(db: Db, visitId: string): Promise<boolean> {
  const payments = await db.bookingPayment.findMany({
    where: { visitId, status: { in: ['SUCCEEDED', 'PARTIALLY_REFUNDED'] } },
    select: { amount: true, refundedAmount: true },
  });
  return payments.some((p) => p.amount > (p.refundedAmount ?? 0));
}

/** Payments of cancelled visits where the team still has to say what happens. */
export const REFUND_TO_DECIDE = {
  status: 'SUCCEEDED',
  amount: { gt: 0 },
  refundedAmount: 0,
  visit: {
    currentState: 'CANCELLED',
    OR: [
      {
        metadata: { path: ['cancellation', 'refundRequested'], equals: true },
      },
      {
        metadata: { path: ['cancellation', 'refundApplicable'], equals: true },
      },
    ],
  },
} satisfies Prisma.BookingPaymentWhereInput;

/** The same rule for a payment that was already read. */
export function isToDecide(payment: {
  status: string;
  amount: number;
  refundedAmount: number;
  visit?: { currentState: string; metadata: Prisma.JsonValue } | null;
}): boolean {
  const { visit } = payment;
  const cancellation = (
    visit?.metadata as {
      cancellation?: { refundRequested?: boolean; refundApplicable?: boolean };
    } | null
  )?.cancellation;
  return (
    payment.status === 'SUCCEEDED' &&
    payment.amount > 0 &&
    payment.refundedAmount === 0 &&
    visit?.currentState === 'CANCELLED' &&
    Boolean(cancellation?.refundRequested || cancellation?.refundApplicable)
  );
}

/** Whether a customer who looks at the visit is still waiting for an answer. */
export const refundIsOpen = (visit: {
  currentState: string;
  metadata: Prisma.JsonValue;
  bookingPayments: {
    status: string;
    amount: number;
    refundedAmount: number;
  }[];
}): boolean => visit.bookingPayments.some((p) => isToDecide({ ...p, visit }));

export function refundRequestAlertBody(input: {
  customerName?: string | null;
  displayId?: string | null;
}): string {
  const who = input.customerName || 'A customer';
  const ticket = input.displayId ? ` (ticket ${input.displayId})` : '';
  return `${who}${ticket} cancelled a visit that was already paid for. Open Payments to refund them or keep the money.`;
}
