import { AuthService } from '../auth.service';

describe('Google sign-in for an account with no name', () => {
  const run = async (name: string | null) => {
    const user = { id: 'u1', email: 'a@b.co', googleId: 'g1', name };
    const update = jest.fn().mockResolvedValue({ ...user, name: 'Ada' });
    const svc = new AuthService(
      { findOneByEmail: jest.fn().mockResolvedValue(user) } as any,
      {} as any,
      {} as any,
      { user: { update } } as any,
      {} as any,
    );
    jest
      .spyOn(svc as any, 'assertPasswordLoginAllowed')
      .mockResolvedValue(undefined);
    jest.spyOn(svc, 'login').mockResolvedValue({} as any);
    await svc.validateOAuthLogin('a@b.co', 'g1', 'Ada', 'login');
    return update;
  };

  it('takes the name Google sends', async () => {
    expect(await run(null)).toHaveBeenCalledWith({
      where: { id: 'u1' },
      data: { name: 'Ada' },
    });
  });

  it('never overwrites a name', async () => {
    expect(await run('Chosen')).not.toHaveBeenCalled();
  });
});
