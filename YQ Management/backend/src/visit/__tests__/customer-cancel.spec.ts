import { EventEmitter2 } from '@nestjs/event-emitter';
import { VisitPublicService } from '../visit-public.service';
import { VisitLifecycleService } from '../visit-lifecycle.service';
import { VisitNotificationService } from '../../communication/visit-notification.service';

const paid = {
  id: 'p1',
  status: 'SUCCEEDED',
  amount: 25000,
  refundedAmount: 0,
  currency: 'ZAR',
};

function database(payments: unknown[], state = 'SCHEDULED') {
  const visit = {
    id: 'v1',
    tenantId: 't1',
    queueId: 'q1',
    displayId: 'A-1',
    currentState: state,
    metadata: { partySize: 2 },
    appointmentId: 'a1',
    tenant: { supportEmail: 'help@example.test' },
  };
  const db: any = {
    visit: {
      findFirst: jest.fn().mockResolvedValue({ ...visit }),
      findUnique: jest.fn().mockResolvedValue({ ...visit }),
      findUniqueOrThrow: jest.fn(() => Promise.resolve({ ...visit })),
      updateMany: jest.fn(({ where, data }: any) => {
        const free = where.currentState === visit.currentState;
        if (free) Object.assign(visit, data);
        return Promise.resolve({ count: free ? 1 : 0 });
      }),
    },
    visitStep: { updateMany: jest.fn() },
    appointment: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    bookingPayment: { findMany: jest.fn().mockResolvedValue(payments) },
    outboxEvent: { create: jest.fn() },
  };
  db.$transaction = (fn: any) => fn(db);
  return Object.assign(db, { row: visit });
}
const publicService = (db: any) =>
  new VisitPublicService(db, new EventEmitter2(), {} as never);

describe('a customer cancels a visit they paid for', () => {
  it('cancels it and asks the team to look at the money', async () => {
    const db = database([paid]);
    const res = await publicService(db).cancelPublicVisit('tok');

    expect(res).toMatchObject({ success: true, refundRequested: true });
    expect(db.row).toMatchObject({ currentState: 'CANCELLED' });
    expect(db.row.metadata).toMatchObject({
      partySize: 2,
      cancellation: { cancelledBy: 'CUSTOMER', refundRequested: true },
    });
    expect(db.outboxEvent.create.mock.calls[0][0].data.payload).toMatchObject({
      cancelledBy: 'CUSTOMER',
      refundRequested: true,
    });
  });

  it('answers with the visit alone, nothing of the business', async () => {
    const res = await publicService(database([])).cancelPublicVisit('tok');
    expect(Object.keys(res.visit).sort()).toEqual([
      'cancelReason',
      'currentState',
      'id',
    ]);
  });

  it.each([
    ['nothing was paid', []],
    ['it was free', [{ ...paid, amount: 0 }]],
    ['the money already went back', [{ ...paid, refundedAmount: 25000 }]],
  ])('asks for no refund when %s', async (_why, payments) => {
    const db = database(payments);
    const res = await publicService(db).cancelPublicVisit('tok');
    expect(res.refundRequested).toBe(false);
  });

  it('cancels once when the button is pressed twice', async () => {
    const db = database([paid]);
    const service = publicService(db);
    const results = await Promise.allSettled([
      service.cancelPublicVisit('tok'),
      service.cancelPublicVisit('tok'),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(db.outboxEvent.create).toHaveBeenCalledTimes(1);
  });

  it('still refuses once the work has started', async () => {
    const db = database([paid], 'IN_SERVICE');
    await expect(publicService(db).cancelPublicVisit('tok')).rejects.toThrow(
      'already started',
    );
  });

  it('does the same from a chat', async () => {
    const db = database([paid]);
    const chat = new VisitLifecycleService(
      db,
      {} as any,
      {} as any,
      new EventEmitter2(),
    );
    await chat.cancelVisit('v1', 't1', undefined, 'CUSTOMER', 'Changed plans', {
      reasonCategory: 'CHAT',
    });
    expect(db.row.metadata.cancellation).toMatchObject({
      refundRequested: true,
    });
  });
});

describe('the team hears about the money', () => {
  const visit = {
    id: 'v1',
    tenantId: 't1',
    displayId: 'A-1',
    currentState: 'CANCELLED',
    cancelledBy: 'CUSTOMER',
    customer: { name: 'Thandi', phone: '0821234567' },
    metadata: {
      cancellation: { cancelledBy: 'CUSTOMER', refundRequested: true },
    },
    tenant: {},
  };
  const notify = async (payload: object) => {
    const create = jest.fn();
    const db: any = {
      visit: { findUnique: jest.fn().mockResolvedValue(visit) },
      customerConversation: {
        upsert: jest.fn().mockResolvedValue({ id: 'c1' }),
      },
      message: { findFirst: jest.fn().mockResolvedValue(null), create },
    };
    const send = jest.fn().mockResolvedValue({ channels: {} });
    const service = new VisitNotificationService(db, {
      notify: send,
      dispatch: send,
      send,
    } as never);
    await service.notify('VISIT_CANCELLED', {
      visitId: 'v1',
      tenantId: 't1',
      cancelledBy: 'CUSTOMER',
      ...payload,
    } as never);
    return create.mock.calls.map(([c]) => c.data.body);
  };

  it.each(['CUSTOMER_REQUEST', 'CHAT'])('for a %s cancellation', async (c) => {
    const [body] = await notify({ refundRequested: true, reasonCategory: c });
    expect(body).toContain('Thandi');
    expect(body).toContain('Payments');
  });

  it('and not when nothing was paid', async () => {
    expect(await notify({ refundRequested: false })).toEqual([]);
  });
});
