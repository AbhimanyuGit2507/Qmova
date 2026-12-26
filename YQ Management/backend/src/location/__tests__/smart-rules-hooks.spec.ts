import { BadRequestException } from '@nestjs/common';
import { fromZonedTime } from 'date-fns-tz';
import { VisitIntakeService } from '../../visit/visit-intake.service';
import { QueueService } from '../../queue/queue.service';
import { TasksService } from '../../tasks/tasks.service';
import { CLOSED_TODAY, TOO_LATE_TODAY, tooLateToJoin } from '../smart-rules';

const TZ = 'Africa/Johannesburg';

describe('Smart Rule: stop walk-ins when the wait runs past closing', () => {
  const service = (rules: object | null) => ({
    name: 'Consult',
    expectedDuration: 30,
    concurrentSlots: 1,
    useLocationHours: true,
    location: {
      timezone: TZ,
      smartRules: rules,
      businessHours: { monday: [{ start: '08:00', end: '17:00' }] },
    },
  });
  /** People waiting, half an hour each. */
  const line = (waiting: number) => ({
    waiting,
    wait: waiting * 30,
    team: 1,
  });
  const off = { stopWalkInsPastClosing: false };

  beforeAll(() => {
    jest.useFakeTimers({ now: fromZonedTime('2026-12-14T16:00:00', TZ) });
  });
  afterAll(() => jest.useRealTimers());

  it('refuses when 2 x 30 min reaches the 60 min left, unless switched off', () => {
    const now = new Date();
    expect(tooLateToJoin(service(null), line(2), now)).toBe(TOO_LATE_TODAY);
    expect(tooLateToJoin(service(null), line(1), now)).toBeNull();
    expect(tooLateToJoin(service(off), line(9), now)).toBeNull();
  });

  it('gives no tickets once the day is over, whatever the rule says', () => {
    const evening = fromZonedTime('2026-12-14T17:30:00', TZ);
    expect(tooLateToJoin(service(off), line(0), evening)).toBe(CLOSED_TODAY);
  });

  it('takes people who are early', () => {
    const early = fromZonedTime('2026-12-14T07:30:00', TZ);
    expect(tooLateToJoin(service(null), line(3), early)).toBeNull();
  });

  it('is checked when somebody joins', async () => {
    const intake = Object.create(VisitIntakeService.prototype);
    const waiting = (n: number) =>
      Array.from({ length: n }, (_, i) => ({
        id: `v${i}`,
        queueId: 'q1',
        currentState: 'WAITING',
        createdAt: new Date(Date.now() - 1000 * (n - i)),
        serviceId: 's1',
        service: { expectedDuration: 30 },
        visitSteps: [],
      }));
    const findMany = jest.fn();
    intake.prisma = {
      visit: { findMany },
      staff: { findMany: () => Promise.resolve([]) },
    };
    findMany.mockResolvedValueOnce(waiting(2)).mockResolvedValueOnce([]);
    await expect(
      intake.assertWalkInBeforeClose(service(null), 'q1'),
    ).rejects.toBeInstanceOf(BadRequestException);
    findMany.mockResolvedValueOnce(waiting(1)).mockResolvedValueOnce([]);
    await expect(
      intake.assertWalkInBeforeClose(service(null), 'q1'),
    ).resolves.toBeUndefined();
  });
});

describe('Smart Rule: complete previous visit when calling next', () => {
  const setup = (opts: {
    rules: object | null;
    current?: { id: string; visitSteps: { id: string }[] } | null;
    /** Finished earlier, now paying at the desk. */
    paying?: string;
    unpaid?: boolean;
  }) => {
    const prisma = {
      $executeRaw: jest.fn().mockResolvedValue(1),
      user: { findUnique: jest.fn().mockResolvedValue({ role: 'MANAGER' }) },
      queue: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'q1',
          tenantId: 't1',
          status: 'ACTIVE',
          tenant: { id: 't1' },
          location: { smartRules: opts.rules },
        }),
      },
      visit: {
        // The caller's own visits in service, newest first.
        findMany: jest.fn().mockResolvedValue([
          ...(opts.paying
            ? [
                {
                  id: opts.paying,
                  visitSteps: [],
                  metadata: {
                    awaitingPayment: {
                      at: new Date().toISOString(),
                      amount: 500,
                      currency: 'ZAR',
                    },
                  },
                },
              ]
            : []),
          ...(opts.current ? [opts.current] : []),
        ]),
        findFirst: jest.fn().mockResolvedValue({
          id: 'next',
          tenantId: 't1',
          displayId: 'A2',
          customer: { name: 'B' },
          service: {},
          queue: {},
        }),
      },
      outboxEvent: { create: jest.fn() },
    };
    const visitService = {
      completeService: jest
        .fn()
        .mockResolvedValue(
          opts.unpaid ? { id: 'mine', awaitingPayment: { amount: 500 } } : {},
        ),
    };
    Object.assign(prisma, {
      $transaction: (work: (tx: unknown) => unknown) => work(prisma),
    });
    const svc = new QueueService(
      prisma as any,
      {} as any,
      {} as any,
      {} as any,
      visitService as any,
      {} as any,
    );
    return { svc, prisma, visitService };
  };

  it('is off by default: no lookup, nothing completed', async () => {
    const { svc, prisma, visitService } = setup({ rules: null });
    const res: any = await svc.announceNext('q1', 'u1');
    expect(res.previous).toBeUndefined();
    // Only the waiting line is read, never who is being served.
    for (const [args] of prisma.visit.findMany.mock.calls)
      expect(args.where.currentState).not.toBe('IN_SERVICE');
    expect(visitService.completeService).not.toHaveBeenCalled();
  });

  it("completes only the caller's own visit, then calls next", async () => {
    const { svc, prisma, visitService } = setup({
      rules: { completeOnCallNext: true },
      current: { id: 'mine', visitSteps: [] },
    });
    const res: any = await svc.announceNext('q1', 'u1');
    expect(prisma.visit.findMany.mock.calls[0][0].where).toMatchObject({
      queueId: 'q1',
      currentState: 'IN_SERVICE',
      operatorId: 'u1', // the other counter's visit is never picked
    });
    expect(visitService.completeService).toHaveBeenCalledWith(
      'mine',
      't1',
      'u1',
      { sendToPay: true },
    );
    expect(res.previous).toEqual({ visitId: 'mine', completed: true });
    expect(res.announced).toBe(true);
  });

  it('sends an unpaid customer to the desk and says why the visit stays open', async () => {
    const { svc } = setup({
      rules: { completeOnCallNext: true },
      current: { id: 'mine', visitSteps: [] },
      unpaid: true,
    });
    const res: any = await svc.announceNext('q1', 'u1');
    expect(res.previous).toEqual({
      visitId: 'mine',
      completed: false,
      reason: 'UNPAID',
    });
    expect(res.announced).toBe(true);
  });

  it('does not touch a customer who is already paying at the desk', async () => {
    const { svc, visitService } = setup({
      rules: { completeOnCallNext: true },
      paying: 'earlier',
    });
    const res: any = await svc.announceNext('q1', 'u1');
    expect(visitService.completeService).not.toHaveBeenCalled();
    expect(res.previous).toBeUndefined();
    expect(res.announced).toBe(true);
  });

  it('leaves a visit with stages ahead open', async () => {
    const { svc, visitService } = setup({
      rules: { completeOnCallNext: true },
      current: { id: 'mine', visitSteps: [{ id: 's2' }] },
    });
    const res: any = await svc.announceNext('q1', 'u1');
    expect(visitService.completeService).not.toHaveBeenCalled();
    expect(res.previous).toMatchObject({
      completed: false,
      reason: 'STAGES_LEFT',
    });
  });
});

describe('Smart Rule: move bookings to waiting before start', () => {
  const setup = (due: object[], updated = 1) => {
    const tx = {
      visit: { updateMany: jest.fn().mockResolvedValue({ count: updated }) },
      outboxEvent: { create: jest.fn() },
    };
    const prisma = {
      visit: { findMany: jest.fn().mockResolvedValue(due) },
      $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
    };
    const tasks = new TasksService(
      prisma as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );
    return { tasks, prisma, tx };
  };

  it('only picks opted-in branches and services without manual check-in', async () => {
    const { tasks, prisma } = setup([]);
    await tasks.handleSmartAutoQueue();
    const where = prisma.visit.findMany.mock.calls[0][0].where;
    expect(where.currentState).toBe('SCHEDULED');
    expect(where.service).toEqual({ requireManualCheckIn: false });
    expect(where.location).toEqual({
      smartRules: { path: ['autoQueueBeforeStart'], equals: true },
    });
  });

  it('moves the visit to WAITING with a silent VISIT_UPDATED', async () => {
    const { tasks, tx } = setup([{ id: 'v1', queueId: 'q1', tenantId: 't1' }]);
    await tasks.handleSmartAutoQueue();
    expect(tx.visit.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'v1', currentState: 'SCHEDULED' },
        data: expect.objectContaining({ currentState: 'WAITING' }),
      }),
    );
    expect(tx.outboxEvent.create.mock.calls[0][0].data.type).toBe(
      'VISIT_UPDATED',
    );
  });

  it('skips the event when staff changed the visit first', async () => {
    const { tasks, tx } = setup(
      [{ id: 'v1', queueId: 'q1', tenantId: 't1' }],
      0,
    );
    await tasks.handleSmartAutoQueue();
    expect(tx.outboxEvent.create).not.toHaveBeenCalled();
  });
});
