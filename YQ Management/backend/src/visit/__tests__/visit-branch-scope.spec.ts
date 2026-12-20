import 'reflect-metadata';
import { ForbiddenException } from '@nestjs/common';
import { PATH_METADATA } from '@nestjs/common/constants';
import { VisitController } from '../visit.controller';
import { VisitQueryService } from '../visit-query.service';

const proto = VisitController.prototype as unknown as Record<string, any>;
const idHandlers = Object.getOwnPropertyNames(proto).filter((n) => {
  if (n === 'constructor') return false;
  const path = Reflect.getMetadata(PATH_METADATA, proto[n]);
  return typeof path === 'string' && path.includes(':id');
});

function build(allow: boolean) {
  const calls: string[] = [];
  const guard = async () => {
    if (!allow)
      throw new ForbiddenException('You do not have access to this branch.');
  };
  const service: any = new Proxy(
    { assertVisitInScope: guard, assertQueueInScope: guard },
    {
      get(target: any, key: string) {
        if (key in target) return target[key];
        return (...a: unknown[]) => {
          calls.push(key);
          return Promise.resolve({ ok: a.length });
        };
      },
    },
  );
  return { ctrl: new VisitController(service), calls };
}

const req = {
  user: {
    tenantId: 't1',
    userId: 'u1',
    role: 'MANAGER',
    allowedPages: ['clinical:write'],
  },
} as any;

describe('VisitController branch scope', () => {
  it('covers every :id handler', () => {
    expect(idHandlers.length).toBeGreaterThanOrEqual(20);
  });

  it.each(idHandlers)(
    '%s refuses another branch before touching the service',
    async (name) => {
      const { ctrl, calls } = build(false);
      await expect(
        (ctrl as any)[name](req, 'other-branch-visit', {
          nextQueueId: 'q',
          tags: [],
        }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(calls).toEqual([]);
    },
  );

  it.each(idHandlers)('%s runs for an in-scope caller', async (name) => {
    const { ctrl, calls } = build(true);
    await (ctrl as any)[name](req, 'v1', { nextQueueId: 'q', tags: [] });
    expect(calls.length).toBe(1);
  });

  it('transfer also checks the target queue', async () => {
    const calls: string[] = [];
    const service: any = {
      assertVisitInScope: async () => undefined,
      assertQueueInScope: async () => {
        calls.push('queue');
        throw new ForbiddenException();
      },
      transferVisit: jest.fn(),
    };
    const ctrl = new VisitController(service);
    await expect(
      ctrl.transferVisit(req, 'v1', { nextQueueId: 'south-q' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(service.transferVisit).not.toHaveBeenCalled();
  });
});

describe('VisitQueryService.assertVisitInScope', () => {
  const north = {
    role: 'MANAGER',
    branchScope: {
      all: false,
      locationIds: ['north'],
      serviceIds: [],
      source: 'membership',
    },
  } as any;
  const svc = (locationId: string | null) =>
    new VisitQueryService({
      visit: {
        findFirst: jest
          .fn()
          .mockResolvedValue(locationId ? { locationId } : null),
      },
    } as any);

  it('403s a south visit for a north manager', async () => {
    await expect(
      svc('south').assertVisitInScope(north, 't1', 'v'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
  it('passes a north visit and unknown ids', async () => {
    await expect(
      svc('north').assertVisitInScope(north, 't1', 'v'),
    ).resolves.toBeUndefined();
    await expect(
      svc(null).assertVisitInScope(north, 't1', 'v'),
    ).resolves.toBeUndefined();
  });
  it('passes an unrestricted user without a lookup', async () => {
    const all = {
      role: 'OWNER',
      branchScope: {
        all: true,
        locationIds: [],
        serviceIds: [],
        source: 'role',
      },
    } as any;
    await expect(
      svc('south').assertVisitInScope(all, 't1', 'v'),
    ).resolves.toBeUndefined();
  });
});
