import { NotFoundException } from '@nestjs/common';
import { ServiceFlowService } from '../service-flow.service';

function setup(existing: object | null, owned = true) {
  const prisma: any = {
    blueprintFlow: {
      findUnique: jest.fn().mockResolvedValue({
        name: 'Clinic',
        description: 'd',
        steps: [{ name: 'Consult', type: 'SERVICE', stepOrder: 1 }],
      }),
    },
    service: {
      findFirst: jest.fn().mockResolvedValue(owned ? { id: 's1' } : null),
      findUnique: jest.fn().mockResolvedValue(null),
      update: jest.fn(),
    },
    serviceFlow: {
      findUnique: jest.fn().mockResolvedValue(existing),
      create: jest.fn().mockResolvedValue({ id: 'f-new' }),
      update: jest.fn(),
    },
    flowStepTemplate: {
      findMany: jest.fn().mockResolvedValue([{ id: 'old-stage' }]),
      updateMany: jest.fn(),
      create: jest.fn(({ data }) =>
        Promise.resolve({ id: `id-${data.name}`, name: data.name }),
      ),
    },
    flowStepTransition: { createMany: jest.fn(), deleteMany: jest.fn() },
  };
  const svc = new ServiceFlowService(prisma, { checkLimit: jest.fn() } as any);
  jest.spyOn(svc, 'ensureBookends').mockResolvedValue(undefined);
  jest.spyOn(svc, 'getFlowWithSteps').mockResolvedValue({ id: 'f-new' } as any);
  return { svc, prisma };
}

describe('applyIndustryTemplate', () => {
  it('keeps the journey, its payment settings and the stages visits went through', async () => {
    const { svc, prisma } = setup({
      id: 'f-old',
      tenantId: 't1',
      isActive: false,
      paymentTiming: 'BOOKING',
    });
    await svc.applyIndustryTemplate('t1', 's1', 'healthcare');
    // Same journey: nothing about payment or being paused is rewritten.
    expect(prisma.serviceFlow.create).not.toHaveBeenCalled();
    expect(prisma.serviceFlow.update).not.toHaveBeenCalled();
    expect(prisma.flowStepTemplate.create.mock.calls[0][0].data.flowId).toBe(
      'f-old',
    );
    // The old stages are let go of, never deleted.
    expect(prisma.flowStepTemplate.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['old-stage'] } },
      data: { flowId: null },
    });
  });

  it('derives payment timing for a service that had no flow', async () => {
    const { svc, prisma } = setup(null);
    await svc.applyIndustryTemplate('t1', 's1', 'healthcare');
    expect(prisma.serviceFlow.update).toHaveBeenCalledWith({
      where: { id: 'f-new' },
      data: { paymentTiming: 'CHECKOUT' },
    });
  });

  it("refuses another workspace's service", async () => {
    const { svc, prisma } = setup(null, false);
    await expect(
      svc.applyIndustryTemplate('t1', 's-x', 'healthcare'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.serviceFlow.create).not.toHaveBeenCalled();
  });

  it('sends a declined quote straight to collection', async () => {
    const { svc, prisma } = setup(null);
    prisma.blueprintFlow.findUnique.mockResolvedValue({
      name: 'Car service',
      steps: [
        'Diagnosis and quote',
        'Work on the car',
        'Ready for collection',
      ].map((name, i) => ({ name, type: 'SERVICE', stepOrder: i + 1 })),
    });
    await svc.applyIndustryTemplate('t1', 's1', 'automotive_and_mechanical');
    expect(prisma.flowStepTransition.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          fromStepId: 'id-Diagnosis and quote',
          toStepId: 'id-Ready for collection',
          condition: { outcome: 'Quote declined' },
        }),
      ],
    });
  });
});
