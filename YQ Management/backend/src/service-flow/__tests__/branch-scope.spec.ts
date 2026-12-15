import { ForbiddenException } from '@nestjs/common';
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
