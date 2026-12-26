import { VisitIntakeService } from '../visit-intake.service';

const service = {
  id: 's1',
  tenantId: 't1',
  locationId: 'l1',
  name: 'Cut',
  basePrice: 0,
  priceCurrency: 'zar',
  allowAppointments: false,
  paymentMode: 'FREE',
  expectedDuration: 15,
  concurrentSlots: 1,
  communicationConfig: {},
  useLocationHours: true,
  location: {
    timezone: 'UTC',
    businessHours: {
      monday: { start: '00:00', end: '23:59' },
      tuesday: { start: '00:00', end: '23:59' },
      wednesday: { start: '00:00', end: '23:59' },
      thursday: { start: '00:00', end: '23:59' },
      friday: { start: '00:00', end: '23:59' },
      saturday: { start: '00:00', end: '23:59' },
      sunday: { start: '00:00', end: '23:59' },
    },
  },
  queues: [{ id: 'q1', status: 'ACTIVE', locationId: 'l1' }],
};

function build(txFails: boolean) {
  const del = jest.fn().mockResolvedValue(1);
  const set = jest.fn().mockResolvedValue('OK');
  const redis: any = {
    client: {
      get: jest.fn(async (k: string) =>
        k === 'otp:booking:t1:+27111' ? '123456' : null,
      ),
      del,
      getdel: jest.fn(async (k: string) =>
        k === 'otp:booking:t1:+27111' ? '123456' : null,
      ),
      set,
      incr: jest.fn().mockResolvedValue(1),
      expire: jest.fn(),
      publish: jest.fn().mockResolvedValue(1),
    },
  };
  const tx: any = {
    customer: {
      findMany: jest
        .fn()
        .mockResolvedValue([{ id: 'c1', name: 'A', email: null }]),
      update: jest.fn(({ where }) => Promise.resolve(where)),
    },
    visit: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({
        id: 'v1',
        tenantId: 't1',
        serviceId: 's1',
        currentState: 'WAITING',
        accompanyingGuests: 0,
      }),
      update: jest.fn(),
    },
    location: { findMany: jest.fn().mockResolvedValue([]) },
    outboxEvent: { create: jest.fn() },
    $executeRaw: jest.fn(),
  };
  const prisma: any = {
    service: { findUnique: jest.fn().mockResolvedValue(service) },
    tenant: {
      findUnique: jest.fn().mockResolvedValue({
        paymentAccount: null,
        customerExperience: {
          otp: { requiredOnBooking: true, channels: ['whatsapp'] },
        },
      }),
    },
    serviceFlow: {
      findFirst: jest.fn().mockResolvedValue(null),
      findUnique: jest.fn().mockResolvedValue(null),
    },
    tenantPaymentAccount: { findUnique: jest.fn().mockResolvedValue(null) },
    queue: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'q1',
        status: 'ACTIVE',
        locationId: 'l1',
        location: { timezone: 'UTC' },
        tokenDisplayConfig: {},
      }),
      findMany: jest
        .fn()
        .mockResolvedValue([{ id: 'q1', tenantId: 't1', status: 'ACTIVE' }]),
    },
    blockOff: { findMany: jest.fn().mockResolvedValue([]) },
    visit: { findMany: jest.fn().mockResolvedValue([]) },
    customer: { findFirst: jest.fn().mockResolvedValue(null) },
    $transaction: jest.fn(async (fn: any) => {
      if (txFails) throw new Error('tx failed');
      return fn(tx);
    }),
  };
  const svc = new VisitIntakeService(
    prisma,
    redis,
    { checkTickets: jest.fn() } as any,
    {} as any,
    {
      isServiceOpen: jest.fn().mockResolvedValue(true),
      getAvailableSlots: jest.fn(),
    } as any,
    { instantiateStepsForVisit: jest.fn() } as any,
    {} as any,
  );
  return { svc, del, set, prisma, tx };
}

const body = {
  customerName: 'A',
  phone: '+27111',
  otp: '123456',
  bookings: [{ serviceId: 's1' }],
};

describe('joinMultiple OTP consumption', () => {
  it('puts the OTP back when the booking transaction fails', async () => {
    const { svc, set } = build(true);
    await expect(svc.joinMultiple(body)).rejects.toThrow('tx failed');
    expect(set).toHaveBeenCalledWith(
      'otp:booking:t1:+27111',
      '123456',
      'EX',
      300,
      'NX',
    );
  });

  it('keeps the OTP consumed after a successful booking', async () => {
    const { svc, set } = build(false);
    await svc.joinMultiple(body);
    expect(set).not.toHaveBeenCalled();
  });

  it('rejects a replayed OTP that another request already claimed', async () => {
    const { svc } = build(false);
    await svc.joinMultiple(body);
    // second request: the code is gone
    const second = build(false);
    (second.svc as any).redisService.client.getdel = jest
      .fn()
      .mockResolvedValue(null);
    await expect(second.svc.joinMultiple(body)).rejects.toThrow(
      'That code is wrong or too old. Please ask for a new one.',
    );
  });
});

describe('joinMultiple and a line that is not open', () => {
  const paused = [{ id: 'q1', tenantId: 't1', status: 'PAUSED' }];
  const soon = new Date(Date.now() + 5 * 86_400_000).toISOString();

  it('gives no ticket while the line is paused', async () => {
    const { svc, tx, prisma } = build(false);
    prisma.queue.findMany.mockResolvedValue(paused);
    await expect(svc.joinMultiple(body)).rejects.toThrow('paused right now');
    expect(tx.visit.create).not.toHaveBeenCalled();
  });

  it('uses the next line of the service that is open', async () => {
    const { svc, prisma } = build(false);
    prisma.service.findUnique.mockResolvedValue({
      ...service,
      queues: [
        { id: 'q1', status: 'PAUSED' },
        { id: 'q2', status: 'ACTIVE' },
      ],
    });
    prisma.queue.findMany.mockResolvedValue([
      ...paused,
      { id: 'q2', tenantId: 't1', status: 'ACTIVE' },
    ]);
    await svc.joinMultiple(body);
    expect(prisma.queue.findUnique.mock.calls[0][0].where).toEqual({
      id: 'q2',
    });
  });

  it('still books a time for later', async () => {
    const { svc, prisma, tx } = build(false);
    prisma.service.findUnique.mockResolvedValue({
      ...service,
      allowAppointments: true,
      queues: [{ id: 'q1', status: 'PAUSED' }],
    });
    prisma.queue.findMany.mockResolvedValue(paused);
    (svc as any).serviceService.getAvailableSlots.mockResolvedValue([
      { time: soon, available: true },
    ]);
    const none = jest.fn().mockResolvedValue(0);
    Object.assign(tx, {
      blockOff: { count: none },
      appointment: {
        count: none,
        findMany: jest.fn().mockResolvedValue([]),
        create: jest.fn().mockResolvedValue({ id: 'a1' }),
      },
    });
    tx.visit.count = none;
    await svc.joinMultiple({
      ...body,
      bookings: [{ serviceId: 's1', scheduledFor: soon }],
    });
    expect(tx.visit.create.mock.calls[0][0].data.queueId).toBe('q1');
  });
});
