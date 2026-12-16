import { branchCodes, ticketNumber } from './display-id';

const redis = () => {
  const counters = new Map<string, number>();
  return {
    incr: jest.fn(async (k: string) => {
      counters.set(k, (counters.get(k) ?? 0) + 1);
      return counters.get(k)!;
    }),
    expire: jest.fn(),
    sadd: jest.fn().mockResolvedValue(1),
  };
};

const db = (locations: string[], otherPrefixes: unknown[] = [{}]) => ({
  location: {
    findMany: jest
      .fn()
      .mockResolvedValue(locations.map((name, i) => ({ id: `l${i}`, name }))),
  },
  queue: {
    findMany: jest
      .fn()
      .mockResolvedValue(
        otherPrefixes.map((tokenDisplayConfig) => ({ tokenDisplayConfig })),
      ),
  },
});

const issue = (d: any, config?: unknown) =>
  ticketNumber(d, redis() as any, {
    tenantId: 't',
    locationId: 'l1',
    timezone: 'UTC',
    config,
  });

describe('ticket display numbers', () => {
  it('leaves a single-branch business unchanged', async () => {
    await expect(issue(db(['Main']))).resolves.toBe('Q001');
  });

  it('adds a branch code when another branch uses the same prefix', async () => {
    await expect(issue(db(['Sandton City', 'Rosebank']))).resolves.toBe(
      'ROS-Q001',
    );
  });

  it('keeps a prefix the owner made unique to this branch', async () => {
    await expect(
      issue(db(['Sandton City', 'Rosebank']), { prefix: 'R' }),
    ).resolves.toBe('R001');
  });

  it('issues a random four-digit number when the line asks for it', async () => {
    await expect(issue(db(['Main']), { format: 'RANDOM' })).resolves.toMatch(
      /^Q\d{4}$/,
    );
  });

  it('gives every branch a different code', () => {
    const codes = branchCodes([
      { id: '1', name: 'Downtown North' },
      { id: '2', name: 'Durban North' },
      { id: '3', name: 'Central' },
      { id: '4', name: 'Centurion' },
      { id: '5', name: '東京' },
    ]);
    expect([...codes.values()]).toEqual(['DN', 'DN2', 'CEN', 'CEN2', 'B']);
  });
});
