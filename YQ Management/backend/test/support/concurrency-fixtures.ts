import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import type { PrismaService } from '../../src/prisma/prisma.service';

export type ConcurrencyFixture = {
  tenantId: string;
  locationId: string;
  apptServiceId: string;
  apptService2Id: string;
  slotIso: string;
  slotIso2: string;
  walkInQueueId: string;
  walkInServiceId: string;
  flowServiceId: string;
  flowQueueId: string;
  orderFlowServiceId: string;
  orderQueueId: string;
  ownerToken: string;
};

const ALL_DAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];

function slotAt(daysAhead: number, hourUtc: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  d.setUTCHours(hourUtc, 0, 0, 0);
  return d.toISOString();
}

export async function seedConcurrencyTenant(
  prisma: PrismaService,
  jwt: JwtService,
): Promise<ConcurrencyFixture> {
  const stamp = Date.now();
  const tenant = await prisma.tenant.create({
    data: {
      name: 'Concurrency Tenant',
      subdomain: `conc-${stamp}`,
      // Booking OTP off: the scenarios exercise capacity, not verification.
      selfServeOtpEnabled: false,
      customerExperience: { otp: { requiredOnBooking: false } } as any,
    },
  });
  const tenantId = tenant.id;

  const location = await prisma.location.create({
    data: {
      tenantId,
      name: 'Main',
      timezone: 'UTC',
      // Fifty people at once must fit at any hour of the day.
      smartRules: { stopWalkInsPastClosing: false },
      businessHours: Object.fromEntries(
        ALL_DAYS.map((d) => [d, { start: '00:00', end: '23:59' }]),
      ),
    },
  });

  const mkService = (name: string, extra: Record<string, unknown> = {}) =>
    prisma.service.create({
      data: {
        tenantId,
        locationId: location.id,
        name,
        expectedDuration: 30,
        concurrentSlots: 1,
        paymentMode: 'NONE',
        ...extra,
      },
    });
  const mkQueue = (name: string, serviceIds: string[]) =>
    prisma.queue.create({
      data: {
        tenantId,
        locationId: location.id,
        name,
        status: 'ACTIVE',
        tokenDisplayConfig: { prefix: name[0].toUpperCase() },
        services: { connect: serviceIds.map((id) => ({ id })) },
      },
    });

  const appt = await mkService('Appt', { allowAppointments: true });
  const appt2 = await mkService('Appt2', { allowAppointments: true });
  const walkIn = await mkService('Walk');
  const flowSvc = await mkService('Flow');
  const orderSvc = await mkService('OrderFlow');
  await mkQueue('Appt', [appt.id, appt2.id]);
  const walkQ = await mkQueue('Walk', [walkIn.id]);
  const flowQ = await mkQueue('Flow', [flowSvc.id]);
  const orderQ = await mkQueue('Order', [orderSvc.id]);

  const mkFlow = async (
    serviceId: string,
    steps: Array<{ name: string; type: 'SERVICE' | 'ORDER'; orderItems?: any }>,
  ) => {
    const flow = await prisma.serviceFlow.create({
      data: {
        tenantId,
        serviceId,
        name: 'flow',
        isActive: true,
        paymentTiming: 'NONE',
      },
    });
    for (const [i, s] of steps.entries()) {
      await prisma.flowStepTemplate.create({
        data: {
          flowId: flow.id,
          stepOrder: i + 1,
          name: s.name,
          type: s.type as any,
          trigger: s.type === 'ORDER' ? 'MANUAL_CUSTOMER' : 'MANUAL_STAFF',
          orderItems: s.orderItems,
        },
      });
    }
  };
  await mkFlow(flowSvc.id, [
    { name: 'One', type: 'SERVICE' },
    { name: 'Two', type: 'SERVICE' },
  ]);
  await mkFlow(orderSvc.id, [
    {
      name: 'Order',
      type: 'ORDER',
      orderItems: [{ id: 'tea', name: 'Tea', unitPrice: 100 }],
    },
    { name: 'Serve', type: 'SERVICE' },
  ]);

  const owner = await prisma.user.create({
    data: {
      email: `conc.owner.${stamp}@example.com`,
      password: 'x',
      tenantId,
      role: 'OWNER',
    },
  });
  const ownerToken = jwt.sign({
    sub: owner.id,
    email: owner.email,
    role: 'OWNER',
    tenantId,
  });

  return {
    tenantId,
    locationId: location.id,
    apptServiceId: appt.id,
    apptService2Id: appt2.id,
    slotIso: slotAt(2, 10),
    slotIso2: slotAt(2, 14),
    walkInQueueId: walkQ.id,
    walkInServiceId: walkIn.id,
    flowServiceId: flowSvc.id,
    flowQueueId: flowQ.id,
    orderFlowServiceId: orderSvc.id,
    orderQueueId: orderQ.id,
    ownerToken,
  };
}

export type Fired = { status: number; body: any; ms: number };

/** Fires n requests at once; each carries its own client IP so the throttler never interferes. */
export async function fireConcurrently(
  n: number,
  make: (i: number) => request.Test,
): Promise<Fired[]> {
  return Promise.all(
    Array.from({ length: n }, async (_, i) => {
      const t0 = Date.now();
      const res = await make(i).set(
        'X-Forwarded-For',
        `203.0.113.${(i % 250) + 1}`,
      );
      return { status: res.status, body: res.body, ms: Date.now() - t0 };
    }),
  );
}
