/**
 * The table finder on a real database: guests find their table and nobody
 * else's secrets, and the team's changes stay inside their own business and
 * branches.
 */
import request from 'supertest';
import cookieParser from 'cookie-parser';
import { ValidationPipe } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import {
  type ConcurrencyFixture,
  seedConcurrencyTenant,
} from './support/concurrency-fixtures';
import { queuesReady } from './support/queues-ready';

const url = process.env.CONCURRENCY_DATABASE_URL;
const maybe = url ? describe : describe.skip;

interface Found {
  status: string;
  token: string;
  name: string;
  tables: {
    name: string | null;
    place: string | null;
    guests: { name: string; you: boolean; extra: number }[];
  }[];
  tablemates: string[];
  people: number;
  arrived: boolean;
  familyArrived: boolean;
  choices: { token: string; name: string; hint: string | null }[];
}
interface Plan {
  id: string;
  code: string;
  url: string;
  tables: { id: string; name: string; seats: number }[];
  guests: {
    id: string;
    name: string;
    tableId: string | null;
    arrivedAt: string | null;
  }[];
}

maybe('table finder (real DB)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let fx: ConcurrencyFixture;
  let other: ConcurrencyFixture;
  let sign: (user: object) => string;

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
  const make = async (more: object = {}, token?: string): Promise<Plan> => {
    const res = await http('post', '/seating', token).send({
      title: 'Priya & Ravi',
      ...more,
    });
    expect(res.status).toBe(201);
    return plan((res.body as Plan).id, token);
  };
  const plan = async (id: string, token?: string) =>
    (await http('get', `/seating/${id}`, token).expect(200)).body as Plan;
  const bring = (p: Plan, rows: object[], more: object = {}) =>
    http('post', `/seating/${p.id}/guests/import`).send({ rows, ...more });
  const find = async (p: Plan, name: string) =>
    (await open('post', `/seat/${p.code}/find`).send({ name }).expect(200))
      .body as Found;
  const member = async (
    role: 'MANAGER' | 'STAFF',
    allowedPages: string[],
    allowedLocationIds: string[] = [],
  ) => {
    const user = await prisma.user.create({
      data: {
        email: `seat.${role}.${Math.random()}@example.com`,
        password: 'x',
        tenantId: fx.tenantId,
        role,
        allowedPages,
        allowedLocationIds,
      },
    });
    return sign({
      sub: user.id,
      email: user.email,
      role,
      tenantId: fx.tenantId,
    });
  };

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] })
      .overrideGuard(ThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();
    app = mod.createNestApplication<NestExpressApplication>();
    // As in main.ts: a guest list is bigger than the usual request.
    app.useBodyParser('json', { limit: '15mb' });
    app.use(cookieParser());
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );
    // One server for all of them: hundreds of guests ask at once below.
    await app.listen(0);
    prisma = app.get(PrismaService);
    const jwt = app.get(JwtService);
    sign = (user) => jwt.sign(user);
    fx = await seedConcurrencyTenant(prisma, jwt);
    other = await seedConcurrencyTenant(prisma, jwt);
  }, 60_000);

  afterAll(async () => {
    for (const t of [fx, other])
      if (t)
        await prisma.seatingPlan.deleteMany({
          where: { tenantId: t.tenantId },
        });
    await queuesReady(app);
    await app.close();
  });

  const wedding = [
    { name: 'Priya Patel', party: 'Patel family', table: '1', note: 'Bride' },
    { name: 'Ravi Patel', party: 'Patel family', table: 'Table 1' },
    { name: 'Anaya Shah', party: 'patel family ', table: '2' },
    { name: 'John Smith', table: 'Terrace', extra: 2 },
    { name: 'John Smith', party: 'Smith Durban', table: '2' },
    { name: 'Mary Jones', note: 'Do not seat near John' },
  ];

  it('shows a guest their own table and where the family sits', async () => {
    const p = await make({ tables: 2, seats: 4, eventDate: null });
    expect(p.tables.map((t) => t.name)).toEqual(['Table 1', 'Table 2']);
    expect(p.url).toMatch(new RegExp(`/seat/${p.code}$`));
    const res = await bring(p, wedding).expect(200);
    expect(res.body).toEqual({ added: 6, tables: 1 });

    const page = await open('get', `/seat/${p.code}`).expect(200);
    expect(page.body).toMatchObject({ title: 'Priya & Ravi', open: true });

    const me = await find(p, 'priya patel');
    expect(me).toMatchObject({
      status: 'found',
      name: 'Priya Patel',
      people: 3,
    });
    expect(me.tables.map((t) => [t.name, t.guests.map((g) => g.name)])).toEqual(
      [
        ['Table 1', ['Priya Patel', 'Ravi Patel']],
        ['Table 2', ['Anaya Shah']],
      ],
    );
    // Her cousin sees the same family, own table first.
    expect((await find(p, 'anaya')).tables[0].name).toBe('Table 2');
    // The whole family at once.
    expect(await find(p, 'Patel family')).toMatchObject({
      status: 'found',
      name: 'Patel family',
    });
    // Two people with one name are told apart.
    const two = await find(p, 'john smith');
    expect(two.status).toBe('choose');
    expect(two.choices.map((c) => c.hint).sort()).toEqual([
      'Smith Durban',
      'Terrace',
    ]);
    const picked = await open('post', `/seat/${p.code}/guest`)
      .send({ token: two.choices.find((c) => c.hint === 'Terrace')!.token })
      .expect(200);
    expect(picked.body).toMatchObject({
      people: 3,
      tables: [{ name: 'Terrace' }],
    });
    // A slip of the thumb asks first.
    expect((await find(p, 'mery jones')).status).toBe('choose');
    // On the list without a table yet.
    expect((await find(p, 'mary jones')).tables[0].name).toBeNull();
    expect(await find(p, 'Somebody Else')).toEqual({ status: 'none' });
  });

  it('never tells a guest what is not theirs to know', async () => {
    const p = await make({ tables: 2 });
    await bring(p, wedding).expect(200);
    const seen: string[] = [];
    for (const name of ['priya patel', 'john smith', 'mary jones', 'patel'])
      seen.push(JSON.stringify(await find(p, name)));
    seen.push(JSON.stringify((await open('get', `/seat/${p.code}`)).body));
    const all = seen.join();
    expect(all).not.toMatch(/Bride|Do not seat|tenantId|planId/);
    for (const g of p.guests) expect(all).not.toContain(g.id);
    expect((await find(p, 'priya patel')).tablemates).toEqual([]);
    await http('patch', `/seating/${p.id}`)
      .send({ showTablemates: true })
      .expect(200);
    expect((await find(p, 'anaya shah')).tablemates).toEqual(['John Smith']);
    // The whole list cannot be asked for.
    for (const name of ['', ' ', 'a', '%', '*', '_'])
      expect(await find(p, name)).toEqual({ status: 'none' });
    await bring(
      p,
      Array.from({ length: 30 }, (_, i) => ({
        name: `Sam ${'abcdefghijklmnopqrstuvwxyzabcd'[i]}x${i}`,
      })),
    );
    expect(await find(p, 'sam')).toEqual({ status: 'many' });
    // A token of another list opens nothing here.
    const q = await make();
    const mine = await find(p, 'priya patel');
    const wrong = await open('post', `/seat/${q.code}/guest`).send({
      token: mine.token,
    });
    expect(wrong.body).toEqual({ status: 'none' });
    await open('post', `/seat/${q.code}/arrive`)
      .send({ token: mine.token })
      .expect(404);
  });

  it('marks who has arrived, alone or as a family', async () => {
    const p = await make({ tables: 2 });
    await bring(p, wedding).expect(200);
    const { token } = await find(p, 'priya patel');
    const arrive = (body: object) =>
      open('post', `/seat/${p.code}/arrive`).send({ token, ...body });
    const one = await arrive({}).expect(200);
    expect(one.body).toMatchObject({ arrived: true, familyArrived: false });
    const all = await arrive({ everyone: true }).expect(200);
    expect(all.body).toMatchObject({ arrived: true, familyArrived: true });
    const live = await http('get', `/seating/${p.id}/arrivals`).expect(200);
    expect(
      Object.keys((live.body as { arrived: object }).arrived),
    ).toHaveLength(3);
    // The door can undo it, and the finder can go without it.
    const ids = (await plan(p.id)).guests.map((g) => g.id);
    await http('post', `/seating/${p.id}/guests/change`)
      .send({ ids, arrived: false })
      .expect(200);
    expect((await plan(p.id)).guests.every((g) => !g.arrivedAt)).toBe(true);
    await http('patch', `/seating/${p.id}`)
      .send({ checkIn: false })
      .expect(200);
    await arrive({}).expect(404);
  });

  it('shows a change at once and closes when the event is over', async () => {
    const p = await make({ tables: 3 });
    await bring(p, wedding).expect(200);
    expect((await find(p, 'mary jones')).tables[0].name).toBeNull();
    const now = await plan(p.id);
    const mary = now.guests.find((g) => g.name === 'Mary Jones')!;
    await http('patch', `/seating/${p.id}/guests/${mary.id}`)
      .send({ tableId: now.tables[2].id, name: 'Mary Naidoo' })
      .expect(200);
    expect((await find(p, 'mary naidoo')).tables[0].name).toBe('Table 3');
    expect((await find(p, 'mary jones')).status).toBe('none');

    const ago = (days: number) =>
      new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
    await http('patch', `/seating/${p.id}`)
      .send({ eventDate: ago(1) })
      .expect(200);
    expect((await find(p, 'mary naidoo')).status).toBe('found');
    await http('patch', `/seating/${p.id}`)
      .send({ eventDate: ago(5) })
      .expect(200);
    await open('post', `/seat/${p.code}/find`)
      .send({ name: 'mary naidoo' })
      .expect(404);
    expect((await open('get', `/seat/${p.code}`)).body).toMatchObject({
      open: false,
    });
    await http('patch', `/seating/${p.id}`)
      .send({ eventDate: null, open: false })
      .expect(200);
    await open('post', `/seat/${p.code}/find`)
      .send({ name: 'mary naidoo' })
      .expect(404);
  });

  it('seats everyone, families together, and says who does not fit', async () => {
    const p = await make({ tables: 2, seats: 4 });
    await bring(p, [
      ...['A', 'B', 'C'].map((n) => ({ name: `${n} Nkosi`, party: 'Nkosi' })),
      ...['D', 'E', 'F', 'G'].map((n) => ({
        name: `${n} Botha`,
        party: 'Botha',
      })),
      { name: 'Solo One' },
      { name: 'Solo Two' },
    ]).expect(200);
    const res = await http('post', `/seating/${p.id}/seat-everyone`).expect(
      200,
    );
    expect(res.body).toEqual({ seated: 8, left: 1 });
    const { guests } = await plan(p.id);
    const at = (s: string) =>
      new Set(guests.filter((g) => g.name.endsWith(s)).map((g) => g.tableId));
    expect(at('Nkosi').size).toBe(1);
    expect(at('Botha').size).toBe(1);
  });

  it('adds, renames and removes tables without losing guests', async () => {
    const p = await make({ tables: 1, tableWord: 'Row' });
    await http('post', `/seating/${p.id}/tables`)
      .send({ count: 2, seats: 6 })
      .expect(201);
    await http('post', `/seating/${p.id}/tables`)
      .send({ name: '2', seats: 6 })
      .expect(409);
    await bring(p, [{ name: 'Zed Zulu', table: 'row 3' }]).expect(200);
    const now = await plan(p.id);
    expect(now.tables.map((t) => t.name)).toEqual(['Row 1', 'Row 2', 'Row 3']);
    const [one, , three] = now.tables;
    await http('patch', `/seating/${p.id}/tables/${three.id}`)
      .send({ name: 'Row 1' })
      .expect(409);
    await http('patch', `/seating/${p.id}/tables/${three.id}`)
      .send({ name: 'Family row', place: 'At the front' })
      .expect(200);
    expect((await find(p, 'zed')).tables[0]).toMatchObject({
      name: 'Family row',
      place: 'At the front',
    });
    await http('delete', `/seating/${p.id}/tables/${three.id}`).expect(200);
    await http('delete', `/seating/${p.id}/tables/${one.id}`).expect(200);
    expect((await find(p, 'zed')).tables[0].name).toBeNull();
  });

  it('keeps businesses, branches and roles apart', async () => {
    const p = await make({ tables: 1 });
    await bring(p, wedding).expect(200);
    const { guests, tables } = await plan(p.id);
    const theirs = await make({ tables: 1 }, other.ownerToken);
    const as = other.ownerToken;
    for (const [method, path, body] of [
      ['get', `/seating/${p.id}`],
      ['get', `/seating/${p.id}/arrivals`],
      ['patch', `/seating/${p.id}`, { title: 'x' }],
      ['delete', `/seating/${p.id}`],
      ['post', `/seating/${p.id}/tables`, { count: 1, seats: 1 }],
      ['patch', `/seating/${p.id}/tables/${tables[0].id}`, { seats: 1 }],
      ['delete', `/seating/${p.id}/tables/${tables[0].id}`],
      ['post', `/seating/${p.id}/guests`, { name: 'x' }],
      ['post', `/seating/${p.id}/guests/import`, { rows: [{ name: 'x' }] }],
      [
        'post',
        `/seating/${p.id}/guests/change`,
        { ids: [guests[0].id], arrived: true },
      ],
      ['post', `/seating/${p.id}/guests/remove`, { ids: [guests[0].id] }],
      ['post', `/seating/${p.id}/seat-everyone`],
      ['patch', `/seating/${p.id}/guests/${guests[0].id}`, { name: 'x' }],
      // Through their own list.
      ['patch', `/seating/${theirs.id}/guests/${guests[0].id}`, { name: 'x' }],
      ['patch', `/seating/${theirs.id}/tables/${tables[0].id}`, { seats: 1 }],
      [
        'post',
        `/seating/${theirs.id}/guests`,
        { name: 'x', tableId: tables[0].id },
      ],
    ] as const)
      expect([path, (await http(method, path, as).send(body)).status]).toEqual([
        path,
        404,
      ]);
    await http('post', `/seating/${theirs.id}/guests/remove`, as).send({
      ids: guests.map((g) => g.id),
    });
    await http('delete', `/seating/${theirs.id}/tables/${tables[0].id}`, as);
    const after = await plan(p.id);
    expect(after.guests).toEqual(guests);
    expect(after.tables).toEqual(tables);
    // Nothing of another business may be linked.
    for (const link of [
      { locationId: other.locationId },
      { serviceId: other.apptServiceId },
      { mapUrl: 'https://evil.test/x.png' },
    ])
      await http('patch', `/seating/${p.id}`).send(link).expect(400);

    await open('get', `/seating/${p.id}`).expect(401);
    await http('get', '/seating', await member('STAFF', ['my-desk'])).expect(
      403,
    );
    await http(
      'get',
      '/seating',
      await member('MANAGER', ['appointments']),
    ).expect(403);
    await http('get', '/seating', await member('MANAGER', ['check-in'])).expect(
      200,
    );

    // Someone of one branch sees and makes lists of that branch only.
    const second = await prisma.location.create({
      data: { tenantId: fx.tenantId, name: 'Second', timezone: 'UTC' },
    });
    const branch = await member('MANAGER', ['service-desk'], [second.id]);
    await http('get', `/seating/${p.id}`, branch).expect(404);
    expect((await http('get', '/seating', branch)).body).toEqual([]);
    const own = await make({}, branch);
    expect(
      await prisma.seatingPlan.findUnique({ where: { id: own.id } }),
    ).toMatchObject({ locationId: second.id });
    await http('post', '/seating', branch)
      .send({ title: 'x', locationId: fx.locationId })
      .expect(403);
  });

  it('refuses nonsense', async () => {
    const p = await make();
    for (const body of [
      {},
      { title: '' },
      { title: 'x', tables: -1 },
      { title: 'x', tables: 9999 },
      { title: 'x', eventDate: 'soon' },
      { title: 'x', tenantId: other.tenantId },
    ])
      await http('post', '/seating').send(body).expect(400);
    for (const rows of [
      [],
      [{ name: 5 }],
      [{ name: ' ' }],
      [{ name: 'x', extra: -1 }],
      'x',
    ])
      await bring(p, rows as object[]).expect(400);
    await open('get', '/seat/nosuch1').expect(404);
    await open('post', `/seat/${p.code}/find`)
      .send({ name: { a: 1 } })
      .expect(400);
    await open('post', `/seat/${p.code}/find`)
      .send({ name: 'x'.repeat(500) })
      .expect(400);
  });

  it('holds a very big wedding while everyone looks at once', async () => {
    const p = await make({ tables: 300, seats: 12 });
    const rows = Array.from({ length: 3000 }, (_, i) => ({
      name: `Guest${String.fromCharCode(97 + (i % 26))} Surname${i}`,
      party: `Family ${Math.floor(i / 4)}`,
    }));
    await bring(p, rows).expect(200);
    await bring(p, [{ name: 'One Too Many' }]).expect(400);
    const seat = await http('post', `/seating/${p.id}/seat-everyone`).expect(
      200,
    );
    expect(seat.body).toEqual({ seated: 3000, left: 0 });
    const names = Array.from({ length: 300 }, (_, i) => rows[i * 10].name);
    const start = Date.now();
    const got = await Promise.all(names.map((n) => find(p, n)));
    expect(got.map((g) => g.name)).toEqual(names);
    expect(got.every((g) => g.tables.length === 1 && g.people === 4)).toBe(
      true,
    );
    await Promise.all(
      got.map((g) =>
        open('post', `/seat/${p.code}/arrive`)
          .send({ token: g.token, everyone: true })
          .expect(200),
      ),
    );
    expect(Date.now() - start).toBeLessThan(20_000);
    const came = await prisma.seatingGuest.count({
      where: { planId: p.id, arrivedAt: { not: null } },
    });
    expect(came).toBe(
      new Set(names.map((_, i) => Math.floor((i * 10) / 4))).size * 4,
    );
  }, 60_000);

  it('never adds past the limit when several people add at once', async () => {
    const p = await make();
    await Promise.all(
      Array.from({ length: 6 }, () =>
        bring(
          p,
          Array.from({ length: 700 }, (_, i) => ({ name: `P${i} Q` })),
        ),
      ),
    );
    expect(await prisma.seatingGuest.count({ where: { planId: p.id } })).toBe(
      2800,
    );
  }, 60_000);
});
