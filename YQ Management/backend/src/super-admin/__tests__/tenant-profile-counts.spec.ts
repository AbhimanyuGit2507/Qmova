import { SuperAdminService } from '../super-admin.service';

const empty = () => jest.fn().mockResolvedValue([]);

function build() {
  const findUnique = jest.fn().mockResolvedValue({
    id: 't1',
    createdAt: new Date(),
    users: [],
    staffMembers: [],
    locations: [],
    services: [],
    _count: {},
  });
  const prisma: any = {
    tenant: { findUnique },
    subscription: { findFirst: jest.fn().mockResolvedValue(null) },
    transaction: { findMany: empty() },
    invoice: { findMany: empty() },
    serviceFlow: {
      findMany: jest.fn().mockResolvedValue([
        { id: 'f1', serviceId: 's1', steps: [] },
        { id: 'f2', serviceId: 's2', steps: [] },
      ]),
    },
    visit: {
      findMany: empty(),
      groupBy: jest
        .fn()
        .mockResolvedValue([{ serviceId: 's1', _count: { _all: 3 } }]),
    },
    plan: { findMany: empty() },
    auditLog: { count: jest.fn().mockResolvedValue(0) },
    notificationLog: { findMany: empty() },
    copilotMessage: { findMany: empty() },
  };
  const svc = Object.create(SuperAdminService.prototype);
  svc.prisma = prisma;
  svc.getTenantEffectiveLimits = jest.fn().mockResolvedValue(null);
  return { svc: svc as SuperAdminService, prisma };
}

describe('tenant profile counts', () => {
  it('asks for the user count', async () => {
    const { svc, prisma } = build();
    await svc.getTenantById('t1');
    const { include } = prisma.tenant.findUnique.mock.calls[0][0];
    expect(include._count.select.users).toBe(true);
  });

  it("counts a journey's visits by its service, within the tenant", async () => {
    const { svc, prisma } = build();
    const res: any = await svc.getTenantById('t1');
    expect(res.serviceFlows.map((f: any) => f.visitsCount)).toEqual([3, 0]);
    expect(prisma.visit.groupBy.mock.calls[0][0].where).toEqual({
      tenantId: 't1',
    });
  });
});
