import { JwtStrategy } from '../jwt.strategy';

describe('JwtStrategy desk-token grants', () => {
  const staff = {
    id: 'staff-1',
    tenantId: 't1',
    userId: 'user-1',
    deskToken: 'desk-secret',
    locationId: null,
    email: null,
    services: [],
  };
  const payload = {
    isDeskToken: true,
    staffId: 'staff-1',
    deskToken: 'desk-secret',
  };

  const build = (linkedUser: any) => {
    const prisma: any = {
      staff: { findUnique: jest.fn().mockResolvedValue(staff) },
      user: {
        findUnique: jest.fn().mockResolvedValue(linkedUser),
        findFirst: jest.fn().mockResolvedValue(linkedUser),
      },
    };
    const config: any = { get: () => 'x'.repeat(32) };
    const redis: any = { client: { get: jest.fn().mockResolvedValue(null) } };
    return new JwtStrategy(config, redis, prisma);
  };

  it('grants only advance/skip when the linked user has no extra grants', async () => {
    const user = await build({ tenantId: 't1', allowedPages: [] }).validate(
      payload,
    );
    expect(user.allowedPages).toEqual([
      'my-desk',
      'service-desk',
      'flow:advance',
      'flow:skip',
    ]);
  });

  it('carries over revert/redeem/payments:record only when granted to the linked user', async () => {
    const user = await build({
      tenantId: 't1',
      allowedPages: ['payments:record', 'flow:redeem', 'settings-team'],
    }).validate(payload);
    expect(user.allowedPages).toEqual(
      expect.arrayContaining(['payments:record', 'flow:redeem']),
    );
    expect(user.allowedPages).not.toContain('settings-team');
    expect(user.allowedPages).not.toContain('flow:revert');
  });

  it('ignores grants from a linked user in another tenant', async () => {
    const user = await build({
      tenantId: 'other',
      allowedPages: ['payments:record'],
    }).validate(payload);
    expect(user.allowedPages).not.toContain('payments:record');
  });
});
