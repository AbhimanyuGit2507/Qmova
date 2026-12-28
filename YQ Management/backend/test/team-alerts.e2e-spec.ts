/**
 * Alerts to the team on a real database: who gets them, that nobody gets the
 * same one twice, and that a busy day does not fill an inbox.
 */
import request from 'supertest';
import cookieParser from 'cookie-parser';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AppModule } from '../src/app.module';
import { EmailService } from '../src/email/email.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { TeamAlertsCron } from '../src/team-alerts/team-alerts.cron';
import { TeamAlertsService } from '../src/team-alerts/team-alerts.service';
import { VisitCron } from '../src/visit/visit.cron';
import {
  type ConcurrencyFixture,
  seedConcurrencyTenant,
} from './support/concurrency-fixtures';
import { queuesReady } from './support/queues-ready';

const url = process.env.CONCURRENCY_DATABASE_URL;
const maybe = url ? describe : describe.skip;

interface Sent {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
}

maybe('team alerts (real DB)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let alerts: TeamAlertsService;
  let fx: ConcurrencyFixture;
  let sent: Sent[] = [];
  let works = true;
  let owner: { id: string; email: string };
  let staffUser: { id: string; email: string };
  const mine = (to = owner.email) => sent.filter((m) => m.to === to);
  const minutes = (n: number) => new Date(Date.now() + n * 60_000);
  const http = (
    method: 'get' | 'post' | 'patch',
    path: string,
    token = fx.ownerToken,
  ) =>
    request(app.getHttpServer())
      [method](path)
      .set('Authorization', `Bearer ${token}`);
  const tokenFor = (id: string, role: string) => {
    return app
      .get(JwtService)
      .sign({ sub: id, role, tenantId: fx.tenantId, email: `${id}@x.test` });
  };
  const raise = (key: string, over: Record<string, unknown> = {}) =>
    alerts.raise({
      tenantId: fx.tenantId,
      kind: 'setupProblem',
      key,
      title: `Problem ${key}`,
      ...over,
    });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      // The clock of this test is its own.
      .overrideProvider(TeamAlertsCron)
      .useValue({})
      .compile();
    app = mod.createNestApplication();
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
    prisma = app.get(PrismaService);
    alerts = app.get(TeamAlertsService);
    jest
      .spyOn(app.get(EmailService), 'sendDesigned')
      .mockImplementation((to, mail) => {
        if (works) sent.push({ to, ...mail });
        return Promise.resolve(
          works ? { success: true } : { success: false, error: 'down' },
        );
      });
    fx = await seedConcurrencyTenant(prisma, app.get(JwtService));
    const plan = await prisma.plan.findFirst();
    await prisma.subscription.create({
      data: {
        tenantId: fx.tenantId,
        planId:
          plan?.id ??
          (
            await prisma.plan.create({
              data: {
                name: `Alerts ${Date.now()}`,
                price: 0,
                features: {},
                limits: {},
              } as never,
            })
          ).id,
        status: 'ACTIVE',
        currentPeriodEnd: minutes(60 * 24 * 30),
      },
    });
    owner = await prisma.user.findFirstOrThrow({
      where: { tenantId: fx.tenantId, role: 'OWNER' },
      select: { id: true, email: true },
    });
    staffUser = await prisma.user.create({
      data: {
        email: `alerts.staff.${Date.now()}@example.com`,
        password: 'x',
        tenantId: fx.tenantId,
        role: 'STAFF',
        name: 'Sam',
      },
      select: { id: true, email: true },
    });
  }, 120_000);

  beforeEach(async () => {
    sent = [];
    works = true;
    await prisma.teamAlert.deleteMany({ where: { tenantId: fx.tenantId } });
    await prisma.teamAlertSettings.deleteMany({
      where: { tenantId: fx.tenantId },
    });
  });

  afterAll(async () => {
    await queuesReady(app);
    await app?.close();
  });

  it('tells each thing once, however often it is raised or sent', async () => {
    const counts = await Promise.all(
      Array.from({ length: 10 }, () => raise('a')),
    );
    expect(counts.reduce((a, b) => a + b, 0)).toBe(1);
    await Promise.all(Array.from({ length: 5 }, () => alerts.flush()));
    await alerts.flush(minutes(30));
    expect(mine()).toHaveLength(1);
    expect(mine()[0].subject).toBe('Problem a');
    expect(mine()[0].headers?.['List-Unsubscribe-Post']).toBe(
      'List-Unsubscribe=One-Click',
    );
  }, 30_000);

  it('collects what comes within ten minutes of the last email', async () => {
    await raise('a');
    await alerts.flush();
    await Promise.all(['b', 'c', 'd'].map((k) => raise(k)));
    await alerts.flush(minutes(1));
    expect(mine()).toHaveLength(1);
    await alerts.flush(minutes(11));
    expect(mine()).toHaveLength(2);
    expect(mine()[1].subject).toContain('3 things to know');
    for (const k of ['b', 'c', 'd'])
      expect(mine()[1].html).toContain(`Problem ${k}`);
  }, 30_000);

  it('does not let a long wait stand behind a booking', async () => {
    await raise('booked', { kind: 'refundAsked' });
    await alerts.flush();
    await raise('waits', { kind: 'waitTooLong' });
    await alerts.flush(minutes(1));
    expect(mine().map((m) => m.subject)).toEqual([
      'Problem booked',
      'Problem waits',
    ]);
    // With others in one email, the long wait is what the subject says.
    await raise('x', { kind: 'refundAsked' });
    await raise('waits more', { kind: 'waitTooLong' });
    await alerts.flush(minutes(12));
    expect(mine()[2].subject).toBe('Problem waits more, and 1 more');
    // A second one in the same ten minutes does wait.
    await raise('waits too', { kind: 'waitTooLong' });
    await alerts.flush(minutes(13));
    expect(mine()).toHaveLength(3);
  }, 30_000);

  it('tries again when mail is down, and gives up after three times', async () => {
    works = false;
    await raise('a');
    await alerts.flush();
    await alerts.flush(minutes(3));
    await alerts.flush(minutes(30));
    await alerts.flush(minutes(300));
    const row = await prisma.teamAlert.findFirstOrThrow({
      where: { userId: owner.id },
    });
    expect(row).toMatchObject({ status: 'FAILED', attempts: 3, error: 'down' });
  }, 30_000);

  it('holds alerts back during quiet hours', async () => {
    const hour = new Date().getUTCHours();
    await http('patch', '/team-alerts')
      .send({ quietFrom: hour, quietTo: (hour + 2) % 24 })
      .expect(200);
    await raise('a');
    await alerts.flush();
    expect(mine()).toHaveLength(0);
    await alerts.flush(minutes(121));
    expect(mine()).toHaveLength(1);
  }, 30_000);

  it('does not send anyone running to a customer who has been helped', async () => {
    const customer = await prisma.customer.create({
      data: { tenantId: fx.tenantId, name: 'Thandi' },
    });
    const visit = await prisma.visit.create({
      data: {
        tenantId: fx.tenantId,
        locationId: fx.locationId,
        serviceId: fx.walkInServiceId,
        queueId: fx.walkInQueueId,
        customerId: customer.id,
        currentState: 'WAITING',
        waitingStart: minutes(-40),
        displayId: 'W-1',
      },
    });
    await prisma.slaPolicy.deleteMany({ where: { tenantId: fx.tenantId } });
    await http('post', '/sla-policies')
      .send({
        name: 'Everything',
        warningThresholdMins: 10,
        breachThresholdMins: 30,
        isDefault: true,
        repeatMins: 5,
      })
      .expect(201);
    await app.get(VisitCron).handleSlaMonitor();
    // The next run says it again, as asked: 10 minutes over, every 5.
    await app.get(VisitCron).handleSlaMonitor();
    await new Promise((r) => setTimeout(r, 500));
    const rows = await prisma.teamAlert.findMany({
      where: { userId: owner.id, visitId: visit.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(rows.map((r) => r.dedupeKey)).toEqual([
      `waitTooLong:${visit.id}:0`,
      `waitTooLong:${visit.id}:2`,
    ]);
    expect(rows[0].title).toBe('Thandi (W-1) has waited 40 minutes');
    await prisma.visit.update({
      where: { id: visit.id },
      data: { currentState: 'IN_SERVICE', serviceStart: new Date() },
    });
    await alerts.flush();
    expect(mine()).toHaveLength(0);
    expect(
      await prisma.teamAlert.count({
        where: { visitId: visit.id, status: 'SKIPPED' },
      }),
    ).toBe(2);
    await prisma.slaPolicy.deleteMany({ where: { tenantId: fx.tenantId } });
  }, 30_000);

  it('tells about customer bookings but not about what the team typed in', async () => {
    await http('patch', '/team-alerts')
      .send({ choices: { newBooking: 'INSTANT', joinedLine: 'INSTANT' } })
      .expect(200);
    const res = await request(app.getHttpServer())
      .post('/public-visit/join-multiple')
      .send({
        customerName: 'Lerato',
        phone: '+27830009911',
        bookings: [{ serviceId: fx.apptServiceId, scheduledFor: fx.slotIso }],
      });
    expect(res.status).toBe(201);
    const id = (res.body as { id: string }[])[0].id;
    let row = null;
    for (let i = 0; i < 40 && !row; i++) {
      await new Promise((r) => setTimeout(r, 500));
      row = await prisma.teamAlert.findFirst({
        where: { userId: owner.id, dedupeKey: `newBooking:${id}` },
      });
    }
    expect(row?.title).toContain('New booking: Lerato');
    // Not theirs, and not asked for.
    expect(
      await prisma.teamAlert.count({ where: { userId: staffUser.id } }),
    ).toBe(0);
  }, 60_000);

  it('puts daily choices into the daily report, once a day', async () => {
    await http('patch', '/team-alerts')
      .send({
        choices: { setupProblem: 'DAILY' },
        reportHour: new Date().getUTCHours(),
      })
      .expect(200);
    await raise('x');
    await alerts.flush();
    expect(mine()).toHaveLength(0);
    await Promise.all([alerts.queueReports(), alerts.queueReports()]);
    await alerts.flush();
    await alerts.queueReports();
    await alerts.flush();
    const daily = mine().filter((m) => m.html.includes('Also happened'));
    expect(daily).toHaveLength(1);
    expect(daily[0].html).toContain('Problem x');
  }, 30_000);

  it('sends examples, at most ten an hour', async () => {
    for (const kind of ['dailyReport', 'weeklyReport', 'waitTooLong'])
      await http('post', '/team-alerts/test').send({ kind }).expect(200);
    expect(mine()).toHaveLength(3);
    for (let i = 0; i < 7; i++)
      await http('post', '/team-alerts/test').send({ kind: 'waitTooLong' });
    await http('post', '/team-alerts/test')
      .send({ kind: 'waitTooLong' })
      .expect(400);
  }, 30_000);

  it('stops by the link in the email, and only by a link of ours', async () => {
    await raise('a');
    await alerts.flush();
    const token = /team-alerts\/stop\/([^>]+)>/.exec(
      mine()[0].headers!['List-Unsubscribe'],
    )![1];
    const open = (method: 'get' | 'post', path: string) =>
      request(app.getHttpServer())[method](path);
    const info = await open('get', `/team-alerts/stop/${token}`).expect(200);
    expect(info.body).toMatchObject({
      label: 'Something stopped working',
      off: false,
    });
    // What a mail program sends.
    await open('post', `/team-alerts/stop/${token}`)
      .type('form')
      .send('List-Unsubscribe=One-Click')
      .expect(200);
    expect(await raise('b')).toBe(0);
    await open('post', `/team-alerts/stop/${token}/undo`).expect(200);
    expect(await raise('c')).toBe(1);
    await open('post', `/team-alerts/stop/x${token}`).expect(404);
  }, 30_000);

  it('lets only owners and admins look after others, inside their business', async () => {
    const staffToken = tokenFor(staffUser.id, 'STAFF');
    await http('get', '/team-alerts', staffToken).expect(200);
    await http('get', '/team-alerts/people', staffToken).expect(403);
    await http('patch', `/team-alerts/people/${owner.id}`, staffToken)
      .send({ reportHour: 3 })
      .expect(403);
    await http('patch', `/team-alerts/people/${staffUser.id}`)
      .send({ choices: { newBooking: 'INSTANT' } })
      .expect(200);
    const other = await prisma.tenant.create({
      data: { name: 'Other', subdomain: `other-${Date.now()}` },
    });
    const stranger = await prisma.user.create({
      data: {
        email: `stranger.${Date.now()}@example.com`,
        password: 'x',
        tenantId: other.id,
        role: 'STAFF',
      },
    });
    await http('get', `/team-alerts/people/${stranger.id}`).expect(404);
    await http('patch', '/team-alerts')
      .send({ choices: { nonsense: 'INSTANT' } })
      .expect(400);
    await http('patch', '/team-alerts').send({ reportHour: 24 }).expect(400);
    await http('patch', '/team-alerts')
      .send({ locationIds: ['not-mine'] })
      .expect(400);
    await http('patch', '/team-alerts').send({ quietFrom: 20 }).expect(400);
  }, 30_000);
});
