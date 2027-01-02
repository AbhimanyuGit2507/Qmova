import { SubscriptionCron } from '../../subscription/subscription.cron';
import { WhatsappService } from '../../whatsapp/whatsapp.service';

/** Both wait a few seconds after the start. Closed before that: leave it. */
describe('checks that run shortly after the start', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const cases = () => {
    const run = jest.fn().mockResolvedValue(undefined);
    const logger = { log: jest.fn(), error: jest.fn() };
    const trials = Object.assign(Object.create(SubscriptionCron.prototype), {
      logger,
      expireTrials: run,
    }) as SubscriptionCron;
    const whatsapp = Object.assign(Object.create(WhatsappService.prototype), {
      logger,
      connection: { syncAllInstances: run },
    }) as WhatsappService;
    return { run, trials, whatsapp };
  };

  it.each(['trials', 'whatsapp'] as const)('%s: runs once', async (name) => {
    const { run, ...services } = cases();
    await services[name].onModuleInit();
    jest.advanceTimersByTime(6_000);
    expect(run).toHaveBeenCalledTimes(1);
  });

  it.each(['trials', 'whatsapp'] as const)(
    '%s: does not run once the app has closed',
    async (name) => {
      const { run, ...services } = cases();
      await services[name].onModuleInit();
      services[name].onModuleDestroy();
      jest.advanceTimersByTime(6_000);
      expect(run).not.toHaveBeenCalled();
    },
  );
});
