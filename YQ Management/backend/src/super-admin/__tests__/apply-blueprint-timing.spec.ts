import { SuperAdminService } from '../super-admin.service';

function build(existing: object | null) {
  const create = jest.fn().mockResolvedValue({ id: 'f2' });
  const tx: any = {
    serviceFlow: {
      findUnique: jest.fn().mockResolvedValue(existing),
      delete: jest.fn(),
      create,
    },
    flowStepTemplate: { createMany: jest.fn() },
  };
  const prisma: any = {
    blueprintFlow: {
      findUnique: jest.fn().mockResolvedValue({ name: 'B', steps: [] }),
    },
    service: { findFirst: jest.fn().mockResolvedValue({ name: 'S' }) },
    serviceFlow: { findUnique: jest.fn().mockResolvedValue({ id: 'f2' }) },
    $transaction: (fn: any) => fn(tx),
  };
  return { svc: new SuperAdminService(prisma, {} as any), create };
}

describe('applying a blueprint to a tenant service', () => {
  it('does not start blocking check-in for payment', async () => {
    const { svc, create } = build(null);
    await svc.applyBlueprintToTenantService('t1', 'b1', 's1');
    expect(create.mock.calls[0][0].data.paymentTiming).toBe('CHECKOUT');
  });

  it('keeps the timing the owner had chosen', async () => {
    const { svc, create } = build({ id: 'f1', paymentTiming: 'NONE' });
    await svc.applyBlueprintToTenantService('t1', 'b1', 's1');
    expect(create.mock.calls[0][0].data.paymentTiming).toBe('NONE');
  });
});
