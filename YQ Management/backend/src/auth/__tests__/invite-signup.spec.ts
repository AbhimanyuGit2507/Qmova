import { AuthService } from '../auth.service';

function make(counts: Partial<Record<string, number>> = {}, over: any = {}) {
  const zero = {
    users: 0,
    locations: 0,
    services: 0,
    visits: 0,
    customers: 0,
    bookingPayments: 0,
    queues: 0,
    staffMembers: 0,
  };
  const del = jest.fn().mockResolvedValue({});
  const prisma: any = {
    tenant: {
      findUnique: jest.fn().mockResolvedValue({
        name: 'My Company',
        subdomain: 'tenant-123',
        _count: { ...zero, ...counts },
        ...over,
      }),
      delete: del,
    },
  };
  const svc = new AuthService(
    {} as any,
    {} as any,
    {} as any,
    prisma,
    {} as any,
  );
  return { svc, del };
}

describe('deletePristineTenant', () => {
  it('deletes the untouched signup tenant', async () => {
    const { svc, del } = make();
    await expect(svc.deletePristineTenant('t')).resolves.toBe(true);
    expect(del).toHaveBeenCalledWith({ where: { id: 't' } });
  });
  it.each([
    [{ users: 1 }, {}],
    [{ locations: 1 }, {}],
    [{ visits: 2 }, {}],
    [{ bookingPayments: 1 }, {}],
    [{}, { name: 'Acme Clinic' }],
    [{}, { subdomain: 'acme' }],
  ])(
    'keeps a tenant that was used or renamed (%j %j)',
    async (counts, over) => {
      const { svc, del } = make(counts, over);
      await expect(svc.deletePristineTenant('t')).resolves.toBe(false);
      expect(del).not.toHaveBeenCalled();
    },
  );
  it('never throws', async () => {
    const { svc, del } = make();
    del.mockRejectedValue(new Error('fk'));
    await expect(svc.deletePristineTenant('t')).resolves.toBe(false);
  });
});
