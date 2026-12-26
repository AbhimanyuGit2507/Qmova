import { Reflector } from '@nestjs/core';
import { of } from 'rxjs';
import { BranchRecord } from '../branch-scope.decorator';
import { BranchAccessInterceptor } from '../branch-access.interceptor';

const NORTH = 'north';
const SOUTH = 'south';

/** Every record is called `<branch>-…`; `shared-…` has none, `new-…` is unknown. */
const table = () => ({
  findMany: jest.fn(({ where }: any) =>
    Promise.resolve(
      where.id.in
        .filter((id: string) => !id.startsWith('new-'))
        .map((id: string) => {
          const branch = id.split('-')[0];
          const locationId = branch === 'shared' ? null : branch;
          return { locationId, visit: { locationId }, service: { locationId } };
        }),
    ),
  ),
});
const prisma: any = new Proxy(
  {},
  {
    get: (all: any, name) => (all[name] ??= table()),
  },
);

class Routes {
  @BranchRecord('appointment')
  booking() {}
  plain() {}
}

const limited = {
  role: 'MANAGER',
  tenantId: 't',
  branchScope: {
    all: false,
    locationIds: [NORTH],
    serviceIds: [],
    source: 'membership',
  },
};
const interceptor = new BranchAccessInterceptor(new Reflector(), prisma);
const send = async (
  req: object,
  user: object | undefined = limited,
  handler: 'booking' | 'plain' = 'plain',
) => {
  const handle = jest.fn(() => of('ok'));
  await interceptor.intercept(
    {
      getType: () => 'http',
      // eslint-disable-next-line @typescript-eslint/unbound-method -- only its metadata is read
      getHandler: () => Routes.prototype[handler],
      getClass: () => Routes,
      switchToHttp: () => ({ getRequest: () => ({ user, ...req }) }),
    } as never,
    { handle },
  );
  return handle.mock.calls.length;
};

describe('BranchAccessInterceptor', () => {
  it.each([
    ['a booking in the address', { params: { id: 'south-1' } }, 'booking'],
    ['the branch in the query', { query: { locationId: SOUTH } }, 'plain'],
    ['one of several branches', { query: { locationIds: 'north,south' } }],
    ['a list in the query', { query: { serviceIds: ['north-1', 'south-1'] } }],
    ['a line in the body', { body: { queueId: 'south-1' } }],
    [
      'a person deep in the body',
      { body: { a: [{ b: { staffId: 'south-1' } }] } },
    ],
    ['a visit in the address', { params: { visitId: 'south-1' } }],
  ])('refuses %s of another branch', async (_what, req, handler = 'plain') => {
    await expect(send(req, limited, handler as never)).rejects.toThrow(
      'You do not have access to this branch.',
    );
  });

  it.each([
    ['their own', { params: { id: 'north-1' }, body: { locationId: NORTH } }],
    ['shared', { params: { id: 'shared-1' } }],
    ['unknown', { params: { id: 'new-1' } }],
    ['everything', { query: { locationId: 'all', staffId: '' } }],
    ['answers of a form', { body: { formData: { staffId: 'south-1' } } }],
  ])('lets %s through', async (_what, req) => {
    expect(await send(req, limited, 'booking')).toBe(1);
  });

  it('refuses a filter in place of text', async () => {
    await expect(send({ body: { locationId: { not: 'x' } } })).rejects.toThrow(
      'locationId must be text.',
    );
  });

  it('reaches nothing with an empty choice of branches', async () => {
    const nowhere = {
      ...limited,
      branchScope: { ...limited.branchScope, locationIds: [] },
    };
    await expect(
      send({ query: { locationId: NORTH } }, nowhere),
    ).rejects.toThrow();
  });

  it('leaves owners and public routes alone', async () => {
    const req = { params: { id: 'south-1' } };
    expect(await send(req, { role: 'OWNER', tenantId: 't' }, 'booking')).toBe(
      1,
    );
    expect(await send(req, {}, 'booking')).toBe(1);
  });
});
