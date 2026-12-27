import { claimWebName, suggestWebName, toWebName } from '../web-address';

const db = (owner?: string) =>
  ({
    tenant: { findFirst: async () => (owner ? { id: owner } : null) },
  }) as any;

describe('the web address of a business', () => {
  it('makes a name out of what people type', () => {
    expect(toWebName("  Joe's Garage & Sons! ")).toBe('joe-s-garage-sons');
  });

  it('takes a free name, or the one the business already has', async () => {
    expect(await claimWebName(db(), 'Sunrise', 't1')).toBe('sunrise');
    expect(await claimWebName(db('t1'), 'sunrise', 't1')).toBe('sunrise');
  });

  it.each([
    ['one that is taken', db('t2'), 'sunrise'],
    ['one that Qmova uses', db(), 'API'],
    ['an empty one', db(), '!!!'],
  ])('refuses %s', async (_what, prisma, name) => {
    await expect(claimWebName(prisma, name, 't1')).rejects.toThrow(
      'not available',
    );
  });

  it('offers the second shop with the same name an address of its own', async () => {
    const taken = (...names: string[]) =>
      ({
        tenant: {
          findMany: async () => names.map((subdomain) => ({ subdomain })),
        },
      }) as any;
    expect(await suggestWebName(taken(), 'corner-hardware')).toBe(
      'corner-hardware-2',
    );
    expect(
      await suggestWebName(
        taken('Corner-Hardware-2', 'corner-hardware-3'),
        'corner-hardware',
      ),
    ).toBe('corner-hardware-4');
    const long = await suggestWebName(taken(), 'a'.repeat(63));
    expect(long!.length).toBeLessThanOrEqual(63);
    expect(await suggestWebName(taken(), '')).toBeNull();
  });
});
