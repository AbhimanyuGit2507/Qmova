import { EventEmitter2 } from '@nestjs/event-emitter';
import { VisitLifecycleService } from '../visit-lifecycle.service';

/** Visits rarely carry flowId: the gate must read the flow of the service. */
function build(paymentTiming: string) {
  const row = {
    id: 'v1',
    tenantId: 't1',
    queueId: 'q1',
    serviceId: 's1',
    currentState: 'IN_SERVICE',
    itinerary: null,
    serviceStart: new Date(),
    visitSteps: [],
    operatorId: null,
    completedAt: null,
    currentStepId: null,
  };
  const tx: any = {
    visitStep: { updateMany: jest.fn() },
    visit: {
      findUnique: jest.fn().mockResolvedValue(row),
      update: jest.fn().mockResolvedValue({ ...row, completedAt: new Date() }),
    },
    service: {
      findUnique: jest.fn().mockResolvedValue(null),
      update: jest.fn(),
    },
    outboxEvent: { create: jest.fn() },
  };
  const prisma: any = {
    visit: {
      findUnique: jest.fn().mockResolvedValue({
        ...row,
        customer: { name: 'Ann' },
        service: {
          requiresPayment: true,
          serviceFlow: { paymentTiming, allowUnpaidCheckout: false },
        },
        flow: null,
      }),
      update: jest.fn(),
    },
    bookingPayment: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: (fn: any) => fn(tx),
  };
  const query: any = {
    getVisitBill: jest.fn().mockResolvedValue({ balanceDue: 500 }),
  };
  return new VisitLifecycleService(
    prisma,
    {} as any,
    query,
    new EventEmitter2(),
  );
}

describe('completeService payment gate without flowId', () => {
  it('completes an unpaid visit when the service flow takes no payment', async () => {
    await expect(
      build('NONE').completeService('v1', 't1'),
    ).resolves.toBeDefined();
  });

  it('asks for payment when the service flow collects at checkout', async () => {
    await expect(
      build('CHECKOUT').completeService('v1', 't1'),
    ).rejects.toMatchObject({ status: 402 });
  });
});
