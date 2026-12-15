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
  const redis: any = {
    client: {
      get: jest.fn(async (k: string) =>
        k === 'otp:booking:t1:+27111' ? '123456' : null,
      ),
      del,
      incr: jest.fn().mockResolvedValue(1),
      expire: jest.fn(),
      publish: jest.fn().mockResolvedValue(1),
    },
  };
  const tx: any = {
    customer: {
      findFirst: jest.fn().mockResolvedValue({ id: 'c1', email: null }),
      update: jest.fn(),
    },
    visit: {
      create: jest.fn().mockResolvedValue({
        id: 'v1',
        tenantId: 't1',
        serviceId: 's1',
        currentState: 'WAITING',
        accompanyingGuests: 0,
      }),
    },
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
  return { svc, del };
}

const body = {
  customerName: 'A',
  phone: '+27111',
  otp: '123456',
  bookings: [{ serviceId: 's1' }],
};

describe('joinMultiple OTP consumption', () => {
  it('does not consume the OTP when the booking transaction fails', async () => {
    const { svc, del } = build(true);
    await expect(svc.joinMultiple(body)).rejects.toThrow('tx failed');
    expect(del).not.toHaveBeenCalled();
  });

  it('consumes the OTP after commit', async () => {
    const { svc, del } = build(false);
    await svc.joinMultiple(body);
    expect(del).toHaveBeenCalledTimes(1);
    expect(del.mock.calls[0]).toContain('otp:booking:t1:+27111');
  });
});
