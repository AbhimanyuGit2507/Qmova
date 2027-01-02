import { EventEmitter2 } from '@nestjs/event-emitter';
import { mayWaivePayment } from '../payment-gate';
import { VisitLifecycleService } from '../visit-lifecycle.service';

/** Visits rarely carry flowId: the gate must read the flow of the service. */
function build(paymentTiming: string, balanceDue = 500) {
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
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: jest
        .fn()
        .mockResolvedValue({ ...row, completedAt: new Date() }),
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
    $executeRaw: jest.fn().mockResolvedValue(1),
    outboxEvent: tx.outboxEvent,
  };
  const query: any = {
    getVisitBill: jest.fn().mockResolvedValue({ balanceDue, currency: 'ZAR' }),
  };
  const service = new VisitLifecycleService(
    prisma,
    {} as any,
    query,
    new EventEmitter2(),
  );
  return Object.assign(service, { tx, db: prisma, row });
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

  it('sends the customer to the desk to pay instead of blocking the nurse', async () => {
    const service = build('CHECKOUT');
    await expect(
      service.completeService('v1', 't1', 'nurse', { sendToPay: true }),
    ).resolves.toMatchObject({
      awaitingPayment: { amount: 500, currency: 'ZAR' },
    });
    expect(service.db.$executeRaw).toHaveBeenCalled();
    expect(service.tx.visit.updateMany).not.toHaveBeenCalled();
    expect(service.tx.outboxEvent.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: 'VISIT_UPDATED' }),
    });
  });

  it('just completes when there is nothing left to pay', async () => {
    const service = build('CHECKOUT', 0);
    const done = await service.completeService('v1', 't1', 'nurse', {
      sendToPay: true,
    });
    expect(done).not.toHaveProperty('awaitingPayment');
    expect(service.tx.visit.updateMany).toHaveBeenCalled();
  });

  it('closes the visit by itself once the desk has the money', async () => {
    const service = build('CHECKOUT', 0);
    const at = '2026-01-05T09:00:00.000Z';
    const paying = {
      ...service.row,
      serviceStart: new Date('2026-01-05T08:30:00.000Z'),
      metadata: { awaitingPayment: { at, amount: 500, currency: 'ZAR' } },
      operatorId: 'nurse',
    };
    service.tx.visit.findUnique.mockResolvedValue(paying);
    service.db.visit.findUnique.mockResolvedValue({
      ...paying,
      service: {
        requiresPayment: true,
        serviceFlow: { paymentTiming: 'CHECKOUT' },
      },
    });
    await service.onVisitPaid({
      visitId: 'v1',
      tenantId: 't1',
      staffId: 'reception',
    });
    // Queueing at the till is not service time, and the nurse gave the service.
    expect(service.tx.visit.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          currentState: 'COMPLETED',
          serviceEnd: new Date(at),
          operatorId: 'nurse',
        }),
      }),
    );
  });

  it('leaves an ordinary visit alone when a deposit is paid', async () => {
    const service = build('CHECKOUT', 0);
    await service.onVisitPaid({ visitId: 'v1', tenantId: 't1' });
    expect(service.tx.visit.updateMany).not.toHaveBeenCalled();
  });
});

describe('mayWaivePayment', () => {
  it('needs "Take payments" for staff', () => {
    expect(mayWaivePayment({ role: 'STAFF', allowedPages: ['my-desk'] })).toBe(
      false,
    );
    expect(
      mayWaivePayment({ role: 'STAFF', allowedPages: ['payments:record'] }),
    ).toBe(true);
    expect(mayWaivePayment({ role: 'MANAGER' })).toBe(true);
  });
});
