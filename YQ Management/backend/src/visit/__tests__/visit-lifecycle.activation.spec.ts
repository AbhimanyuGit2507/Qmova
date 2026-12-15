import { VisitLifecycleService } from '../visit-lifecycle.service';

function build(activate: jest.Mock) {
  const order: string[] = [];
  const tx = {
    visit: {
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        id: 'v1',
        tenantId: 't1',
        queueId: 'q1',
        displayId: 'Q001',
        serviceId: null,
      }),
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'v1',
          service: { requiredSkills: [] },
          customer: {},
          queue: {},
        },
      ]),
      update: jest.fn().mockResolvedValue({
        id: 'v1',
        tenantId: 't1',
        displayId: 'Q001',
      }),
    },
    visitStep: { count: jest.fn().mockResolvedValue(1) },
    outboxEvent: { create: jest.fn().mockResolvedValue({}) },
    user: { findUnique: jest.fn().mockResolvedValue(null) },
  };
  const prisma: any = {
    visit: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'v1',
        currentState: 'WAITING',
        customer: {},
        service: {},
        queue: {},
      }),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ id: 'v1' }),
    },
    $transaction: jest.fn(async (fn: any) => {
      const r = await fn(tx);
      order.push('tx-resolved');
      return r;
    }),
  };
  activate.mockImplementation(async () => {
    order.push('activate');
  });
  const svc = new VisitLifecycleService(
    prisma,
    { activateFirstPendingStep: activate } as any,
    {} as any,
    { emit: jest.fn() } as any,
  );
  return { svc, order, prisma };
}

describe('visit lifecycle step activation', () => {
  it('startService activates the first step only after the transaction commits', async () => {
    const activate = jest.fn();
    const { svc, order } = build(activate);
    await svc.startService('v1', 't1', 'u1');
    expect(order).toEqual(['tx-resolved', 'activate']);
    expect(activate).toHaveBeenCalledWith('t1', 'v1', 'u1');
  });

  it('startService still resolves when step activation throws', async () => {
    const activate = jest.fn().mockRejectedValue(new Error('boom'));
    const { svc } = build(activate);
    await expect(svc.startService('v1', 't1', 'u1')).resolves.toBeDefined();
  });

  it('advanceTurn activates the first step only after the transaction commits', async () => {
    const activate = jest.fn();
    const { svc, order } = build(activate);
    await svc.advanceTurn('q1', 'u1');
    expect(order).toEqual(['tx-resolved', 'activate']);
  });

  it('advanceTurn still resolves when step activation throws', async () => {
    const activate = jest.fn().mockRejectedValue(new Error('boom'));
    const { svc } = build(activate);
    await expect(svc.advanceTurn('q1', 'u1')).resolves.toBeDefined();
  });
});
