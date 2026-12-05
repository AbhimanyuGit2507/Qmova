import { withRlsBypass, withTenant } from '../with-tenant';

const makePrisma = () => {
  const queries: { sql: string; values: unknown[] }[] = [];
  const tx = {
    $queryRaw: jest.fn(
      (strings: TemplateStringsArray, ...values: unknown[]) => {
        queries.push({ sql: strings.join('?'), values });
        return Promise.resolve([{}]);
      },
    ),
    marker: 'tx',
  };
  const prisma = {
    $transaction: jest.fn((fn: (t: typeof tx) => Promise<unknown>) => fn(tx)),
  };
  return { prisma: prisma as any, tx, queries };
};

describe('withTenant', () => {
  it('sets the transaction-local tenant setting before running fn, with the tx client', async () => {
    const { prisma, tx, queries } = makePrisma();
    const result = await withTenant(prisma, 'tenant-1', async (t) => {
      expect((t as any).marker).toBe('tx');
      // the setting must already have been issued when fn runs
      expect(queries).toHaveLength(1);
      return 42;
    });
    expect(result).toBe(42);
    expect(queries[0].sql).toContain("set_config('app.tenant_id', ?, true)");
    expect(queries[0].values).toEqual(['tenant-1']);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    expect(prisma.$transaction).toHaveBeenCalledWith(
      expect.any(Function),
      expect.objectContaining({ maxWait: 5000, timeout: 10000 }),
    );
  });

  it('refuses an empty tenant id instead of running unprotected', async () => {
    const { prisma } = makePrisma();
    for (const bad of ['', '   ', undefined as any, null as any]) {
      await expect(withTenant(prisma, bad, async () => 1)).rejects.toThrow(
        /non-empty tenantId/,
      );
    }
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('propagates errors from fn', async () => {
    const { prisma } = makePrisma();
    await expect(
      withTenant(prisma, 't', async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
  });
});

describe('withRlsBypass', () => {
  it('sets the bypass flag locally', async () => {
    const { prisma, queries } = makePrisma();
    await withRlsBypass(prisma, async () => 'ok');
    expect(queries[0].sql).toContain(
      "set_config('app.bypass_rls', 'on', true)",
    );
  });
});
