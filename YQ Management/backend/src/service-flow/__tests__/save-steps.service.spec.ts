import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ServiceFlowService } from '../service-flow.service';

const UPDATED = new Date('2026-12-15T10:00:00.000Z');

function setup(opts: {
  service?: object | null;
  flow?: object | null;
  queuesOwned?: number;
  limitError?: Error;
}) {
  let created = 0;
  const tx = {
    serviceFlow: {
      create: jest.fn().mockResolvedValue({ id: 'flow-new' }),
      update: jest.fn(),
    },
    flowStepTemplate: {
      updateMany: jest.fn(),
      update: jest.fn(),
      create: jest.fn(() => Promise.resolve({ id: `real-${++created}` })),
      findMany: jest
        .fn()
        .mockResolvedValue([{ id: 'out', type: 'CHECK_OUT', stepOrder: 99 }]),
    },
    flowStepTransition: { deleteMany: jest.fn(), createMany: jest.fn() },
  };
  const prisma = {
    service: {
      findFirst: jest
        .fn()
        .mockResolvedValue(
          opts.service === undefined
            ? { id: 's1', name: 'Consult' }
            : opts.service,
        ),
    },
    queue: { count: jest.fn().mockResolvedValue(opts.queuesOwned ?? 0) },
    serviceCatalog: { count: jest.fn() },
    serviceFlow: {
      findUnique: jest.fn().mockResolvedValue(
        opts.flow === undefined
          ? {
              id: 'flow-1',
              tenantId: 't1',
              updatedAt: UPDATED,
              steps: [
                { id: 'a', type: 'SERVICE' },
                { id: 'b', type: 'SERVICE' },
                { id: 'out', type: 'CHECK_OUT' },
              ],
            }
          : opts.flow,
      ),
    },
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
  };
  const subscription = {
    checkLimit: opts.limitError
      ? jest.fn().mockRejectedValue(opts.limitError)
      : jest.fn(),
  };
  const svc = new ServiceFlowService(prisma as any, subscription as any);
  jest.spyOn(svc, 'getFlowByServiceId').mockResolvedValue({ id: 'x' } as any);
  return { svc, prisma, tx, subscription };
}

describe('ServiceFlowService.saveStepsForService', () => {
  it('creates, reorders and deletes stages and maps temp refs to ids', async () => {
    const { svc, tx } = setup({});
    const res = await svc.saveStepsForService('t1', 's1', {
      steps: [
        { ref: 'b', id: 'b', name: 'Triage' },
        { ref: 'tmp-1', name: 'Doctor', type: 'SERVICE' as any },
      ],
      transitions: [
        { from: 'b', to: 'tmp-1', label: 'Urgent', isDefault: true },
        { from: 'tmp-1', to: 'out' },
      ],
      expectedUpdatedAt: UPDATED.toISOString(),
    });
    expect(res.idMap).toEqual({ b: 'b', 'tmp-1': 'real-1' });
    // Let go of, not deleted: visits that went through it still need it.
    expect(tx.flowStepTemplate.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['a'] } },
      data: { flowId: null },
    });
    expect(tx.flowStepTemplate.update).toHaveBeenCalledWith({
      where: { id: 'b' },
      data: { name: 'Triage', stepOrder: 1 },
    });
    expect(
      (tx.flowStepTemplate.create.mock.calls as any[][])[0][0].data,
    ).toMatchObject({
      flowId: 'flow-1',
      name: 'Doctor',
      stepOrder: 2,
      trigger: 'MANUAL_STAFF',
    });
    expect(tx.flowStepTransition.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          fromStepId: 'b',
          toStepId: 'real-1',
          isDefault: true,
        }),
        expect.objectContaining({ fromStepId: 'real-1', toStepId: 'out' }),
      ],
    });
    expect(tx.serviceFlow.update).toHaveBeenCalled(); // bumps updatedAt
  });

  it('creates the flow when the service has none', async () => {
    const { svc, tx } = setup({ flow: null });
    const res = await svc.saveStepsForService('t1', 's1', {
      steps: [{ ref: 'n1', name: 'Wash' }],
      transitions: [],
    });
    expect(tx.serviceFlow.create).toHaveBeenCalledWith({
      data: {
        tenantId: 't1',
        serviceId: 's1',
        name: 'Consult',
        isActive: true,
        paymentTiming: 'CHECKOUT',
      },
    });
    expect(res.idMap.n1).toBe('real-1');
  });

  it("refuses another workspace's service", async () => {
    const { svc, prisma } = setup({ service: null });
    await expect(
      svc.saveStepsForService('t1', 's-other', { steps: [], transitions: [] }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("refuses a stage that uses another workspace's line", async () => {
    const { svc, prisma } = setup({ queuesOwned: 0 });
    await expect(
      svc.saveStepsForService('t1', 's1', {
        steps: [{ ref: 'n1', name: 'X', queueId: 'q-foreign' }],
        transitions: [],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.queue.count).toHaveBeenCalledWith({
      where: { id: { in: ['q-foreign'] }, tenantId: 't1' },
    });
  });

  it('refuses a stale save, so a retry never duplicates stages', async () => {
    const { svc, prisma } = setup({});
    await expect(
      svc.saveStepsForService('t1', 's1', {
        steps: [{ ref: 'n1', name: 'X' }],
        transitions: [],
        expectedUpdatedAt: '2026-12-15T09:00:00.000Z',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('checks the plan stage limit only when stages are added', async () => {
    const limit = new Error('Stage limit reached');
    const grow = setup({ limitError: limit });
    await expect(
      grow.svc.saveStepsForService('t1', 's1', {
        steps: [
          { ref: 'a', id: 'a', name: 'A' },
          { ref: 'b', id: 'b', name: 'B' },
          { ref: 'n', name: 'C' },
        ],
        transitions: [],
      }),
    ).rejects.toBe(limit);
    expect(grow.subscription.checkLimit).toHaveBeenCalledWith(
      't1',
      'stages',
      2,
    );

    const same = setup({ limitError: limit });
    await same.svc.saveStepsForService('t1', 's1', {
      steps: [{ ref: 'b', id: 'b', name: 'B' }],
      transitions: [],
    });
    expect(same.subscription.checkLimit).not.toHaveBeenCalled();
  });
});
