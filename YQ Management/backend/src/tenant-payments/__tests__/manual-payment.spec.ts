import 'reflect-metadata';
import { TenantPaymentsService } from '../tenant-payments.service';

const bill = (paid: number) => ({
  service: { name: 'Haircut', basePrice: 10000, priceCurrency: 'ZAR' },
  tenant: { taxConfig: { taxInclusive: true } },
  bookingPayments: paid
    ? [{ status: 'SUCCEEDED', amount: paid, refundedAmount: 0, method: 'CASH' }]
    : [],
});

function record(paid: number, justNow = false) {
  const create = jest.fn().mockResolvedValue({ id: 'p1' });
  const tx = {
    $queryRaw: jest.fn(),
    bookingPayment: {
      findFirst: () => Promise.resolve(justNow ? { id: 'p0' } : null),
      create,
    },
    visit: { findUniqueOrThrow: () => Promise.resolve(bill(paid)) },
  };
  const service = Object.create(TenantPaymentsService.prototype);
  Object.assign(service, {
    prisma: {
      visit: {
        findUnique: () =>
          Promise.resolve({ id: 'v1', tenantId: 't1', visitSteps: [] }),
      },
      paymentRequest: { findMany: () => Promise.resolve([]) },
      $transaction: (work: (db: unknown) => unknown) => work(tx),
    },
    realtime: { visitPaid: jest.fn(), broadcastTenantUpdate: jest.fn() },
    refreshBill: jest.fn(),
    sendReceipt: jest.fn(),
  });
  return {
    create,
    pay: (amount: number) =>
      service.recordManualPayment('t1', 'v1', amount, 'CASH'),
  };
}

describe('a payment taken at the desk', () => {
  it('is recorded while there is something to pay', async () => {
    const { pay, create } = record(4000);
    await pay(6000);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it('is refused when the visit is already paid', async () => {
    const { pay, create } = record(10000);
    await expect(pay(10000)).rejects.toThrow('already paid in full');
    expect(create).not.toHaveBeenCalled();
  });

  it('counts once when two people press at the same moment', async () => {
    const { pay, create } = record(4000, true);
    await expect(pay(4000)).rejects.toThrow('already recorded');
    expect(create).not.toHaveBeenCalled();
  });
});
