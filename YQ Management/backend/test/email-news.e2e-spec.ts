/**
 * Email news on a real database: who agreed, who gets it, that nobody gets it
 * twice, and that bounces and complaints stop a business in time.
 */
import request from 'supertest';
import cookieParser from 'cookie-parser';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AppModule } from '../src/app.module';
import { CustomerCrmService } from '../src/customer/customer-crm.service';
import { MultiTenantEmailService } from '../src/email/multi-tenant-email.service';
import { CampaignsService } from '../src/email-news/campaigns.service';
import { NewsEventsService } from '../src/email-news/news-events.service';
import {
  NewsMailer,
  type OutgoingNews,
  type SendResult,
} from '../src/email-news/news-mailer';
import { NewsWorker } from '../src/email-news/news-worker';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  type ConcurrencyFixture,
  seedConcurrencyTenant,
} from './support/concurrency-fixtures';
import { queuesReady } from './support/queues-ready';

const url = process.env.CONCURRENCY_DATABASE_URL;
const maybe = url ? describe : describe.skip;

maybe('email news (real DB)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let worker: NewsWorker;
  let events: NewsEventsService;
  let campaigns: CampaignsService;
  let fx: ConcurrencyFixture;
  let adminToken: string;
  let ownerId: string;
  let out: OutgoingNews[] = [];
  let transactional: { to: string; text?: string }[] = [];
  let answer: (m: OutgoingNews) => SendResult;
  const ok = (m: OutgoingNews): SendResult => ({
    ok: true,
    messageId: `m-${m.deliveryId}`,
  });
  const http = (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    token = fx.ownerToken,
  ) =>
    request(app.getHttpServer())
      [method](path)
      .set('Authorization', `Bearer ${token}`);
  const open = (method: 'get' | 'post', path: string) =>
    request(app.getHttpServer())[method](path);
  const agreed = { how: 'Signed the paper list', agreed: true };
  const importPeople = (n: number, tag: string) =>
    http('post', '/email-news/contacts/import').send({
      ...agreed,
      rows: Array.from({ length: n }, (_, i) => ({
        email: `${tag}${i}@people.test`,
        name: `Person ${i}`,
      })),
    });
  const ready = {
    blocks: [{ type: 'text', text: 'Hi {{first_name}}, 10% off.' }],
  };
  const write = async (audience = {}) => {
    const res = await http('post', '/email-news/campaigns')
      .send({ template: 'offer' })
      .expect(201);
    const { id } = res.body as { id: string };
    await http('patch', `/email-news/campaigns/${id}`)
      .send({ audience, ...ready })
      .expect(200);
    return id;
  };
  const event = (deliveryId: string, eventType: string, more = {}) =>
    events.handle({
      eventType,
      mail: {
        messageId: `m-${deliveryId}`,
        tags: { newsDelivery: [deliveryId] },
      },
      ...more,
    });
  const gone = { bounce: { bounceType: 'Permanent' } };

  beforeAll(async () => {
    // Sending is acted out, whatever keys this machine has.
    process.env.AWS_ACCESS_KEY_ID = 'mock';
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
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
    worker = app.get(NewsWorker);
    // Only this test decides when something goes out.
    jest.spyOn(worker, 'tick').mockResolvedValue();
    events = app.get(NewsEventsService);
    campaigns = app.get(CampaignsService);
    jest.spyOn(app.get(NewsMailer), 'send').mockImplementation((m) => {
      const res = answer(m);
      if (res.ok) out.push(m);
      return Promise.resolve(res);
    });
    jest
      .spyOn(app.get(MultiTenantEmailService), 'sendEmail')
      .mockImplementation((m) => {
        transactional.push(m);
        return Promise.resolve({ success: true });
      });
    fx = await seedConcurrencyTenant(prisma, app.get(JwtService));
    await prisma.location.update({
      where: { id: fx.locationId },
      data: { address: '1 Long Street, Cape Town' },
    });
    const plan = await prisma.plan.create({
      data: {
        name: `News ${Date.now()}`,
        price: 0,
        features: { emailMarketing: true, whiteLabeling: false },
        limits: { marketingEmailsPerMonth: 1000 },
      } as never,
    });
    await prisma.subscription.create({
      data: {
        tenantId: fx.tenantId,
        planId: plan.id,
        status: 'ACTIVE',
        currentPeriodEnd: new Date(Date.now() + 30 * 86_400_000),
      },
    });
    const owner = await prisma.user.findFirstOrThrow({
      where: { tenantId: fx.tenantId, role: 'OWNER' },
    });
    ownerId = owner.id;
    const admin = await prisma.user.create({
      data: {
        email: `news.admin.${Date.now()}@example.com`,
        password: 'x',
        tenantId: fx.tenantId,
        role: 'SUPER_ADMIN',
      },
    });
    adminToken = app.get(JwtService).sign({
      sub: admin.id,
      email: admin.email,
      role: 'SUPER_ADMIN',
      tenantId: fx.tenantId,
    });
  }, 120_000);

  beforeEach(async () => {
    out = [];
    transactional = [];
    answer = ok;
    const mine = { where: { tenantId: fx.tenantId } };
    await prisma.marketingCampaign.deleteMany(mine);
    await prisma.marketingContact.deleteMany(mine);
    await prisma.marketingSettings.deleteMany(mine);
    await prisma.suppressedEmail.deleteMany({
      where: { email: { endsWith: '@people.test' } },
    });
    await prisma.marketingPlatform.updateMany({
      data: { paused: false, pausedReason: null },
    });
    await prisma.marketingDelivery.deleteMany({
      where: { email: { endsWith: '.test' } },
    });
  });

  afterAll(async () => {
    await queuesReady(app);
    await app?.close();
  });

  const visitOf = async (email: string | null, name = 'Thandi') => {
    const customer = await prisma.customer.create({
      data: { tenantId: fx.tenantId, name, email },
    });
    const visit = await prisma.visit.create({
      data: {
        tenantId: fx.tenantId,
        locationId: fx.locationId,
        serviceId: fx.walkInServiceId,
        queueId: fx.walkInQueueId,
        customerId: customer.id,
        currentState: 'COMPLETED',
      },
    });
    return { customer, visit };
  };
  const tokenIn = (text?: string) => /\/news\/(\S+)/.exec(text ?? '')![1];

  it('opens for a business that is new here, also with many requests at once', async () => {
    await prisma.marketingSettings.deleteMany({
      where: { tenantId: fx.tenantId },
    });
    const all = await Promise.all(
      Array.from({ length: 6 }, () => http('get', '/email-news')),
    );
    expect(all.map((r) => r.status)).toEqual(Array(6).fill(200));
  });

  it('lets customers join, confirm, stop and start again by themselves', async () => {
    const { visit } = await visitOf('a@people.test');
    const join = (body = {}) =>
      open('post', `/email-news/join/${visit.accessToken}`).send(body);
    // The box is off until the business turns it on.
    expect((await join()).body).toEqual({ joined: false, confirm: false });
    await http('patch', '/email-news/settings')
      .send({ collect: true })
      .expect(200);
    const offer = await open('get', `/email-news/offer/${fx.tenantId}`);
    expect(offer.body).toMatchObject({ show: true });
    // On the ticket too, without giving the address away.
    const card = () => open('get', `/email-news/join/${visit.accessToken}`);
    const first = (await card()).body as { show: boolean; email: string };
    expect(first.show).toBe(true);
    expect(first.email).not.toContain('a@people.test');
    await open('get', '/email-news/join/no-such-visit').expect(404);
    expect((await join()).body).toEqual({ joined: true, confirm: true });
    await join();
    // Whoever answered is not asked again.
    expect((await card()).body).toEqual({ show: false, text: '', email: null });
    // One request to confirm a day, however often someone presses.
    expect(transactional).toHaveLength(1);

    const one = () =>
      prisma.marketingContact.findFirstOrThrow({
        where: { tenantId: fx.tenantId, email: 'a@people.test' },
        include: { events: { orderBy: { createdAt: 'asc' } } },
      });
    const confirm = tokenIn(transactional[0].text);
    await open('get', `/email-news/link/${confirm}`).expect(200);
    expect((await one()).status).toBe('PENDING');
    await open('post', `/email-news/link/${confirm}`).expect(200);
    expect((await one()).status).toBe('SUBSCRIBED');

    const id = await write();
    await http('post', `/email-news/campaigns/${id}/send`).send({}).expect(200);
    await worker.run();
    expect(out).toHaveLength(1);
    expect(out[0].html).toContain('1 Long Street, Cape Town');
    expect(out[0].html).toContain('Stop these emails');
    expect(out[0].headers['List-Unsubscribe-Post']).toBe(
      'List-Unsubscribe=One-Click',
    );
    const oneClick = /link\/([^>]+)>/.exec(
      out[0].headers['List-Unsubscribe'],
    )![1];
    await open('post', `/email-news/link/${oneClick}`)
      .type('form')
      .send('List-Unsubscribe=One-Click')
      .expect(200);
    expect((await one()).status).toBe('UNSUBSCRIBED');
    // An old confirm link does not bring it back; neither does the team.
    await open('post', `/email-news/link/${confirm}`);
    expect((await one()).status).toBe('UNSUBSCRIBED');
    await http('post', '/email-news/contacts')
      .send({ email: 'A@people.test ', ...agreed })
      .expect(403);
    const again = await http('post', '/email-news/contacts/import').send({
      ...agreed,
      rows: [{ email: 'a@people.test' }],
    });
    expect(again.body).toMatchObject({ added: 0, known: 1 });
    await open('post', `/email-news/link/${oneClick}/undo`).expect(200);
    expect((await one()).events.map((e) => e.action)).toEqual([
      'ASKED',
      'ASKED',
      'CONFIRMED',
      'UNSUBSCRIBED',
      'CONFIRMED',
    ]);
    await open('post', `/email-news/link/${oneClick}x`).expect(404);
  }, 60_000);

  it('sends to everyone once, also with several servers at work', async () => {
    const added = await importPeople(120, 'many');
    expect(added.body).toMatchObject({ added: 120 });
    const id = await write();
    await http('post', `/email-news/campaigns/${id}/send`).send({}).expect(200);
    await http('post', `/email-news/campaigns/${id}/send`).send({}).expect(409);
    await Promise.all([worker.run(), worker.run(), worker.run()]);
    await worker.run();
    expect(out).toHaveLength(120);
    expect(new Set(out.map((m) => m.to)).size).toBe(120);
    const done = await http('get', `/email-news/campaigns/${id}`);
    expect(done.body).toMatchObject({
      status: 'SENT',
      recipients: 120,
      stats: { sent: 120, waiting: 0 },
    });
  }, 60_000);

  it('tries again when Amazon says slower, and never when it is unsure', async () => {
    await importPeople(3, 'slow');
    const id = await write();
    await http('post', `/email-news/campaigns/${id}/send`).send({}).expect(200);
    answer = () => ({ ok: false, retry: 'later', error: 'Throttled' });
    await worker.run();
    answer = (m) =>
      m.to === 'slow0@people.test'
        ? { ok: false, retry: 'never', error: 'No answer' }
        : ok(m);
    await worker.run();
    await worker.run();
    expect(out).toHaveLength(2);
    // Started, then the server stopped: not sent a second time.
    await prisma.marketingCampaign.update({
      where: { id },
      data: { status: 'SENDING' },
    });
    await prisma.marketingDelivery.updateMany({
      where: { campaignId: id, email: 'slow1@people.test' },
      data: { status: 'SENDING', claimedAt: new Date(Date.now() - 3_600_000) },
    });
    await worker.run();
    expect(out).toHaveLength(2);
  }, 60_000);

  it('skips people who stop while it is going out, and stops when asked', async () => {
    await importPeople(3, 'late');
    const id = await write();
    await http('post', `/email-news/campaigns/${id}/send`).send({}).expect(200);
    await campaigns.start(await campaigns.one(fx.tenantId, id));
    const late = await prisma.marketingContact.findFirstOrThrow({
      where: { email: 'late0@people.test' },
    });
    await http('post', `/email-news/contacts/${late.id}/stop`).expect(200);
    await prisma.suppressedEmail.create({
      data: { email: 'late1@people.test', reason: 'HARD_BOUNCE' },
    });
    await worker.run();
    expect(out.map((m) => m.to)).toEqual(['late2@people.test']);

    const next = await write();
    await http('post', `/email-news/campaigns/${next}/send`)
      .send({ at: new Date(Date.now() + 3_600_000).toISOString() })
      .expect(200);
    await worker.run();
    expect(out).toHaveLength(1);
    const back = await http('post', `/email-news/campaigns/${next}/stop`);
    expect(back.body).toMatchObject({ status: 'DRAFT', scheduledAt: null });
  }, 60_000);

  it('keeps to the plan and to the most one person gets in a week', async () => {
    await importPeople(5, 'cap');
    await http('patch', '/email-news/settings').send({ maxPerWeek: 1 });
    const first = await write();
    await http('post', `/email-news/campaigns/${first}/send`)
      .send({})
      .expect(200);
    await worker.run();
    const second = await write();
    const tired = await http(
      'post',
      `/email-news/campaigns/${second}/send`,
    ).send({});
    expect(tired.status).toBe(400);
    expect(tired.body.message).toContain('already got 1');
    await http('patch', '/email-news/settings').send({ maxPerWeek: 7 });
    await http(
      'patch',
      `/super-admin/email/businesses/${fx.tenantId}`,
      adminToken,
    )
      .send({ monthlyLimit: 8 })
      .expect(200);
    const over = await http(
      'post',
      `/email-news/campaigns/${second}/send`,
    ).send({});
    expect(over.body.message).toContain('3 emails left');
  }, 60_000);

  it('finds the right people', async () => {
    const seen = await visitOf('seen@people.test');
    const lost = await visitOf('lost@people.test');
    await prisma.visit.update({
      where: { id: lost.visit.id },
      data: { createdAt: new Date(Date.now() - 200 * 86_400_000) },
    });
    await visitOf('never@people.test');
    for (const email of ['seen', 'lost', 'stranger'])
      await http('post', '/email-news/contacts')
        .send({ email: `${email}@people.test`, ...agreed })
        .expect(201);
    const count = async (audience: object) =>
      (await http('post', '/email-news/audience').send({ audience })).body
        .people as number;
    expect(await count({})).toBe(3);
    expect(await count({ seenWithinDays: 30 })).toBe(1);
    expect(await count({ notSeenForDays: 90 })).toBe(1);
    expect(await count({ locationIds: [fx.locationId] })).toBe(2);
    expect(await count({ serviceIds: [fx.apptServiceId] })).toBe(0);
    expect(await count({ minVisits: 2 })).toBe(0);
    expect(await count({ vipOnly: true })).toBe(0);
    await prisma.customer.update({
      where: { id: seen.customer.id },
      data: { isVip: true },
    });
    expect(await count({ vipOnly: true })).toBe(1);
    await prisma.customer.update({
      where: { id: seen.customer.id },
      data: { isBlocked: true },
    });
    expect(await count({})).toBe(2);
    // Another business's branch is dropped, not looked into.
    expect(await count({ locationIds: ["x') OR 1=1 --"] })).toBe(2);
  }, 60_000);

  it('stops a business with too many dead addresses, but not its codes', async () => {
    await importPeople(60, 'dead');
    const id = await write();
    await http('post', `/email-news/campaigns/${id}/send`).send({}).expect(200);
    await worker.run();
    expect(await event('test-1', 'Bounce', gone)).toBe(true);
    expect(await events.handle({ eventType: 'Bounce', mail: {} })).toBe(false);
    for (const m of out.slice(0, 4)) await event(m.deliveryId, 'Bounce', gone);
    const status = async () =>
      (
        await prisma.marketingSettings.findUniqueOrThrow({
          where: { tenantId: fx.tenantId },
        })
      ).status;
    expect(await status()).toBe('ACTIVE');
    // Amazon may tell the same thing twice.
    await event(out[0].deliveryId, 'Bounce', gone);
    expect(await status()).toBe('ACTIVE');
    await event(out[5].deliveryId, 'Bounce', gone);
    expect(await status()).toBe('PAUSED_AUTO');

    const next = await write();
    const res = await http('post', `/email-news/campaigns/${next}/send`).send(
      {},
    );
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('paused');
    await http(
      'patch',
      `/super-admin/email/businesses/${fx.tenantId}`,
      adminToken,
    )
      .send({ paused: false })
      .expect(200);
    expect(await status()).toBe('ACTIVE');

    // Spam: no more news from anyone, but codes still arrive.
    const angry = out[20];
    await event(angry.deliveryId, 'Complaint');
    const mail = app.get(MultiTenantEmailService);
    expect(await mail.isEmailSuppressed(angry.to)).toBe(false);
    expect(await mail.isEmailSuppressed(out[0].to)).toBe(true);
    expect(
      await prisma.marketingContact.findFirst({
        where: { tenantId: fx.tenantId, email: angry.to },
      }),
    ).toMatchObject({ status: 'COMPLAINED' });

    await event(out[30].deliveryId, 'Open', { open: { isBotEvent: true } });
    await event(out[31].deliveryId, 'Click', { click: {} });
    const { stats } = (await http('get', `/email-news/campaigns/${id}`)).body;
    expect(stats).toMatchObject({
      sent: 60,
      bounced: 5,
      complained: 1,
      opened: 1,
      clicked: 1,
    });
  }, 60_000);

  it('waits for our look when someone brings a big list', async () => {
    await importPeople(201, 'big');
    const id = await write();
    const sent = await http('post', `/email-news/campaigns/${id}/send`).send(
      {},
    );
    expect(sent.body.status).toBe('REVIEW');
    await worker.run();
    expect(out).toHaveLength(0);
    await http('post', `/super-admin/email/campaigns/${id}/approve`).expect(
      403,
    );
    await http('post', `/super-admin/email/campaigns/${id}/reject`, adminToken)
      .send({ reason: 'Say who you are' })
      .expect(200);
    await http('post', `/email-news/campaigns/${id}/send`).send({}).expect(200);
    await http(
      'post',
      `/super-admin/email/campaigns/${id}/approve`,
      adminToken,
    ).expect(200);
    await worker.run();
    expect(out).toHaveLength(201);
  }, 60_000);

  it('keeps other businesses, front desk and other plans out', async () => {
    await importPeople(1, 'own');
    const id = await write();
    const other = await seedConcurrencyTenant(prisma, app.get(JwtService));
    const contact = await prisma.marketingContact.findFirstOrThrow({
      where: { email: 'own0@people.test' },
    });
    for (const path of [
      `/email-news/campaigns/${id}`,
      `/email-news/campaigns/${id}/preview`,
      `/email-news/contacts/${contact.id}`,
    ])
      await http('get', path, other.ownerToken).expect(404);
    // No plan at all: nothing can be written or added.
    await http('post', '/email-news/campaigns', other.ownerToken)
      .send({})
      .expect(400);
    const desk = await prisma.user.create({
      data: {
        email: `news.desk.${Date.now()}@example.com`,
        password: 'x',
        tenantId: fx.tenantId,
        role: 'MANAGER',
        allowedPages: ['service-desk'],
      },
    });
    const deskToken = app
      .get(JwtService)
      .sign({ sub: desk.id, role: 'MANAGER', tenantId: fx.tenantId });
    await http('get', '/email-news', deskToken).expect(403);
    await http('get', '/super-admin/email').expect(403);
    await http('post', '/email-news/contacts')
      .send({ email: 'x@people.test', how: 'By phone', agreed: false })
      .expect(400);
  }, 60_000);

  it('forgets an erased customer, but not that they said stop', async () => {
    const { customer } = await visitOf('erase@people.test', 'Erase Me');
    await http('post', '/email-news/contacts')
      .send({ email: 'erase@people.test', ...agreed })
      .expect(201);
    const id = await write();
    await http('post', `/email-news/campaigns/${id}/send`).send({}).expect(200);
    await worker.run();
    const contact = await prisma.marketingContact.findFirstOrThrow({
      where: { email: 'erase@people.test' },
    });
    expect(contact.customerId).toBe(customer.id);
    const crm = app.get(CustomerCrmService);
    const data = await crm.exportData(customer.id, fx.tenantId, ownerId);
    expect(data.emailNews).toHaveLength(1);
    await http('post', `/email-news/contacts/${contact.id}/stop`).expect(200);
    await crm.erase(customer.id, fx.tenantId, ownerId, 'Erase Me');
    const left = await prisma.marketingContact.findFirstOrThrow({
      where: { email: 'erase@people.test' },
    });
    expect(left).toMatchObject({ status: 'UNSUBSCRIBED', name: null });
    expect(
      await prisma.marketingDelivery.count({
        where: { email: 'erase@people.test' },
      }),
    ).toBe(0);
  }, 60_000);

  it('sends news from Qmova itself, without people who stopped it', async () => {
    const list = jest.spyOn(campaigns, 'platformPeople').mockResolvedValue([
      { email: 'one@people.test', name: 'One' },
      { email: 'two@people.test', name: null },
    ]);
    const made = await http('post', '/super-admin/email/news', adminToken)
      .send({ template: 'new-service' })
      .expect(201);
    const { id } = made.body as { id: string };
    await http('get', `/email-news/campaigns/${id}`).expect(404);
    // The example text has to be replaced first.
    await http('post', `/super-admin/email/news/${id}/send`, adminToken)
      .send({})
      .expect(400);
    await http('patch', `/super-admin/email/news/${id}`, adminToken)
      .send(ready)
      .expect(200);
    await http('post', `/super-admin/email/news/${id}/send`, adminToken)
      .send({})
      .expect(200);
    await worker.run();
    expect(out.map((m) => m.to).sort()).toEqual([
      'one@people.test',
      'two@people.test',
    ]);
    const one = out.find((m) => m.to === 'one@people.test')!;
    await open('post', `/email-news/link/${tokenIn(one.text)}`).expect(200);
    list.mockRestore();
    await prisma.marketingSubscriber.upsert({
      where: { email: 'two@people.test' },
      update: { active: true },
      create: { email: 'two@people.test' },
    });
    const people = (await campaigns.platformPeople('SUBSCRIBERS')).map(
      (p) => p.email,
    );
    expect(people).toContain('two@people.test');
    expect(people).not.toContain('one@people.test');
    await prisma.marketingSubscriber.deleteMany({
      where: { email: { endsWith: '@people.test' } },
    });
  }, 60_000);

  it('gives platform controls to the platform team', async () => {
    const status = await http('get', '/super-admin/email', adminToken);
    expect(status.body).toMatchObject({ notReady: null });
    await http('patch', '/super-admin/email', adminToken)
      .send({ paused: true, pausedReason: 'Looking into something' })
      .expect(200);
    await importPeople(1, 'wait');
    const id = await write();
    const res = await http('post', `/email-news/campaigns/${id}/send`).send({});
    expect(res.body.message).toContain('not open yet');
    await http('patch', '/super-admin/email', adminToken)
      .send({ paused: false })
      .expect(200);
    for (const path of ['businesses', 'campaigns', 'blocked', 'news'])
      await http('get', `/super-admin/email/${path}`, adminToken).expect(200);
  }, 60_000);
});
