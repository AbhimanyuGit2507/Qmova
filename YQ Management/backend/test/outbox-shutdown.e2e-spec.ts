/**
 * A closed app must leave the outbox alone. Its queues are closed, so every
 * event it still took would fail, and three quick failures lose the event for
 * the app that is running.
 */
import { randomUUID } from 'crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { RedisService } from '../src/redis/redis.service';

const url = process.env.CONCURRENCY_DATABASE_URL;
const maybe = url ? describe : describe.skip;
const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

maybe('outbox after shutdown (real DB and Redis)', () => {
  let app: INestApplication | undefined;
  let db: PrismaService;
  const ids = [randomUUID(), randomUUID(), randomUUID()];

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    db = new PrismaService();
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    await app.init();
  }, 120_000);

  afterAll(async () => {
    await app?.close();
    await db.outboxEvent.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  });

  it('does not touch events written after the app closed', async () => {
    // Events left by earlier suites keep the processor busy, and it ignores
    // wake-ups while it works.
    const backlog = { status: 'PENDING', nextAttemptAt: null };
    while ((await db.outboxEvent.count({ where: backlog })) > 0) {
      await sleep(100);
    }

    // As a busy shop does: every booking wakes the processor. Publishing returns
    // how many listeners got it, so this also waits for the subscription.
    const { client } = app!.get(RedisService);
    for (let woken = 0; woken < 15;) {
      if (client.status === 'ready') {
        woken += await client.publish('outbox_events', 'WAKE_UP');
      }
      await sleep(50);
    }
    await app!.close();
    app = undefined;

    await db.outboxEvent.createMany({
      data: ids.map((id) => ({
        id,
        type: 'VISIT_CREATED',
        payload: { tenantId: randomUUID() },
      })),
    });
    await sleep(1500);

    const rows = await db.outboxEvent.findMany({ where: { id: { in: ids } } });
    expect(rows.map(({ status, error }) => ({ status, error }))).toEqual(
      ids.map(() => ({ status: 'PENDING', error: null })),
    );
  }, 30_000);
});
