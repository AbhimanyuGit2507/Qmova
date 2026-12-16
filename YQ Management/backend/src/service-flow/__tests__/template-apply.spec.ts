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
      delete: jest.fn(),
      create: jest.fn().mockResolvedValue({ id: 'f-new' }),
      update: jest.fn(),
    },
    flowStepTemplate: { create: jest.fn().mockResolvedValue({ id: 'st' }) },
  };
  const svc = new ServiceFlowService(prisma, { checkLimit: jest.fn() } as any);
  jest.spyOn(svc, 'ensureBookends').mockResolvedValue(undefined);
  jest.spyOn(svc, 'getFlowWithSteps').mockResolvedValue({ id: 'f-new' } as any);
  return { svc, prisma };
}

describe('applyIndustryTemplate', () => {
  it("keeps the offering's payment settings when replacing its flow", async () => {
    const { svc, prisma } = setup({
      id: 'f-old',
      tenantId: 't1',
      paymentTiming: 'BOOKING',
      checkinPayMode: 'STRIPE_ONLY',
      allowUnpaidCheckout: true,
      autoSendInvoice: true,
    });
    await svc.applyIndustryTemplate('t1', 's1', 'healthcare');
    expect(prisma.serviceFlow.create.mock.calls[0][0].data).toMatchObject({
      paymentTiming: 'BOOKING',
      checkinPayMode: 'STRIPE_ONLY',
      allowUnpaidCheckout: true,
      autoSendInvoice: true,
    });
    expect(prisma.serviceFlow.update).not.toHaveBeenCalled();
  });

  it('derives payment timing for a service that had no flow', async () => {
    const { svc, prisma } = setup(null);
    await svc.applyIndustryTemplate('t1', 's1', 'healthcare');
    expect(prisma.serviceFlow.update).toHaveBeenCalledWith({
      where: { id: 'f-new' },
      data: { paymentTiming: 'CHECKOUT' },
    });
  });

  it('leaves a paused flow paused', async () => {
    const { svc, prisma } = setup({
      id: 'f-old',
      tenantId: 't1',
      isActive: false,
      paymentTiming: 'NONE',
    });
    await svc.applyIndustryTemplate('t1', 's1', 'healthcare');
    expect(prisma.serviceFlow.create.mock.calls[0][0].data.isActive).toBe(
      false,
    );
  });

  it("refuses another workspace's service", async () => {
    const { svc, prisma } = setup(null, false);
    await expect(
      svc.applyIndustryTemplate('t1', 's-x', 'healthcare'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.serviceFlow.create).not.toHaveBeenCalled();
  });
});
