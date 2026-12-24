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
        selfServeOtpEnabled: true,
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
    },
    visit: { count: jest.fn().mockResolvedValue(0) },
    customer: { findFirst: jest.fn().mockResolvedValue(null) },
    $transaction: jest.fn(async (fn: any) => {
      if (txFails) throw new Error('tx failed');
      return fn(tx);
    }),
  };
  const svc = new VisitIntakeService(
    prisma,
    redis,
    { checkLimit: jest.fn() } as any,
    {} as any,
    {
      isServiceOpen: jest.fn().mockResolvedValue(true),
      getAvailableSlots: jest.fn(),
    } as any,
    {} as any,
    { instantiateStepsForVisit: jest.fn() } as any,
    {} as any,
  );
  return { svc, del, set };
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
      'Invalid or expired OTP',
    );
  });
});
