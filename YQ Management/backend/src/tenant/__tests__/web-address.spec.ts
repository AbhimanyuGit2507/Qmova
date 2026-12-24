import { claimWebName, toWebName } from '../web-address';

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
});
