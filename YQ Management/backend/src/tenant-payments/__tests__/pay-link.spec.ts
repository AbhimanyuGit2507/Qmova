import { payLink, REPLACED } from '../pay-link';
import { TenantPaymentsService } from '../tenant-payments.service';

const bill = {
  service: { name: 'Consultation', basePrice: 45000, priceCurrency: 'ZAR' },
  tenant: { taxConfig: null, subdomain: 'clinic' },
  bookingPayments: [] as object[],
  metadata: null,
};

describe('a link to pay', () => {
  const db = (visit: object, asked: object | null = null) => ({
    visit: { findFirst: () => Promise.resolve(visit) },
    paymentRequest: {
      findFirst: () => Promise.resolve(asked),
      create: jest.fn(() => Promise.resolve({ id: 'new', amount: 25000 })),
      update: jest.fn(),
    },
  });

  it('asks for what is still owed, on the portal of the business', async () => {
    const d = db({
      ...bill,
      displayId: 'Q1',
      bookingPayments: [{ status: 'SUCCEEDED', amount: 20000 }],
      visitSteps: [],
    });
    const link = await payLink(d as never, 't1', 'v1');
    expect(link.amount).toBe(25000);
    expect(link.url).toMatch(/^https:\/\/clinic\..*\/pay\/new$/);
    expect(d.paymentRequest.create.mock.calls[0]).toEqual([
      expect.objectContaining({
        data: expect.objectContaining({ description: 'Consultation, Q1' }),
      }),
    ]);
  });

  it('gives the same link again, for what is owed by then', async () => {
    const d = db({ ...bill, visitSteps: [] }, { id: 'open', amount: 10000 });
    expect((await payLink(d as never, 't1', 'v1')).url).toMatch(/\/pay\/open$/);
    expect(d.paymentRequest.create).not.toHaveBeenCalled();
    expect(d.paymentRequest.update).toHaveBeenCalledWith({
      where: { id: 'open' },
      data: { amount: 45000 },
    });
  });

  it('is refused when nothing is owed', async () => {
    const paid = {
      ...bill,
      bookingPayments: [{ status: 'SUCCEEDED', amount: 45000 }],
      visitSteps: [],
    };
    await expect(payLink(db(paid) as never, 't1', 'v1')).rejects.toThrow(
      'nothing left to pay',
    );
  });
});

describe('opening a pay link', () => {
  const open = async (payment: object, visit: object = {}) => {
    const row = {
      id: 'p1',
      tenantId: 't1',
      amount: 45000,
      currency: 'ZAR',
      status: 'PENDING',
      visit: { currentState: 'IN_SERVICE', ...bill, ...visit },
      ...payment,
    };
    const prisma = {
      // A link from before requests had a record of their own.
      paymentRequest: { findUnique: () => Promise.resolve(null) },
      bookingPayment: { findUnique: () => Promise.resolve(row) },
    };
    const service = Object.create(
      TenantPaymentsService.prototype,
    ) as TenantPaymentsService;
    Object.defineProperty(service, 'prisma', { value: prisma });
    return service.getPublicPayment('p1');
  };
  const replaced = { status: 'CANCELLED', refundReason: REPLACED };

  it('still works after an earlier try made a newer payment', async () => {
    expect(await open(replaced)).toMatchObject({
      isPayable: true,
      isSettled: false,
    });
  });

  it('shows what is owed now, not what was owed then', async () => {
    const seen = await open(
      {},
      { bookingPayments: [{ status: 'SUCCEEDED', amount: 20000 }] },
    );
    expect(seen.amount).toBe(25000);
  });

  it('says paid once the visit is paid another way', async () => {
    const seen = await open(replaced, {
      bookingPayments: [{ status: 'SUCCEEDED', amount: 45000 }],
    });
    expect(seen).toMatchObject({ isPayable: false, isSettled: true });
  });

  it('cannot be paid once the booking ran out', async () => {
    const seen = await open(
      { status: 'CANCELLED', refundReason: 'Checkout abandoned by customer' },
      {
        currentState: 'CANCELLED',
        cancelReason: 'Payment abandoned by customer',
      },
    );
    expect(seen).toMatchObject({ isPayable: false, ranOut: true });
  });
});
