import { EventEmitter2 } from '@nestjs/event-emitter';
import { VisitLifecycleService } from '../visit-lifecycle.service';
import { VisitPublicService } from '../visit-public.service';
import { DomainEvents } from '../../events/domain-events';

/** Producer side of the visit domain events. */
describe('visit lifecycle domain events', () => {
  function makeEvents() {
    const events = new EventEmitter2();
    const seen: Record<string, any[]> = {};
    for (const name of [DomainEvents.VisitCompleted]) {
      seen[name] = [];
      events.on(name, (e) => seen[name].push(e));
    }
    return { events, seen };
  }

  it('checkIn says who did it, so a chat is not answered twice', async () => {
    const { events } = makeEvents();
    const tx: any = {
      visit: {
        update: jest.fn().mockResolvedValue({
          id: 'v1',
          tenantId: 't1',
          queueId: 'q1',
          serviceId: null,
        }),
      },
      outboxEvent: { create: jest.fn() },
    };
    const prisma: any = { $transaction: (fn: any) => fn(tx) };
    const query: any = {
      findOne: jest.fn().mockResolvedValue({
        id: 'v1',
        tenantId: 't1',
        currentState: 'WAITING',
      }),
    };
    const svc = new VisitLifecycleService(prisma, {} as any, query, events);

    const result = await svc.checkIn('v1', 't1', 'CHAT');

    expect(result.id).toBe('v1');
    expect(tx.outboxEvent.create).toHaveBeenCalledWith({
      data: {
        type: 'VISIT_CHECKED_IN',
        payload: expect.objectContaining({ visitId: 'v1', source: 'CHAT' }),
      },
    });
  });

  it('cancelling yourself tells the customer, and says who did it', async () => {
    const { events } = makeEvents();
    const outbox = jest.fn();
    const prisma: any = {
      visit: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'v1',
          tenantId: 't1',
          currentState: 'WAITING',
          metadata: null,
          appointmentId: null,
          tenant: {},
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest
          .fn()
          .mockResolvedValue({ id: 'v1', tenantId: 't1', queueId: 'q1' }),
      },
      visitStep: { updateMany: jest.fn() },
      bookingPayment: { findMany: jest.fn().mockResolvedValue([]) },
      outboxEvent: { create: outbox },
    };
    prisma.$transaction = (fn: any) => fn(prisma);
    const svc = new VisitPublicService(prisma, events, {} as never);

    const res = await svc.cancelPublicVisit('tok', 'changed my mind');

    expect(res.success).toBe(true);
    expect(outbox).toHaveBeenCalledWith({
      data: {
        type: 'VISIT_CANCELLED',
        payload: expect.objectContaining({
          visitId: 'v1',
          cancelledBy: 'CUSTOMER',
          cancelReason: 'changed my mind',
        }),
      },
    });
  });

  it('completeService emits VisitCompleted for the avg-duration listener', async () => {
    const { events, seen } = makeEvents();
    const now = new Date();
    const visitRow = {
      id: 'v1',
      tenantId: 't1',
      queueId: 'q1',
      serviceId: 's1',
      currentState: 'IN_SERVICE',
      itinerary: null,
      serviceStart: new Date(now.getTime() - 60000),
      visitSteps: [],
      operatorId: null,
      completedAt: null,
      currentStepId: null,
    };
    const tx: any = {
      visitStep: { updateMany: jest.fn() },
      visit: {
        findUnique: jest.fn().mockResolvedValue(visitRow),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          ...visitRow,
          completedAt: now,
          serviceEnd: now,
        }),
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
          ...visitRow,
          customer: { name: 'Ann', phone: '+1' },
          service: { requiresPayment: false },
          flow: null,
        }),
      },
      $transaction: (fn: any) => fn(tx),
    };
    const svc = new VisitLifecycleService(
      prisma,
      {} as any,
      { getVisitBill: jest.fn().mockResolvedValue({ balanceDue: 0 }) } as any,
      events,
    );

    await svc.completeService('v1', 't1');

    expect(seen[DomainEvents.VisitCompleted]).toEqual([
      expect.objectContaining({
        visitId: 'v1',
        tenantId: 't1',
        serviceId: 's1',
      }),
    ]);
  });
});
