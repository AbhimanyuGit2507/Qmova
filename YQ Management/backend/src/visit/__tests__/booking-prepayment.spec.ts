import { VisitIntakeService } from '../visit-intake.service';

const PAYSTACK = {
  accountStatus: 'ENABLED',
  provider: 'paystack',
  paystackSubaccountCode: 'ACCT_1',
};
const everyDay = Object.fromEntries(
  ['mon', 'tues', 'wednes', 'thurs', 'fri', 'satur', 'sun'].map((d) => [
    `${d}day`,
    { start: '00:00', end: '23:59' },
  ]),
);

/** Books once and gives back the visit that was written. */
async function book(
  opts: {
    payMode?: string;
    gateway?: object | null;
    allowOfflinePayment?: boolean;
    blocked?: boolean;
  },
  body: object = {},
) {
  const service = {
    id: 's1',
    tenantId: 't1',
    locationId: 'l1',
    name: 'Cut',
    basePrice: 20000,
    priceCurrency: 'ZAR',
    allowOfflinePayment: opts.allowOfflinePayment ?? false,
    location: { timezone: 'UTC', businessHours: everyDay },
    queues: [{ id: 'q1', status: 'ACTIVE', locationId: 'l1' }],
  };
  const flow = {
    isActive: true,
    paymentTiming: 'BOOKING',
    checkinPayMode: opts.payMode ?? 'STRIPE_ONLY',
  };
  const create = jest.fn(({ data }) => Promise.resolve({ id: 'v1', ...data }));
  const tx = {
    customer: {
      findMany: () => Promise.resolve([{ id: 'c1', name: 'Neo' }]),
      update: () => Promise.resolve({ id: 'c1' }),
    },
    visit: { create, update: jest.fn(), findMany: () => Promise.resolve([]) },
    location: { findMany: () => Promise.resolve([]) },
    outboxEvent: { create: jest.fn() },
    $executeRaw: jest.fn(),
  };
  const queue = { id: 'q1', status: 'ACTIVE', locationId: 'l1', location: {} };
  const prisma = {
    service: { findUnique: () => Promise.resolve(service) },
    tenant: {
      findUnique: () =>
        Promise.resolve({
          paymentAccount: opts.gateway,
          customerExperience: { otp: { requiredOnBooking: false } },
        }),
    },
    serviceFlow: {
      findFirst: () => Promise.resolve(flow),
      findUnique: () => Promise.resolve(flow),
    },
    tenantPaymentAccount: { findUnique: () => Promise.resolve(opts.gateway) },
    serviceCatalogItem: {
      findMany: () =>
        Promise.resolve([
          { id: 'oil', name: 'Oil', unitPrice: 9000, maxQty: 5 },
        ]),
    },
    customer: {
      findFirst: () => Promise.resolve(opts.blocked ? { id: 'c1' } : null),
    },
    blockOff: { findMany: () => Promise.resolve([]) },
    queue: {
      findMany: () =>
        Promise.resolve([{ id: 'q1', tenantId: 't1', status: 'ACTIVE' }]),
      findUnique: () => Promise.resolve(queue),
    },
    visit: { findMany: () => Promise.resolve([]) },
    $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
  };
  const none = {} as never;
  const intake = new VisitIntakeService(
    prisma as never,
    {
      client: {
        get: () => Promise.resolve(null),
        incr: () => Promise.resolve(1),
        expire: () => Promise.resolve(1),
        publish: () => Promise.resolve(1),
      },
    } as never,
    { checkTickets: jest.fn() } as never,
    none,
    { isServiceOpen: () => Promise.resolve(true) } as never,
    { instantiateStepsForVisit: jest.fn() } as never,
    none,
  );
  await intake.joinMultiple({
    customerName: 'Neo',
    phone: '+27821234567',
    bookings: [{ serviceId: 's1', selectedItems: [{ id: 'oil', qty: 2 }] }],
    ...body,
  });
  return create.mock.calls[0][0].data as {
    currentState: string;
    metadata: { menuTotal: number };
  };
}

describe('a service that has to be paid when booking', () => {
  it('waits for the payment', async () => {
    const visit = await book({ gateway: PAYSTACK });
    expect(visit.currentState).toBe('PENDING_PAYMENT');
    expect(visit.metadata.menuTotal).toBe(18000);
  });

  it.each([
    ['asks for the counter', { payAtCounter: true }],
    ['names a payment of its own', { paymentId: 'made-up' }],
  ])('still waits when the caller %s', async (_, body) => {
    const visit = await book({ gateway: PAYSTACK }, body);
    expect(visit.currentState).toBe('PENDING_PAYMENT');
  });

  it('cannot be booked without a gateway, unless the owner allows it', async () => {
    await expect(book({ gateway: null })).rejects.toThrow(/unavailable/);
    await expect(
      book({ gateway: null }, { payAtCounter: true }),
    ).rejects.toThrow(/unavailable/);
    const visit = await book({ gateway: null, allowOfflinePayment: true });
    expect(visit.currentState).toBe('WAITING');
  });
});

describe('a service where the customer chooses how to pay', () => {
  it('goes by what they chose', async () => {
    const both = { payMode: 'BOTH', gateway: PAYSTACK };
    expect((await book(both)).currentState).toBe('PENDING_PAYMENT');
    expect((await book(both, { payAtCounter: true })).currentState).toBe(
      'WAITING',
    );
  });

  it('can still be booked while no gateway works', async () => {
    const visit = await book({ payMode: 'BOTH', gateway: null });
    expect(visit.currentState).toBe('WAITING');
  });
});

it('a blocked customer cannot book by themselves', async () => {
  await expect(
    book({ payMode: 'COUNTER_ONLY', gateway: null, blocked: true }),
  ).rejects.toThrow('Please contact the business');
});
