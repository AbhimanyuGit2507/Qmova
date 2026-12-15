import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { ServiceFlowController } from '../service-flow.controller';
import { ServiceFlowService } from '../service-flow.service';

/**
 * Journeys are branch-scoped through their service's location: a MANAGER
 * limited to branch A gets 403 on branch B's journeys, stages and services.
 */
describe('ServiceFlowController branch scope', () => {
  const TENANT = 'tenant-1';
  const manager = {
    sub: 'u-mgr',
    role: 'MANAGER',
    tenantId: TENANT,
    branchScope: {
      all: false,
      locationIds: ['loc-A'],
      serviceIds: [],
      source: 'membership' as const,
    },
  };
  const owner = { sub: 'u-own', role: 'OWNER', tenantId: TENANT };

  const locationOf: Record<string, string | null> = {
    'svc-A': 'loc-A',
    'svc-B': 'loc-B',
    'svc-any': null,
  };
  const flowService: Record<string, string | null> = {
    'flow-A': 'svc-A',
    'flow-B': 'svc-B',
    'flow-draft': null,
  };
  const stepFlow: Record<string, string> = {
    'step-A': 'flow-A',
    'step-B': 'flow-B',
  };

  const serviceOfFlow = (flowId: string) => {
    const svc = flowService[flowId];
    return svc ? { locationId: locationOf[svc] } : null;
  };

  const queueLoc: Record<string, string> = { 'q-A': 'loc-A', 'q-B': 'loc-B' };
  const catalogLoc: Record<string, string> = {
    'cat-A': 'loc-A',
    'cat-B': 'loc-B',
  };

  let prisma: any;
  let service: ServiceFlowService;
  let controller: ServiceFlowController;

  beforeEach(() => {
    prisma = {
      service: {
        findFirst: jest.fn(({ where }) =>
          where.id in locationOf ? { locationId: locationOf[where.id] } : null,
        ),
      },
      serviceFlow: {
        findFirst: jest.fn(({ where }) =>
          where.id in flowService ? { service: serviceOfFlow(where.id) } : null,
        ),
        findMany: jest.fn().mockResolvedValue([]),
      },
      queue: {
        findMany: jest.fn(({ where }) =>
          where.id.in
            .filter((id: string) => id in queueLoc && where.tenantId === TENANT)
            .map((id: string) => ({ locationId: queueLoc[id] })),
        ),
      },
      serviceCatalog: {
        findMany: jest.fn(({ where }) =>
          where.id.in
            .filter((id: string) => id in catalogLoc)
            .map((id: string) => ({ service: { locationId: catalogLoc[id] } })),
        ),
      },
      flowStepTemplate: {
        findFirst: jest.fn(({ where }) =>
          stepFlow[where.id]
            ? { flow: { service: serviceOfFlow(stepFlow[where.id]) } }
            : null,
        ),
      },
    };
    service = new ServiceFlowService(prisma, {} as any);
    controller = new ServiceFlowController(service);
    // The handlers past the scope check are not under test here.
    for (const m of [
      'createFlow',
      'getFlowByServiceId',
      'saveStepsForService',
      'applyIndustryTemplate',
      'getFlowWithSteps',
      'updateFlow',
      'deleteFlow',
      'duplicateFlow',
      'createStep',
      'updateStep',
      'deleteStep',
      'reorderSteps',
    ] as const) {
      jest.spyOn(service, m).mockResolvedValue('ok' as any);
    }
  });

  const req = (user: any) => ({ user });

  describe('a MANAGER scoped to branch A', () => {
    const calls: Array<
      [string, (id: string) => Promise<unknown>, string, string]
    > = [
      [
        'GET :flowId',
        (id) => controller.getFlow(req(manager), id),
        'flow-A',
        'flow-B',
      ],
      [
        'PATCH :flowId',
        (id) => controller.updateFlow(req(manager), id, {}),
        'flow-A',
        'flow-B',
      ],
      [
        'DELETE :flowId',
        (id) => controller.deleteFlow(req(manager), id),
        'flow-A',
        'flow-B',
      ],
      [
        'POST :flowId/duplicate',
        (id) => controller.duplicateFlow(req(manager), id),
        'flow-A',
        'flow-B',
      ],
      [
        'POST :flowId/steps',
        (id) => controller.createStep(req(manager), id, {} as any),
        'flow-A',
        'flow-B',
      ],
      [
        'POST :flowId/steps/reorder',
        (id) =>
          controller.reorderSteps(req(manager), id, { orderedStepIds: [] }),
        'flow-A',
        'flow-B',
      ],
      [
        'PATCH :flowId/steps/:stepId',
        (id) => controller.updateStep(req(manager), id, {}),
        'step-A',
        'step-B',
      ],
      [
        'DELETE :flowId/steps/:stepId',
        (id) => controller.deleteStep(req(manager), id),
        'step-A',
        'step-B',
      ],
      [
        'GET by-service/:serviceId',
        (id) => controller.getFlowByService(req(manager), id),
        'svc-A',
        'svc-B',
      ],
      [
        'PUT by-service/:serviceId/steps',
        (id) => controller.saveSteps(req(manager), id, {} as any),
        'svc-A',
        'svc-B',
      ],
      [
        'POST templates/:key/apply',
        (id) => controller.applyTemplate(req(manager), 'healthcare', id),
        'svc-A',
        'svc-B',
      ],
      [
        'POST / (create for a service)',
        (id) =>
          controller.createFlow(req(manager), { name: 'J', serviceId: id }),
        'svc-A',
        'svc-B',
      ],
    ];

    it.each(calls)('%s: allowed in own branch', async (_n, call, own) => {
      await expect(call(own)).resolves.toBe('ok');
    });

    it.each(calls)(
      '%s: 403 for another branch',
      async (_n, call, _own, other) => {
        await expect(call(other)).rejects.toBeInstanceOf(ForbiddenException);
      },
    );

    it('may still open unlinked drafts and tenant-wide services', async () => {
      await expect(
        controller.getFlow(req(manager), 'flow-draft'),
      ).resolves.toBe('ok');
      await expect(
        controller.getFlowByService(req(manager), 'svc-any'),
      ).resolves.toBe('ok');
    });

    it('unknown ids fall through to the handler (which 404s)', async () => {
      await expect(controller.getFlow(req(manager), 'nope')).resolves.toBe(
        'ok',
      );
    });

    it('lists only journeys of its branches (plus unlinked/tenant-wide)', async () => {
      await controller.getAllFlows(req(manager));
      expect(prisma.serviceFlow.findMany.mock.calls[0][0].where).toEqual({
        tenantId: TENANT,
        OR: [
          { serviceId: null },
          { service: { locationId: null } },
          { service: { locationId: { in: ['loc-A'] } } },
        ],
      });
    });
  });

  describe('ids inside the body', () => {
    it('PATCH :flowId cannot link a draft to another branch service', async () => {
      await expect(
        controller.updateFlow(req(manager), 'flow-draft', {
          serviceId: 'svc-B',
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      await expect(
        controller.updateFlow(req(manager), 'flow-draft', {
          serviceId: 'svc-A',
        }),
      ).resolves.toBe('ok');
    });

    it.each([
      [
        'createStep',
        (body: any) => controller.createStep(req(manager), 'flow-A', body),
      ],
      [
        'updateStep',
        (body: any) => controller.updateStep(req(manager), 'step-A', body),
      ],
      [
        'saveSteps',
        (body: any) =>
          controller.saveSteps(req(manager), 'svc-A', { steps: [body] } as any),
      ],
    ])('%s rejects a queue or catalog of another branch', async (_n, call) => {
      await expect(
        call({ queueId: 'q-A', orderCatalogId: 'cat-A' }),
      ).resolves.toBe('ok');
      await expect(call({ queueId: 'q-B' })).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(call({ orderCatalogId: 'cat-B' })).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('rejects a queue that is not in the tenant, for every role', async () => {
      await expect(
        controller.createStep(req(owner), 'flow-A', {
          queueId: 'q-other-tenant',
        } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('an OWNER', () => {
    it('reaches every branch without extra lookups', async () => {
      await expect(controller.getFlow(req(owner), 'flow-B')).resolves.toBe(
        'ok',
      );
      await expect(
        controller.updateStep(req(owner), 'step-B', {} as any),
      ).resolves.toBe('ok');
      await expect(
        controller.saveSteps(req(owner), 'svc-B', {} as any),
      ).resolves.toBe('ok');
      expect(prisma.serviceFlow.findFirst).not.toHaveBeenCalled();
      expect(prisma.flowStepTemplate.findFirst).not.toHaveBeenCalled();
      expect(prisma.service.findFirst).not.toHaveBeenCalled();
    });

    it('lists every journey of the tenant', async () => {
      await controller.getAllFlows(req(owner));
      expect(prisma.serviceFlow.findMany.mock.calls[0][0].where).toEqual({
        tenantId: TENANT,
      });
    });
  });

  it('a MANAGER with an empty SELECTED list is denied every branch', async () => {
    const none = {
      ...manager,
      branchScope: { ...manager.branchScope, locationIds: [] },
    };
    await expect(
      controller.getFlow(req(none), 'flow-A'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('ServiceFlowService.updateFlow linking a draft', () => {
  it('404s when the target service belongs to another tenant', async () => {
    const prisma: any = {
      serviceFlow: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'flow-draft',
          tenantId: 'tenant-1',
          serviceId: null,
        }),
      },
      service: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const service = new ServiceFlowService(prisma, {} as any);
    await expect(
      service.updateFlow('tenant-1', 'flow-draft', {
        serviceId: 'svc-of-tenant-2',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.service.findFirst).toHaveBeenCalledWith({
      where: { id: 'svc-of-tenant-2', tenantId: 'tenant-1' },
      select: { id: true },
    });
  });
});
