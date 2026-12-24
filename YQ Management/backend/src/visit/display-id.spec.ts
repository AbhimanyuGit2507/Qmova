import { branchCodes, movedTicketNumber, ticketNumber } from './display-id';

const redis = () => {
  const counters = new Map<string, number>();
  const count = jest.fn(async (k: string, by: number) => {
    counters.set(k, (counters.get(k) ?? 0) + by);
    return counters.get(k)!;
  });
  return {
    incr: (k: string) => count(k, 1),
    incrby: count,
    expire: jest.fn().mockResolvedValue(1),
    sadd: jest.fn().mockResolvedValue(1),
  };
};

const db = (
  locations: string[],
  otherPrefixes: unknown[] = [{}],
  given: string[] = [],
) => ({
  visit: {
    findMany: () => Promise.resolve(given.map((displayId) => ({ displayId }))),
  },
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

  describe('when Redis cannot be trusted', () => {
    const today = db(['Main'], [{}], ['Q001', 'Q007', 'QX9', null as never]);
    const line = { tenantId: 't', locationId: 'l1' };

    it('goes on after the last ticket when the counter was lost', async () => {
      const r = redis() as any;
      expect(await ticketNumber(today as any, r, line)).toBe('Q008');
      expect(await ticketNumber(today as any, r, line)).toBe('Q009');
    });

    it('still gives a number while Redis is away', async () => {
      const down = () => Promise.reject(new Error('down'));
      const r = { incr: down, incrby: down, expire: down, sadd: down } as any;
      expect(await ticketNumber(today as any, r, line)).toBe('Q008');
      expect(
        await ticketNumber(today as any, r, {
          ...line,
          config: { format: 'RANDOM' },
        }),
      ).toMatch(/^Q\d{4}$/);
    });
  });

  it('numbers a booking with the day it is for', async () => {
    const r = redis() as any;
    const line = { tenantId: 't', locationId: 'l1', timezone: 'UTC' };
    const day = new Date(Date.now() + 5 * 86_400_000);
    const number = (d?: Date) =>
      ticketNumber(db(['Main']) as any, r, { ...line, day: d });
    expect(await number()).toBe('Q001');
    expect(await number(day)).toBe('Q001');
    expect(await number(day)).toBe('Q002');
    // The counter is still there on the day itself.
    expect(r.expire.mock.calls[1][1]).toBeGreaterThan(5 * 86_400);
  });

  it('gives a new number only when the visit moves to another day', async () => {
    const d = db(['Main']) as any;
    d.queue.findUnique = jest.fn().mockResolvedValue({
      tokenDisplayConfig: { prefix: 'CUT' },
      location: { timezone: 'Africa/Johannesburg' },
    });
    const visit = {
      tenantId: 't',
      locationId: 'l1',
      queueId: 'q1',
      scheduledTime: new Date('2026-12-29T21:30:00Z'),
      createdAt: new Date('2026-12-24T08:00:00Z'),
    };
    const move = (to: string) =>
      movedTicketNumber(d, redis() as any, visit, new Date(to));
    // 23:30 on the 29th in Johannesburg, so 22:30 UTC is already the 30th.
    expect(await move('2026-12-29T08:00:00Z')).toBeUndefined();
    expect(await move('2026-12-29T22:30:00Z')).toBe('CUT001');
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
