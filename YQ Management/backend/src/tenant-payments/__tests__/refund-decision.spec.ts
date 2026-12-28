import { EventEmitter2 } from '@nestjs/event-emitter';
import { BookingRefundService } from '../booking-refund.service';
import { TenantPaymentsService } from '../tenant-payments.service';

const none = {} as never;

function team({ refundedAmount = 0, open = true } = {}) {
  const dispatch = jest.fn().mockResolvedValue({ success: true });
  const visit = {
    id: 'v1',
    currentState: 'CANCELLED',
    metadata: { partySize: 2, cancellation: { refundRequested: open } } as any,
    accessToken: 'tok',
    customer: { name: 'Palesa', email: 'palesa@mail.test' },
    service: { name: 'Haircut' },
    tenant: { subdomain: 'zanele' },
  };
  const payment = {
    id: 'p1',
    status: 'SUCCEEDED',
    amount: 28000,
    refundedAmount,
    currency: 'ZAR',
    // Receipts are switched off here: an answer about money still goes out.
    tenant: { id: 't1', communicationConfig: { autoSendInvoice: false } },
    visit,
  };
  const prisma: any = {
    $transaction: (fn: any) => fn(prisma),
    bookingPayment: {
      updateMany: () => Promise.resolve({ count: refundedAmount ? 0 : 1 }),
      findFirst: () => Promise.resolve({ ...payment, visit: { ...visit } }),
      findUnique: () => Promise.resolve(payment),
    },
    visit: {
      updateMany: jest.fn(({ data }: any) => {
        const free = visit.metadata.cancellation.refundRequested;
        if (free) visit.metadata = data.metadata;
        return Promise.resolve({ count: free ? 1 : 0 });
      }),
    },
  };
  const service = new TenantPaymentsService(
    prisma as never,
    none,
    none,
    none,
    none,
    none,
    none,
    none,
    { dispatch } as never,
  );
  return { service, dispatch, visit };
}

describe('the team keeps the money of a cancelled visit', () => {
  it('tells the customer once, also when it is pressed twice at once', async () => {
    const { service, dispatch, visit } = team();
    await Promise.all([
      service.keepPayment('t1', 'p1', 'u1'),
      service.keepPayment('t1', 'p1', 'u1'),
    ]);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(dispatch.mock.calls[0][1]).toBe('PAYMENT_KEPT');
    expect(dispatch.mock.calls[0][2].amountPaid).toContain('280');
    expect(visit.metadata).toMatchObject({
      partySize: 2,
      cancellation: { refundRequested: false, paymentKept: { by: 'u1' } },
    });
  });

  it('says so when the money already went back', async () => {
    const { service, dispatch } = team({ refundedAmount: 28000 });
    await expect(service.keepPayment('t1', 'p1')).rejects.toThrow(
      'already refunded',
    );
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('stays quiet when there was nothing to decide', async () => {
    const { service, dispatch } = team({ open: false });
    await service.keepPayment('t1', 'p1');
    expect(dispatch).not.toHaveBeenCalled();
  });
});

describe('a refund', () => {
  it('is told to the customer with its own amount', async () => {
    const { service, dispatch } = team();
    await service.onRefunded({ paymentId: 'p1', amount: 5000 });
    expect(dispatch.mock.calls[0][1]).toBe('PAYMENT_REFUNDED');
    expect(dispatch.mock.calls[0][2].amountPaid).toContain('50');
  });

  function provider() {
    const row = {
      id: 'r1',
      bookingPaymentId: 'p1',
      amount: 5000,
      status: 'PENDING',
      providerRefundId: null as string | null,
    };
    const prisma = {
      bookingRefund: {
        updateMany: jest.fn(({ where, data }: any) => {
          const fits =
            row.status === 'PENDING' &&
            (where.providerRefundId === undefined ||
              row.providerRefundId === where.providerRefundId);
          if (fits) Object.assign(row, data);
          return Promise.resolve({ count: fits ? 1 : 0 });
        }),
        findUniqueOrThrow: () => Promise.resolve({ ...row }),
      },
    };
    const events = new EventEmitter2();
    const told = jest.fn();
    events.on('payment.refunded', told);
    const service = new BookingRefundService(prisma as never, none, events);
    const apply = (outcome: object) =>
      (service as any).apply({ ...row, providerRefundId: null }, outcome);
    return { apply, told };
  }

  it('is announced once, however often the provider reports it', async () => {
    const { apply, told } = provider();
    const pending = { state: 'pending', providerRefundId: '7' };
    await Promise.all([apply(pending), apply(pending)]);
    await apply(pending);
    expect(told).toHaveBeenCalledTimes(1);
    expect(told).toHaveBeenCalledWith({ paymentId: 'p1', amount: 5000 });
  });

  it('is not announced while nobody knows if it went through', async () => {
    const { apply, told } = provider();
    await apply({ state: 'unknown', message: 'timeout' });
    expect(told).not.toHaveBeenCalled();
  });
});
