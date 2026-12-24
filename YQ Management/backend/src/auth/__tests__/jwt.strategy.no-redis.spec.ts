import { JwtStrategy } from '../jwt.strategy';

const tokenOf = (jti: string) =>
  `h.${Buffer.from(JSON.stringify({ jti })).toString('base64url')}.s`;

const strategy = (user: unknown) =>
  new JwtStrategy(
    { get: () => 'x'.repeat(32) } as never,
    {
      client: {
        get: () => Promise.reject(new Error('down')),
        set: () => Promise.reject(new Error('down')),
      },
    } as never,
    {
      user: { findUnique: () => Promise.resolve(user) },
      userSession: {
        findMany: () => Promise.resolve([{ token: tokenOf('ended') }]),
      },
    } as never,
  );
const owner = { id: 'u1', role: 'OWNER', tenantId: 't1', memberships: [] };

describe('sign-in checks while Redis is away', () => {
  it('lets a signed-in person carry on', async () => {
    const user = await strategy(owner).validate({ sub: 'u1', jti: 'open' });
    expect(user.tenantId).toBe('t1');
  });

  it('still refuses a session that was ended', async () => {
    await expect(
      strategy(owner).validate({ sub: 'u1', jti: 'ended' }),
    ).rejects.toThrow('Session expired');
  });

  it('still refuses a removed account', async () => {
    await expect(
      strategy(null).validate({ sub: 'u1', jti: 'open' }),
    ).rejects.toThrow('User no longer exists');
  });
});
