import { EventEmitter } from 'events';
import { OutboxProcessorService } from './outbox-processor.service';

type Row = {
  id: string;
  type: string;
  status: string;
  payload: Record<string, unknown>;
  createdAt: Date;
  error?: string;
  nextAttemptAt: Date | null;
};
type Where = {
  id?: string;
  status?: string;
  OR?: { nextAttemptAt: null | { lte: Date } }[];
};

const matches = (row: Row, where: Where) =>
  (where.id === undefined || row.id === where.id) &&
  (where.status === undefined || row.status === where.status) &&
  (where.OR === undefined ||
    where.OR.some(({ nextAttemptAt }) =>
      nextAttemptAt === null
        ? row.nextAttemptAt === null
        : row.nextAttemptAt !== null && row.nextAttemptAt <= nextAttemptAt.lte,
    ));

/** The outbox table in memory, plus queues the test can hold up or break. */
function setup(eventCount: number) {
  const rows: Row[] = Array.from({ length: eventCount }, (_, i) => ({
    id: `e${i + 1}`,
    type: 'VISIT_CREATED',
    status: 'PENDING',
    payload: { tenantId: 't1' },
    createdAt: new Date(i),
    nextAttemptAt: null,
  }));
  const findMany = jest.fn(({ where }: { where: Where }) =>
    Promise.resolve(
      rows.filter((r) => matches(r, where)).map((r) => ({ ...r })),
    ),
  );
  const outboxEvent = {
    findMany,
    updateMany: ({ where, data }: { where: Where; data: Partial<Row> }) => {
      const hit = rows.filter((r) => matches(r, where));
      hit.forEach((r) => Object.assign(r, data));
      return Promise.resolve({ count: hit.length });
    },
    update: ({ where, data }: { where: Where; data: Partial<Row> }) => {
      rows
        .filter((r) => matches(r, where))
        .forEach((r) => Object.assign(r, data));
      return Promise.resolve({});
    },
  };
  const tx = { $queryRaw: () => Promise.resolve([]), outboxEvent };
  const prisma = {
    $transaction: (fn: (client: typeof tx) => Promise<unknown>) => fn(tx),
  };
  const subscriber = Object.assign(new EventEmitter(), {
    status: 'ready',
    subscribe: jest.fn(),
  });
  const send = jest.fn<Promise<void>, []>().mockResolvedValue(undefined);
  const service = new OutboxProcessorService(
    prisma as any,
    { subscriber, publishVisitUpdate: jest.fn() } as any,
    {} as any,
    { broadcastTenantUpdate: jest.fn() } as any,
    {} as any,
    { add: send } as any,
    { add: jest.fn().mockResolvedValue(undefined) } as any,
  );
  (service as any).logger = {
    log: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  };
  const wakeUp = async () => {
    subscriber.emit('message', 'outbox_events', 'WAKE_UP');
    await jest.advanceTimersByTimeAsync(0);
  };
  const start = async () => {
    service.onModuleInit();
    await jest.advanceTimersByTimeAsync(0);
  };
  return { service, rows, findMany, send, wakeUp, start };
}

describe('OutboxProcessorService polling', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('keeps one poll cycle however often it is woken', async () => {
    const { findMany, wakeUp, start, service } = setup(0);
    await start();
    for (let i = 0; i < 5; i++) await wakeUp();
    findMany.mockClear();
    await jest.advanceTimersByTimeAsync(1000);
    expect(findMany).toHaveBeenCalledTimes(1);
    await service.onModuleDestroy();
  });

  it('never polls again once stopped, even after many wake-ups', async () => {
    const { service, findMany, wakeUp, start } = setup(0);
    await start();
    for (let i = 0; i < 5; i++) await wakeUp();
    await service.onModuleDestroy();
    findMany.mockClear();
    await wakeUp();
    await jest.advanceTimersByTimeAsync(5000);
    expect(findMany).not.toHaveBeenCalled();
  });
});

describe('OutboxProcessorService shutdown', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('finishes the event in hand, waits for it, and leaves the rest', async () => {
    const { service, rows, send, start } = setup(3);
    let finishSend = () => {};
    send.mockReturnValueOnce(new Promise<void>((done) => (finishSend = done)));
    await start();

    let closed = false;
    const closing = Promise.resolve(service.onModuleDestroy()).then(
      () => (closed = true),
    );
    await jest.advanceTimersByTimeAsync(100);
    expect(closed).toBe(false);

    finishSend();
    await closing;
    expect(rows.map((r) => r.status)).toEqual([
      'COMPLETED',
      'PENDING',
      'PENDING',
    ]);
    await jest.advanceTimersByTimeAsync(5000);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('stops waiting for a send that hangs, and does not count it as a try', async () => {
    const { service, rows, send, start } = setup(1);
    let breakSend = (_: Error) => {};
    send.mockReturnValueOnce(
      new Promise<void>((_, fail) => (breakSend = fail)),
    );
    await start();

    let closed = false;
    void Promise.resolve(service.onModuleDestroy()).then(() => (closed = true));
    await jest.advanceTimersByTimeAsync(4000);
    expect(closed).toBe(false);
    await jest.advanceTimersByTimeAsync(2000);
    expect(closed).toBe(true);

    // The queues now close under the send that is still waiting.
    breakSend(new Error('Connection is closed.'));
    await jest.advanceTimersByTimeAsync(0);
    expect(rows[0]).toMatchObject({ status: 'PENDING', nextAttemptAt: null });
    expect(rows[0].payload._attempts ?? 0).toBe(0);
  });
});

describe('OutboxProcessorService retries', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('survives an outage of a few seconds, however often it is woken', async () => {
    const { service, rows, send, wakeUp, start } = setup(1);
    send.mockRejectedValue(new Error('Connection is closed.'));
    await start();
    for (let i = 0; i < 40; i++) {
      await wakeUp();
      await jest.advanceTimersByTimeAsync(100);
    }
    expect(send).toHaveBeenCalledTimes(1);
    expect(rows[0].status).toBe('PENDING');

    send.mockResolvedValue(undefined);
    await jest.advanceTimersByTimeAsync(3000);
    expect(rows[0].status).toBe('COMPLETED');
    await service.onModuleDestroy();
  });

  it('gives up after three spaced attempts', async () => {
    const { service, rows, send, start } = setup(1);
    send.mockRejectedValue(new Error('Connection is closed.'));
    await start();
    await jest.advanceTimersByTimeAsync(30_000);
    expect(send).toHaveBeenCalledTimes(2);
    expect(rows[0].status).toBe('PENDING');
    await jest.advanceTimersByTimeAsync(60_000);
    expect(send).toHaveBeenCalledTimes(3);
    expect(rows[0]).toMatchObject({
      status: 'FAILED',
      error: 'Connection is closed.',
    });
    await service.onModuleDestroy();
  });

  it('a waiting event does not hold up new ones', async () => {
    const { service, rows, send, wakeUp, start } = setup(1);
    send.mockRejectedValueOnce(new Error('Connection is closed.'));
    await start();
    rows.push({ ...rows[0], id: 'new', payload: {}, nextAttemptAt: null });
    await wakeUp();
    expect(rows.map((r) => r.status)).toEqual(['PENDING', 'COMPLETED']);
    await service.onModuleDestroy();
  });

  it('a slow business does not hold up another, and keeps its own order', async () => {
    const { service, rows, send, start } = setup(3);
    rows[2].payload = { tenantId: 't2' };
    let finish = () => {};
    send.mockReturnValueOnce(new Promise<void>((done) => (finish = done)));
    await start();
    expect(rows.map((r) => r.status)).toEqual([
      'PROCESSING',
      'PENDING',
      'COMPLETED',
    ]);
    finish();
    await jest.advanceTimersByTimeAsync(0);
    expect(rows[1].status).toBe('COMPLETED');
    await service.onModuleDestroy();
  });

  it("notes until when a taken event is somebody's", async () => {
    const { service, rows, send, start } = setup(1);
    send.mockReturnValueOnce(new Promise<void>(() => {}));
    await start();
    expect(rows[0].status).toBe('PROCESSING');
    expect(rows[0].nextAttemptAt!.getTime()).toBe(Date.now() + 5 * 60_000);
    void service.onModuleDestroy();
  });
});
