import {
  createGracefulShutdown,
  isDraining,
  resetDrainingForTests,
} from '../graceful-shutdown';

describe('createGracefulShutdown', () => {
  beforeEach(() => resetDrainingForTests());

  it('marks draining, waits the drain window, then closes and exits 0', async () => {
    const order: string[] = [];
    const shutdown = createGracefulShutdown({
      app: {
        close: async () => {
          order.push(`close(draining=${isDraining()})`);
        },
      },
      drainMs: 5000,
      forceExitMs: 20000,
      exit: (c) => order.push(`exit:${c}`),
      sleep: async (ms) => {
        order.push(`sleep:${ms}:draining=${isDraining()}`);
      },
    });
    await shutdown('SIGTERM');
    expect(order).toEqual([
      'sleep:5000:draining=true',
      'close(draining=true)',
      'exit:0',
    ]);
  });

  it('ignores repeated signals', async () => {
    const close = jest.fn(async () => undefined);
    const exit = jest.fn();
    const shutdown = createGracefulShutdown({
      app: { close },
      drainMs: 0,
      forceExitMs: 1000,
      exit,
      sleep: async () => undefined,
    });
    await Promise.all([shutdown('SIGTERM'), shutdown('SIGINT')]);
    expect(close).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it('exits 1 when close throws', async () => {
    const exit = jest.fn();
    const shutdown = createGracefulShutdown({
      app: { close: async () => Promise.reject(new Error('boom')) },
      drainMs: 0,
      forceExitMs: 1000,
      exit,
      sleep: async () => undefined,
    });
    await shutdown('SIGTERM');
    expect(exit).toHaveBeenCalledWith(1);
  });

  it('forces exit 1 when close hangs past forceExitMs', async () => {
    const exit = jest.fn();
    const shutdown = createGracefulShutdown({
      app: { close: () => new Promise<void>(() => undefined) },
      drainMs: 0,
      forceExitMs: 20,
      exit,
      sleep: async () => undefined,
    });
    await shutdown('SIGTERM');
    expect(exit).toHaveBeenCalledWith(1);
  });
});
