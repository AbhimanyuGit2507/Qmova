import { VisitStepService } from '../visit-step.service';

describe('VisitStepService repeatable & circular flow guard', () => {
  const buildService = (opts: {
    isRepeatable: boolean;
    priorCount: number;
  }) => {
    const createMany = jest.fn().mockResolvedValue({ count: 1 });
    const tx: any = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      visitStep: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'vs-current',
          visitId: 'v1',
          tenantId: 't1',
          templateStepId: 'tpl-1',
          assignedStaffId: 'u1',
          templateStep: {
            id: 'tpl-1',
            flowId: 'flow-1',
            transitions: [
              {
                id: 'tr-1',
                toStepId: 'tpl-target',
                condition: null,
                isDefault: true,
              },
            ],
          },
        }),
        findMany: jest
          .fn()
          // 1st call: siblingActiveSteps
          .mockResolvedValueOnce([])
          // 2nd call: pendingExistingSteps
          .mockResolvedValueOnce([])
          // 3rd call: existingSteps (templateStepId check)
          .mockResolvedValueOnce(
            Array.from({ length: opts.priorCount }, () => ({
              templateStepId: 'tpl-target',
            })),
          )
          // 4th call: newSteps after createMany
          .mockResolvedValueOnce([
            {
              id: 'vs-new',
              visitId: 'v1',
              tenantId: 't1',
              templateStepId: 'tpl-target',
              stepOrder: 2,
              name: 'Retry Check',
              type: 'CHECKPOINT',
              status: 'PENDING',
              queueId: 'q1',
              serviceId: 's1',
            },
          ]),
        createMany,
        update: jest.fn().mockResolvedValue({}),
      },
      visit: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'v1',
          tenantId: 't1',
          queueId: 'q1',
          serviceId: 's1',
          operatorId: 'u1',
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      flowStepTemplate: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'tpl-target',
            stepOrder: 2,
            name: 'Retry Check',
            type: 'CHECKPOINT',
            isRepeatable: opts.isRepeatable,
            serviceId: 's1',
            queueId: 'q1',
          },
        ]),
      },
      visitStepEvent: {
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
        create: jest.fn().mockResolvedValue({}),
      },
      outboxEvent: {
        create: jest.fn().mockResolvedValue({}),
      },
    };

    const prisma: any = {
      $transaction: jest.fn((fn: (t: any) => Promise<any>) => fn(tx)),
    };
    const service = new VisitStepService(prisma, {} as any);
    return { service, createMany };
  };

  it('blocks non-repeatable step from being instantiated twice', async () => {
    const { service, createMany } = buildService({
      isRepeatable: false,
      priorCount: 1,
    });
    await service.evaluateNextSteps('v1', 'vs-current', undefined, 'u1');
    expect(createMany).not.toHaveBeenCalled();
  });

  it('allows repeatable step to be re-instantiated below the cap', async () => {
    const { service, createMany } = buildService({
      isRepeatable: true,
      priorCount: 2,
    });
    await service.evaluateNextSteps('v1', 'vs-current', undefined, 'u1');
    expect(createMany).toHaveBeenCalledTimes(1);
  });

  it('stops repeatable step once the safety cap (5) is reached', async () => {
    const { service, createMany } = buildService({
      isRepeatable: true,
      priorCount: 5,
    });
    await service.evaluateNextSteps('v1', 'vs-current', undefined, 'u1');
    expect(createMany).not.toHaveBeenCalled();
  });
});
