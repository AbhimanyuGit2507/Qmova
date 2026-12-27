import { TenantController } from '../tenant.controller';

describe('GET /tenant/me', () => {
  it('never returns credential columns', async () => {
    const tenantService = {
      getTenantById: jest.fn().mockResolvedValue({
        id: 't1',
        name: 'Clinic',
        metaCloudToken: 'enc:secret',
        aiConfig: { geminiKey: 'enc:key' },
        customPortalDomainToken: 'dns-proof',
        metaCloudPhoneNumberId: '123',
        locations: [],
        services: [],
        queues: [],
      }),
    };
    const controller = new TenantController(
      tenantService as any,
      {} as any,
      {} as any,
    );
    const res: any = await controller.getMyTenant({
      user: { tenantId: 't1' },
    } as any);
    expect(res).not.toHaveProperty('metaCloudToken');
    expect(res).not.toHaveProperty('aiConfig');
    expect(res).not.toHaveProperty('customPortalDomainToken');
    expect(res.metaCloudPhoneNumberId).toBe('123');
    expect(tenantService.getTenantById).toHaveBeenCalledWith('t1');
  });

  it('names only the branches somebody works at, and what they offer', async () => {
    const at = (id: string, locationId: string | null) => ({ id, locationId });
    const tenantService = {
      getTenantById: jest.fn().mockResolvedValue({
        id: 't1',
        locations: [{ id: 'north' }, { id: 'south' }],
        services: [at('a', 'north'), at('b', 'south'), at('c', null)],
        queues: [at('q1', 'north'), at('q2', 'south')],
      }),
    };
    const controller = new TenantController(
      tenantService as any,
      {} as any,
      {} as any,
    );
    const ids = (list: { id: string }[]) => list.map(({ id }) => id);
    const see = async (user: object) => {
      const got: any = await controller.getMyTenant({
        user: { tenantId: 't1', ...user },
      } as any);
      return [ids(got.locations), ids(got.services), ids(got.queues)];
    };

    expect(await see({ role: 'STAFF', allowedLocationIds: ['north'] })).toEqual(
      [['north'], ['a', 'c'], ['q1']],
    );
    expect(await see({ role: 'OWNER' })).toEqual([
      ['north', 'south'],
      ['a', 'b', 'c'],
      ['q1', 'q2'],
    ]);
  });
});
