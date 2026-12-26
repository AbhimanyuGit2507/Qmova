import { fromZonedTime } from 'date-fns-tz';
import { claimPlaces } from '../line-open';
import { lineOutlooks } from '../line-outlook';

const TZ = 'Africa/Johannesburg';
const now = fromZonedTime('2026-12-14T16:00:00', TZ);

const service = {
  id: 's1',
  expectedDuration: 15,
  concurrentSlots: 1,
  useLocationHours: true,
};
const queue = (more: object = {}) => ({
  id: 'q1',
  name: 'General',
  status: 'ACTIVE',
  maxCapacity: null,
  location: {
    timezone: TZ,
    smartRules: null,
    businessHours: { monday: [{ start: '08:00', end: '17:00' }] },
  },
  services: [service],
  ...more,
});
const db = (waiting: number, team = 1) => {
  const people = Array.from({ length: waiting }, (_, i) => ({
    id: `v${i}`,
    queueId: 'q1',
    currentState: 'WAITING',
    createdAt: new Date(now.getTime() - 60_000 * (waiting - i)),
    serviceId: 's1',
    service: { expectedDuration: 15 },
    visitSteps: [],
  }));
  return {
    visit: {
      findMany: jest.fn(({ where }: any) =>
        Promise.resolve(where.currentState === 'COMPLETED' ? [] : people),
      ),
    },
    staff: {
      findMany: jest
        .fn()
        .mockResolvedValue(
          Array.from({ length: team }, () => ({ skills: [], services: [] })),
        ),
    },
  } as any;
};

describe('what the team is told about a line', () => {
  beforeAll(() => {
    jest.useFakeTimers({ now });
  });
  afterAll(() => jest.useRealTimers());

  it('says nothing about a line that ends in time', async () => {
    const [line] = await lineOutlooks(db(3), [queue()], now);
    expect(line).toMatchObject({ waiting: 3, late: 0, warning: null });
    expect(line.stopped).toBe(false);
    expect(line.services).toEqual([{ id: 's1', warning: null }]);
  });

  it('names how many will not be helped before closing', async () => {
    // One hour left, 15 minutes each: the 5th and 6th are too late.
    const [line] = await lineOutlooks(db(6), [queue()], now);
    expect(line.late).toBe(2);
    expect(line.warning).toBe(
      '6 waiting, about 1 hr 30 min. You close at 17:00, so the last 2 may not be helped today.',
    );
    expect(line.stopped).toBe(true);
  });

  it('counts the whole team, also before anybody is being helped', async () => {
    // Three people: 6 waiting are two rounds of 15 minutes.
    const [line] = await lineOutlooks(db(6, 3), [queue()], now);
    expect(line).toMatchObject({ late: 0, warning: null, stopped: false });
    expect((await lineOutlooks(db(12, 3), [queue()], now))[0].stopped).toBe(
      true,
    );
  });

  it('warns the same when the branch lets customers keep joining', async () => {
    const open = queue();
    const location = {
      ...open.location,
      smartRules: { stopWalkInsPastClosing: false },
    };
    const [line] = await lineOutlooks(db(6), [{ ...open, location }], now);
    expect(line.late).toBe(2);
    expect(line.stopped).toBe(false);
  });

  it('says when a line is full, and when it is paused', async () => {
    const [full] = await lineOutlooks(db(3), [queue({ maxCapacity: 3 })], now);
    expect(full.warning).toBe('This line is full: 3 of 3.');
    expect(full.stopped).toBe(true);
    const [paused] = await lineOutlooks(
      db(0),
      [queue({ status: 'PAUSED' })],
      now,
    );
    expect(paused.services[0].warning).toBe('This line is paused.');
  });

  it('takes a line without services or hours as it is', async () => {
    const [bare] = await lineOutlooks(db(9), [queue({ services: [] })], now);
    expect(bare).toMatchObject({ late: 0, warning: null, stopped: false });
    const [noHours] = await lineOutlooks(
      db(99),
      [queue({ location: { timezone: TZ, businessHours: null } })],
      now,
    );
    expect(noHours.warning).toBeNull();
  });
});

describe('the last places of a line with a limit', () => {
  const tx = (maxCapacity: number | null, inLine: number) =>
    ({
      $queryRaw: jest.fn().mockResolvedValue([{ maxCapacity }]),
      visit: { count: jest.fn().mockResolvedValue(inLine) },
    }) as any;

  it('go to as many people as there are places', async () => {
    await expect(claimPlaces(tx(5, 4), ['q1'])).resolves.toBeUndefined();
    await expect(claimPlaces(tx(5, 5), ['q1'])).rejects.toThrow(/full/);
    await expect(claimPlaces(tx(5, 4), ['q1', 'q1'])).rejects.toThrow(/full/);
    await expect(claimPlaces(tx(null, 99), ['q1'])).resolves.toBeUndefined();
  });
});
