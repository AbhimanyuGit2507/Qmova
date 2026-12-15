import { TenantController } from '../tenant.controller';

describe('GET /tenant/me', () => {
  it('never returns the Meta access token', async () => {
    const tenantService = {
      getTenantById: jest.fn().mockResolvedValue({
        id: 't1',
        name: 'Clinic',
        metaCloudToken: 'enc:secret',
        metaCloudPhoneNumberId: '123',
      }),
    };
    const controller = new TenantController(tenantService as any, {} as any);
    const res: any = await controller.getMyTenant({
      user: { tenantId: 't1' },
    } as any);
    expect(res).not.toHaveProperty('metaCloudToken');
    expect(res.metaCloudPhoneNumberId).toBe('123');
    expect(tenantService.getTenantById).toHaveBeenCalledWith('t1');
  });
});
