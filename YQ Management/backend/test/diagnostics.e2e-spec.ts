/** The read-only support pages through the whole app on a real database. */
import { randomUUID } from 'crypto';
import type { Server } from 'http';
import request from 'supertest';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { queuesReady } from './support/queues-ready';

const url = process.env.CONCURRENCY_DATABASE_URL;
const maybe = url ? describe : describe.skip;

maybe('diagnostics pages (real DB)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const token = randomUUID() + randomUUID();
  const type = `DIAG_${randomUUID().slice(0, 8)}`;
  const get = (path: string, bearer = token) =>
    request(app.getHttpServer() as Server)
      .get(path)
      .set('Authorization', `Bearer ${bearer}`);

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DIAGNOSTICS_TOKEN = token;
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    // As in main.ts.
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );
    await app.init();
    prisma = app.get(PrismaService);
  }, 120_000);

  afterAll(async () => {
    delete process.env.DIAGNOSTICS_TOKEN;
    await prisma.outboxEvent.deleteMany({ where: { type } });
    await queuesReady(app);
    await app.close();
  });

  it.each(['/health/logs', '/health/outbox'])(
    'keeps %s closed without the token',
    async (path) => {
      await get(path, 'wrong').expect(401);
      delete process.env.DIAGNOSTICS_TOKEN;
      await get(path).expect(404);
      process.env.DIAGNOSTICS_TOKEN = token;
    },
  );

  it('groups failed events by day and reason, without payloads', async () => {
    const row = {
      type,
      status: 'FAILED',
      payload: { customerName: 'Ada Example' },
      createdAt: new Date('2026-01-02T10:00:00Z'),
    };
    await prisma.outboxEvent.createMany({
      data: [
        { ...row, error: 'Connection is closed.' },
        { ...row, error: 'Connection is closed.' },
        { ...row, error: 'No reply from +27821234567' },
      ],
    });
    const { body, text } = await get('/health/outbox').expect(200);
    const { failed } = body as { failed: { type: string }[] };
    expect(failed.filter((f) => f.type === type)).toEqual([
      { day: '2026-01-02', type, error: 'Connection is closed.', count: 2 },
      { day: '2026-01-02', type, error: 'No reply from [number]', count: 1 },
    ]);
    expect(text).not.toContain('Ada');
  });

  it('answers with log lines and refuses bad filters', async () => {
    const res = await get('/health/logs?level=error&limit=5').expect(200);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(Array.isArray((res.body as { lines: unknown }).lines)).toBe(true);
    await get('/health/logs?since=2026-01-01T00:00:00Z').expect(200);
    await get('/health/logs?limit=100000').expect(400);
    await get('/health/logs?level=everything').expect(400);
  });
});
