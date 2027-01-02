import { ForbiddenException } from '@nestjs/common';
import { VisitStepController } from '../visit-step.controller';
import { VisitStepService } from '../visit-step.service';

/** A MANAGER limited to branch A gets 403 on branch B's visit steps. */
describe('VisitStepController branch scope', () => {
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

  const visitLoc: Record<string, string> = {
    'visit-A': 'loc-A',
    'visit-B': 'loc-B',
  };
  const tokenVisit: Record<string, string> = {
    'tok-A': 'visit-A',
    'tok-B': 'visit-B',
  };
  const stepVisit: Record<string, string> = {
    'step-A': 'visit-A',
    'step-B': 'visit-B',
  };

  let prisma: any;
  let service: VisitStepService;
  let controller: VisitStepController;

  beforeEach(() => {
    prisma = {
      visit: {
        findFirst: jest.fn(({ where }) => {
          const id = where.id ?? tokenVisit[where.accessToken];
          return visitLoc[id] ? { locationId: visitLoc[id] } : null;
        }),
      },
      visitStep: {
        findFirst: jest.fn(({ where }) =>
          stepVisit[where.id]
            ? { visit: { locationId: visitLoc[stepVisit[where.id]] } }
            : null,
        ),
      },
    };
    service = new VisitStepService(prisma, {} as any);
    controller = new VisitStepController(service);
    for (const m of [
      'getVisitSteps',
      'handleScan',
      'activateStep',
      'advanceStep',
      'redeemCollection',
      'submitForm',
      'submitOrder',
      'skipStep',
      'revertStep',
      'recordCounterPayment',
    ] as const) {
      jest.spyOn(service, m).mockResolvedValue('ok' as any);
    }
  });

  const r = (user: any) => ({ user });
  const calls: Array<
    [string, (user: any, id: string) => Promise<unknown>, string, string]
  > = [
    [
      'GET by-visit/:visitId',
      (u, id) => controller.getVisitSteps(r(u), id),
      'visit-A',
      'visit-B',
    ],
    [
      'POST scan',
      (u, id) => controller.handleScan(r(u), { accessToken: id }),
      'tok-A',
      'tok-B',
    ],
    [
      'POST :stepId/activate',
      (u, id) => controller.activateStep(r(u), id),
      'step-A',
      'step-B',
    ],
    [
      'POST :stepId/advance',
      (u, id) => controller.advanceStep(r(u), id, {}),
      'step-A',
      'step-B',
    ],
    [
      'POST :stepId/redeem',
      (u, id) => controller.redeemCollection(r(u), id, {} as any),
      'step-A',
      'step-B',
    ],
    [
      'POST :stepId/submit-form',
      (u, id) => controller.submitForm(r(u), id, { formData: {} }),
      'step-A',
      'step-B',
    ],
    [
      'POST :stepId/submit-order',
      (u, id) => controller.submitOrder(r(u), id, { selectedItems: [] }),
      'step-A',
      'step-B',
    ],
    [
      'POST :stepId/skip',
      (u, id) => controller.skipStep(r(u), id, {}),
      'step-A',
      'step-B',
    ],
    [
      'POST :stepId/revert',
      (u, id) => controller.revertStep(r(u), id),
      'step-A',
      'step-B',
    ],
    [
      'POST visits/:visitId/record-payment',
      (u, id) => controller.recordCounterPayment(r(u), id, {}),
      'visit-A',
      'visit-B',
    ],
  ];

  it.each(calls)('%s: MANAGER allowed in own branch', async (_n, call, own) => {
    await expect(call(manager, own)).resolves.toBe('ok');
  });

  it.each(calls)(
    '%s: MANAGER gets 403 for another branch',
    async (_n, call, _own, other) => {
      await expect(call(manager, other)).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    },
  );

  it.each(calls)(
    '%s: OWNER reaches every branch without a lookup',
    async (_n, call, _own, other) => {
      await expect(call(owner, other)).resolves.toBe('ok');
      expect(prisma.visit.findFirst).not.toHaveBeenCalled();
      expect(prisma.visitStep.findFirst).not.toHaveBeenCalled();
    },
  );

  it('unknown ids fall through to the handler (which 404s)', async () => {
    await expect(controller.skipStep(r(manager), 'nope', {})).resolves.toBe(
      'ok',
    );
  });
});
