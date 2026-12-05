import { EventEmitter2 } from '@nestjs/event-emitter';
import { VisitLifecycleService } from '../visit-lifecycle.service';
import { VisitPublicService } from '../visit-public.service';
import { DomainEvents } from '../../events/domain-events';

/** Producer side of the visit domain events. */
describe('visit lifecycle domain events', () => {
  function makeEvents() {
    const events = new EventEmitter2();
    const seen: Record<string, any[]> = {};
    for (const name of [
      DomainEvents.VisitCheckedIn,
      DomainEvents.VisitCompleted,
      DomainEvents.VisitCancelled,
    ]) {
      seen[name] = [];
      events.on(name, (e) => seen[name].push(e));
    }
    return { events, seen };
  }

  it('checkIn emits VisitCheckedIn after the transaction', async () => {
    const { events, seen } = makeEvents();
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

    const result = await svc.checkIn('v1', 't1');

    expect(result.id).toBe('v1');
    expect(seen[DomainEvents.VisitCheckedIn]).toEqual([
      expect.objectContaining({
        visitId: 'v1',
        tenantId: 't1',
        source: 'RECEPTIONIST',
      }),
    ]);
  });

  describe('cancelVisit', () => {
    const baseVisit = {
      id: 'v1',
      tenantId: 't1',
      currentState: 'WAITING',
      appointmentId: null,
      operatorId: null,
      metadata: null,
    };
    const updated = {
      ...baseVisit,
      queueId: 'q1',
      currentState: 'CANCELLED',
      cancelledBy: 'MANAGER',
      cancelReason: 'Cancelled by staff',
      customer: { name: 'Ann', phone: '+1' },
      queue: { name: 'Front desk' },
      service: { name: 'Consult' },
    };

    function setup(txFails = false) {
      const { events, seen } = makeEvents();
      const tx: any = {
        visit: {
          findUnique: jest.fn().mockResolvedValue({
            ...baseVisit,
            customer: updated.customer,
            queue: updated.queue,
            service: updated.service,
          }),
          update: jest.fn().mockResolvedValue(updated),
        },
        outboxEvent: {
          create: txFails
            ? jest.fn().mockRejectedValue(new Error('rollback'))
            : jest.fn(),
        },
      };
      const prisma: any = { $transaction: (fn: any) => fn(tx) };
      const svc = new VisitLifecycleService(
        prisma,
        {} as any,
        {} as any,
        events,
      );
      return { svc, seen };
    }

    it('emits VisitCancelled once the transaction has committed', async () => {
      const { svc, seen } = setup();
      await svc.cancelVisit('v1', 't1', undefined, undefined, undefined, {
        refundApplicable: true,
      });
      expect(seen[DomainEvents.VisitCancelled]).toEqual([
        expect.objectContaining({
          tenantId: 't1',
          visitId: 'v1',
          oldState: 'WAITING',
          customerPhone: '+1',
          customerName: 'Ann',
          queueName: 'Front desk',
          cancelReason: 'Cancelled by staff',
          refundApplicable: true,
        }),
      ]);
    });

    it('emits nothing when the cancel transaction fails', async () => {
      const { svc, seen } = setup(true);
      await expect(svc.cancelVisit('v1', 't1')).rejects.toThrow('rollback');
      expect(seen[DomainEvents.VisitCancelled]).toEqual([]);
    });
  });

  it('customer self-cancel emits VisitCancelled without a refund flag', async () => {
    const { events, seen } = makeEvents();
    const updated = {
      id: 'v1',
      tenantId: 't1',
      queueId: 'q1',
      customer: { name: 'Ann', phone: '+1' },
      queue: { name: 'Front desk' },
      service: { name: 'Consult' },
    };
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
        update: jest.fn().mockResolvedValue(updated),
      },
      bookingPayment: { findFirst: jest.fn().mockResolvedValue(null) },
      outboxEvent: { create: jest.fn() },
    };
    const svc = new VisitPublicService(prisma, events);

    const res = await svc.cancelPublicVisit('tok', 'changed my mind');

    expect(res.success).toBe(true);
    expect(seen[DomainEvents.VisitCancelled]).toHaveLength(1);
    expect(seen[DomainEvents.VisitCancelled][0]).toMatchObject({
      tenantId: 't1',
      visitId: 'v1',
      oldState: 'WAITING',
      cancelReason: 'changed my mind',
    });
    expect(
      seen[DomainEvents.VisitCancelled][0].refundApplicable,
    ).toBeUndefined();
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
        update: jest.fn().mockResolvedValue({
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
