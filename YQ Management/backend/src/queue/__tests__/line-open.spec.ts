import { whyLinesClosed } from '../line-open';

const now = new Date('2026-12-24T10:00:00Z');
const line = {
  id: 'q1',
  tenantId: 't1',
  locationId: 'l1',
  status: 'ACTIVE',
  maxCapacity: null as number | null,
  location: { timezone: 'Africa/Johannesburg' },
};
const pause = {
  tenantId: 't1',
  locationId: 'l1' as string | null,
  queueId: null as string | null,
  endTime: new Date('2026-12-24T10:30:00Z'),
};

const why = async (
  over: Partial<typeof line>,
  breaks: object[] = [],
  waiting = 0,
) => {
  const db = {
    queue: { findMany: jest.fn().mockResolvedValue([{ ...line, ...over }]) },
    blockOff: { findMany: jest.fn().mockResolvedValue(breaks) },
    visit: {
      groupBy: jest
        .fn()
        .mockResolvedValue([{ queueId: 'q1', _count: { _all: waiting } }]),
    },
  };
  return (await whyLinesClosed(db as never, ['q1'], now)).get('q1');
};

describe('why nobody can join a line', () => {
  it('is open without a limit or a break', async () => {
    expect(await why({}, [], 500)).toBeNull();
  });

  it('is closed or paused', async () => {
    expect(await why({ status: 'CLOSED' })).toMatch(/closed/);
    expect(await why({ status: 'PAUSED' })).toMatch(/paused/);
    expect(await why({ status: 'PAUSED_FOR_EMERGENCY' })).toMatch(/paused/);
  });

  it('says when the break is over, on the clock of the branch', async () => {
    const until = 'This line is on a break until 12:30.';
    expect(await why({}, [{ ...pause, queueId: 'q1' }])).toBe(until);
    expect(await why({}, [pause])).toBe(until);
    expect(await why({}, [{ ...pause, locationId: null }])).toBe(until);
  });

  it('leaves the breaks of other lines and branches alone', async () => {
    expect(await why({}, [{ ...pause, queueId: 'q2' }])).toBeNull();
    expect(await why({}, [{ ...pause, locationId: 'l2' }])).toBeNull();
    expect(await why({}, [{ ...pause, tenantId: 't2' }])).toBeNull();
  });

  it('is full at its limit, not before', async () => {
    expect(await why({ maxCapacity: 3 }, [], 2)).toBeNull();
    expect(await why({ maxCapacity: 3 }, [], 3)).toMatch(/full/);
  });
});
