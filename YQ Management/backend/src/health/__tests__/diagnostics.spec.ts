import type { ExecutionContext } from '@nestjs/common';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { DiagnosticsTokenGuard } from '../metrics-token.guard';
import { maskText } from '../mask-text';
import { readLog } from '../log-reader';

describe('maskText', () => {
  const visitToken = '18426887-e9e9-42f1-927f-2035c7d1f906';

  it.each([
    ['an email address', 'sent to ada.l+x@example.co.za ok', 'example.co.za'],
    ['a phone number', 'WhatsApp to +27 82 123 4567 failed', '4567'],
    ['a plain phone number', 'to 27821234567@s.whatsapp.net', '27821234567'],
    ['an IP address', 'from 102.65.12.200', '102.65'],
    ['a visit link', `GET /public-visit/${visitToken}/cancel`, visitToken],
    ['a login token', 'Bearer eyJhbGciOiJI.eyJzdWIiOiIx.c2ln', 'eyJ'],
    ['an API key', 'key qk_live_Ab3dEfGh1JkLmNoPqRsTuVwXyZ', 'Ab3dEf'],
    ['a long hex token', `reset ${'a1b2c3d4'.repeat(6)}`, 'a1b2c3d4'],
    ['a database password', 'postgresql://ci:hunter2@db:5432/x', 'hunter2'],
    ['a query string', 'GET /x?secret=abc&next=1', 'abc'],
    ['a named secret', 'password: hunter2', 'hunter2'],
    ['a named secret in JSON', '{"apiKey":"hunter2"}', 'hunter2'],
    ['a sign-in code', 'Your OTP is 482913', '482913'],
  ])('hides %s', (_, text, secret) => {
    expect(maskText(text)).not.toContain(secret);
  });

  it('keeps the start of an id, to match log lines with each other', () => {
    expect(maskText(`Failed to process outbox event ${visitToken}`)).toBe(
      'Failed to process outbox event 18426887…',
    );
  });

  it('leaves the parts that explain an error', () => {
    const text =
      'Error: Connection is closed.\n    at Queue.add (/app/dist/tasks/outbox-processor.service.js:214:25) P2028 2026-12-26 503';
    expect(maskText(text)).toBe(text);
  });
});

describe('readLog', () => {
  const dir = mkdtempSync(join(tmpdir(), 'log-reader-'));
  const file = join(dir, 'system.log');
  const line = (o: object) => JSON.stringify(o) + '\n';
  const at = (minute: number) => Date.UTC(2026, 11, 26, 12, minute);
  afterAll(() => rmSync(dir, { recursive: true }));

  beforeEach(() =>
    writeFileSync(
      file,
      line({ level: 30, time: at(0), context: 'Boot', msg: 'started' }) +
        line({
          level: 50,
          time: at(1),
          context: 'OutboxProcessorService',
          msg: 'Failed for ada@example.com',
          err: { message: 'x', stack: 'Error: call +27821234567' },
          evoRequest: { text: 'Dear Ada' },
          req: { remoteAddress: '10.0.0.1', headers: { cookie: 'c' } },
        }) +
        'not json\n' +
        line({ level: 40, time: at(2), context: 'RedisService', msg: 'slow' }),
    ),
  );

  it('returns warnings and errors, oldest first', async () => {
    const { lines } = await readLog(file, {});
    expect(lines.map((l) => [l.level, l.context])).toEqual([
      ['error', 'OutboxProcessorService'],
      ['warn', 'RedisService'],
    ]);
  });

  it('returns only known fields, masked', async () => {
    const { lines } = await readLog(file, { context: 'outbox' });
    expect(lines).toEqual([
      {
        time: '2026-12-26T12:01:00.000Z',
        level: 'error',
        context: 'OutboxProcessorService',
        message: 'Failed for [email]',
        stack: 'Error: call [number]',
      },
    ]);
  });

  it('filters by level, time and text, and keeps the newest', async () => {
    const all = await readLog(file, { level: 'info' });
    expect(all.lines).toHaveLength(3);
    const recent = await readLog(file, { since: new Date(at(2)) });
    expect(recent.lines.map((l) => l.message)).toEqual(['slow']);
    const text = await readLog(file, { contains: 'SLOW' });
    expect(text.lines).toHaveLength(1);
    const last = await readLog(file, { level: 'info', limit: 1 });
    expect(last.lines.map((l) => l.message)).toEqual(['slow']);
  });

  it('cannot be used to guess hidden values', async () => {
    const { lines } = await readLog(file, { contains: 'ada@example.com' });
    expect(lines).toEqual([]);
  });

  it('reads only the end of a large file, from a whole line', async () => {
    const { lines, complete } = await readLog(file, { level: 'info' }, 120);
    expect(complete).toBe(false);
    expect(lines.map((l) => l.message)).toEqual(['slow']);
  });

  it('is empty when nothing was logged yet', async () => {
    const result = await readLog(join(dir, 'none.log'), {});
    expect(result).toEqual({ lines: [], complete: true });
  });
});

describe('DiagnosticsTokenGuard', () => {
  const saved = { ...process.env };
  const ask = (authorization?: string) =>
    new DiagnosticsTokenGuard().canActivate({
      switchToHttp: () => ({
        getRequest: () => ({ headers: { authorization } }),
      }),
    } as unknown as ExecutionContext);
  afterEach(() => (process.env = { ...saved }));

  const token = 'd'.repeat(48);

  it('hides the pages until a long enough token is configured', () => {
    delete process.env.DIAGNOSTICS_TOKEN;
    process.env.METRICS_TOKEN = 'm'.repeat(48);
    expect(() => ask(`Bearer ${'m'.repeat(48)}`)).toThrow('Not Found');
    process.env.DIAGNOSTICS_TOKEN = 'short';
    expect(() => ask('Bearer short')).toThrow('Not Found');
  });

  it('accepts only its own token', () => {
    process.env.DIAGNOSTICS_TOKEN = token;
    process.env.METRICS_TOKEN = 'm'.repeat(48);
    expect(() => ask()).toThrow('Unauthorized');
    expect(() => ask(`Bearer ${'m'.repeat(48)}`)).toThrow('Unauthorized');
    expect(ask(`Bearer ${token}`)).toBe(true);
  });
});
