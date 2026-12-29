import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { finderWords, plainNumber } from '@yq/shared';
import { randomBytes, randomUUID } from 'crypto';
import { cleanPhone } from '../common/phone-input';
import { assertTenantOwns } from '../common/tenant-ownership';
import { decryptMany, encryptFields } from '../crypto/field-crypto';
import {
  type BranchScopedUser,
  assertMayChange,
  branchToSave,
  scopeWhere,
} from '../membership/branch-scope.util';
import { LOOK_FIELDS, tenantLook } from '../email/tenant-look';
import { PrismaService } from '../prisma/prisma.service';
import { portalUrl } from '../utils/portal-url';
import { autoSeat, numberSeats } from './auto-seat';
import type {
  AddGuestDto,
  AddTablesDto,
  ChangeGuestsDto,
  CopySeatingPlanDto,
  CreateSeatingPlanDto,
  ImportGuestsDto,
  SaveGuestDto,
  SaveTableDto,
  SeatingPlanDto,
} from './dto/seating.dto';
import { plainName } from './find-guest';
import { MAX_GUESTS, MAX_PLANS, MAX_TABLES } from './seating.limits';

type Tx = Prisma.TransactionClient;
export type Who = BranchScopedUser & { tenantId: string };
type ListPlan = {
  tableWord: string;
  kind: string;
  findBy: string;
  meals: string[];
  /** Where the event is, for phone numbers without a country. */
  zone?: string | null;
};

/** Easy to read from a banner: no 0/O, 1/l/i. */
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const randomText = (length: number) =>
  Array.from(randomBytes(length), (b) => LETTERS[b % LETTERS.length]).join('');
export const newToken = () => randomBytes(18).toString('base64url');

/** For people who get a code of their own: "K7M-2QX" is easy to read out. */
const newCode = () => `${randomText(3)}-${randomText(3)}`.toUpperCase();

const clean = (text: string | null | undefined): string | null =>
  text?.replace(/\s+/g, ' ').trim() || null;
const day = (text: string | null | undefined) =>
  text ? new Date(`${text}T00:00:00Z`) : null;
export const dayText = (date: Date | null) =>
  date?.toISOString().slice(0, 10) ?? null;
/** "1", "Table 1" and "TABLE 1" are the same table. */
const tableKey = (name: string, word: string) => {
  const plain = plainName(name);
  const start = `${plainName(word)} `;
  return plain.startsWith(start) ? plain.slice(start.length) : plain;
};

const freshCode = (taken: Set<string>): string => {
  for (;;) {
    const code = newCode();
    const plain = plainNumber(code);
    if (taken.has(plain)) continue;
    taken.add(plain);
    return code;
  }
};
/** Each meal once, as it was written first. */
const mealList = (meals: string[]) => {
  const names = meals.flatMap((m) => clean(m) ?? []);
  const lower = names.map((n) => n.toLowerCase());
  return names.filter((_, i) => lower.indexOf(lower[i]) === i);
};
/** "chicken" in a list is the "Chicken" on the menu. */
export const sameMeal = (meals: string[], meal: string | null | undefined) =>
  meals.find((m) => m.toLowerCase() === clean(meal)?.toLowerCase()) ?? null;

/** With the country, so one tap opens WhatsApp. An odd number stays as it was given. */
const phoneOf = (phone: string | null | undefined, zone?: string | null) => {
  const given = clean(phone);
  if (!given) return null;
  try {
    return cleanPhone(given, zone);
  } catch {
    return given;
  }
};

/** What a person says about coming, however it reached the team. */
const guestFields = (
  plan: ListPlan,
  dto: SaveGuestDto,
  before?: string | null,
) => ({
  ...(dto.phone !== undefined && { phone: phoneOf(dto.phone, plan.zone) }),
  ...(dto.meal !== undefined && { meal: sameMeal(plan.meals, dto.meal) }),
  ...(dto.extraMeals !== undefined && {
    extraMeals: dto.extraMeals.map((m) => sameMeal(plan.meals, m) ?? ''),
  }),
  ...(dto.diet !== undefined &&
    encryptFields('SeatingGuest', { diet: clean(dto.diet) })),
  ...(dto.reply !== undefined && {
    reply: dto.reply || null,
    ...((dto.reply || null) !== (before ?? null) && {
      repliedAt: dto.reply ? new Date() : null,
    }),
    ...(dto.reply === 'no' && { tableId: null, seat: null }),
  }),
});

const GUEST_FIELDS = {
  id: true,
  name: true,
  party: true,
  tableId: true,
  seat: true,
  extra: true,
  note: true,
  arrivedAt: true,
  ref: true,
  phone: true,
  readyAt: true,
  invitedAt: true,
  reply: true,
  repliedAt: true,
  mayBring: true,
  meal: true,
  extraMeals: true,
  diet: true,
} as const;

/** What the team does: the list, the tables and who sits where. */
@Injectable()
export class SeatingService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: Who) {
    const plans = await this.prisma.seatingPlan.findMany({
      where: scopeWhere(user, { tenantId: user.tenantId }),
      include: {
        location: { select: { name: true } },
        _count: { select: { guests: true, tables: true } },
      },
      orderBy: [{ eventDate: 'desc' }, { createdAt: 'desc' }],
    });
    return plans.map(({ _count, eventDate, replyBy: _r, ...p }) => ({
      id: p.id,
      code: p.code,
      kind: p.kind,
      title: p.title,
      subtitle: p.subtitle,
      open: p.open,
      tableWord: p.tableWord,
      location: p.location,
      eventDate: dayText(eventDate),
      guests: _count.guests,
      tables: _count.tables,
    }));
  }

  /** The plan, when this person may see it. */
  private async find(user: Who, id: string, change = false) {
    const plan = await this.prisma.seatingPlan.findFirst({
      where: scopeWhere(user, { id, tenantId: user.tenantId }),
    });
    if (!plan)
      throw new NotFoundException('This list does not exist any more.');
    if (change) assertMayChange(user, plan);
    return plan;
  }

  async get(user: Who, id: string) {
    const plan = await this.find(user, id);
    const [tables, guests, tenant] = await Promise.all([
      this.prisma.seatingTable.findMany({
        where: { planId: id },
        select: { id: true, name: true, seats: true, place: true },
        orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      }),
      this.prisma.seatingGuest.findMany({
        where: { planId: id },
        select: GUEST_FIELDS,
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
      }),
      this.prisma.tenant.findUnique({
        where: { id: user.tenantId },
        select: { ...LOOK_FIELDS, subdomain: true, customPortalDomain: true },
      }),
    ]);
    const { tenantId: _t, eventDate, replyBy, hostToken, ...rest } = plan;
    const look = tenantLook(null, tenant);
    const site = portalUrl(tenant);
    return {
      ...rest,
      eventDate: dayText(eventDate),
      replyBy: dayText(replyBy),
      business: look.name,
      color: plan.color ?? look.color,
      ownColor: plan.color,
      logoUrl: look.logoUrl,
      url: `${site}/seat/${plan.code}`,
      // After the #, so the secret never reaches a server log.
      hostUrl: hostToken ? `${site}/host/${plan.code}#${hostToken}` : null,
      tables,
      guests: decryptMany('SeatingGuest', guests),
    };
  }

  /** Only who has come, for screens that keep looking. */
  async arrivals(user: Who, id: string) {
    const plan = await this.find(user, id);
    const rows = await this.prisma.seatingGuest.findMany({
      where: { planId: id, arrivedAt: { not: null } },
      select: { id: true, arrivedAt: true },
    });
    return {
      updatedAt: plan.updatedAt,
      arrived: Object.fromEntries(rows.map((r) => [r.id, r.arrivedAt])),
    };
  }

  private async fields(user: Who, dto: SeatingPlanDto) {
    await assertTenantOwns(this.prisma, user.tenantId, {
      locationId: dto.locationId,
      serviceId: dto.serviceId,
    });
    for (const url of [dto.mapUrl, dto.coverUrl])
      if (
        url &&
        !url.startsWith(`/uploads/public/${user.tenantId}/`) &&
        !(
          url.startsWith('https://') &&
          url.includes(`/public/${user.tenantId}/`)
        )
      )
        throw new BadRequestException('Upload the picture again.');
    return {
      ...(dto.kind !== undefined && { kind: dto.kind }),
      ...(dto.findBy !== undefined && { findBy: dto.findBy }),
      ...(dto.color !== undefined && { color: dto.color || null }),
      ...(dto.coverUrl !== undefined && { coverUrl: dto.coverUrl || null }),
      ...(dto.showBusiness !== undefined && { showBusiness: dto.showBusiness }),
      ...(dto.replies !== undefined && { replies: dto.replies }),
      ...(dto.replyBy !== undefined && { replyBy: day(dto.replyBy) }),
      ...(dto.meals !== undefined && { meals: mealList(dto.meals) }),
      ...(dto.tablesLater !== undefined && { tablesLater: dto.tablesLater }),
      ...(dto.title !== undefined && { title: clean(dto.title) ?? 'Event' }),
      ...(dto.subtitle !== undefined && { subtitle: clean(dto.subtitle) }),
      ...(dto.eventDate !== undefined && { eventDate: day(dto.eventDate) }),
      ...(dto.welcome !== undefined && {
        welcome: dto.welcome?.trim() || null,
      }),
      ...(dto.tableWord !== undefined && {
        tableWord: clean(dto.tableWord) ?? 'Table',
      }),
      ...(dto.showTablemates !== undefined && {
        showTablemates: dto.showTablemates,
      }),
      ...(dto.checkIn !== undefined && { checkIn: dto.checkIn }),
      ...(dto.open !== undefined && { open: dto.open }),
      ...(dto.mapUrl !== undefined && { mapUrl: dto.mapUrl || null }),
      ...(dto.serviceId !== undefined && { serviceId: dto.serviceId || null }),
    };
  }

  async create(user: Who, dto: CreateSeatingPlanDto) {
    const { tenantId } = user;
    const locationId = branchToSave(user, dto.locationId ?? null);
    const data = await this.fields(user, { ...dto, locationId });
    const words = finderWords(dto.kind ?? 'wedding');
    const word = clean(dto.tableWord) ?? words.spot;
    if (
      (await this.prisma.seatingPlan.count({ where: { tenantId } })) >=
      MAX_PLANS
    )
      throw new BadRequestException(
        `You have ${MAX_PLANS} lists. Delete one that is over first.`,
      );
    for (let attempt = 0; ; attempt++) {
      try {
        const plan = await this.prisma.seatingPlan.create({
          data: {
            ...data,
            tableWord: word,
            findBy: dto.findBy ?? words.findBy,
            checkIn: dto.checkIn ?? words.checkIn,
            title: clean(dto.title) ?? 'Event',
            tenantId,
            locationId,
            code: randomText(7),
            tables: {
              create: Array.from({ length: dto.tables ?? 0 }, (_, i) => ({
                tenantId,
                name: `${word} ${i + 1}`,
                seats: dto.seats ?? words.seats ?? 500,
                sortOrder: i,
              })),
            },
          },
          select: { id: true, code: true },
        });
        return plan;
      } catch (err) {
        if (!isTaken(err) || attempt > 3) throw err;
      }
    }
  }

  async update(user: Who, id: string, dto: SeatingPlanDto) {
    await this.find(user, id, true);
    const data = await this.fields(user, dto);
    const locationId =
      dto.locationId === undefined
        ? undefined
        : branchToSave(user, dto.locationId || null);
    await this.prisma.seatingPlan.update({
      where: { id },
      data: { ...data, locationId, updatedAt: new Date() },
    });
    if (dto.findBy === 'code') await this.giveCodes(user, id);
    return this.get(user, id);
  }

  /** Everyone without a number gets a code, when that is what they type. */
  private giveCodes(user: Who, id: string) {
    return this.change(user, id, async (tx) => {
      const without = await tx.seatingGuest.findMany({
        where: { planId: id, ref: null },
        select: { id: true },
      });
      const taken = new Set(
        (
          await tx.seatingGuest.findMany({
            where: { planId: id, ref: { not: null } },
            select: { ref: true },
          })
        ).map((g) => plainNumber(g.ref)),
      );
      for (const g of without)
        await tx.seatingGuest.update({
          where: { id: g.id },
          data: { ref: freshCode(taken) },
        });
    });
  }

  /** The private link for the hosts. A new one makes the old one stop. */
  async hostLink(user: Who, id: string, on: boolean) {
    await this.find(user, id, true);
    await this.prisma.seatingPlan.update({
      where: { id },
      data: { hostToken: on ? newToken() : null },
    });
    return this.get(user, id);
  }

  /** The same event again, for the next couple or the next year. */
  async copy(user: Who, id: string, dto: CopySeatingPlanDto) {
    const old = await this.find(user, id, true);
    const [tables, guests] = await Promise.all([
      this.prisma.seatingTable.findMany({ where: { planId: id } }),
      dto.guests
        ? this.prisma.seatingGuest.findMany({ where: { planId: id } })
        : [],
    ]);
    const made = await this.create(user, {
      title: dto.title,
      eventDate: dto.eventDate ?? null,
      kind: old.kind,
      findBy: old.findBy,
      tableWord: old.tableWord,
      subtitle: old.subtitle,
      welcome: old.welcome,
      color: old.color,
      coverUrl: old.coverUrl,
      mapUrl: old.mapUrl,
      showBusiness: old.showBusiness,
      showTablemates: old.showTablemates,
      checkIn: old.checkIn,
      replies: old.replies,
      meals: old.meals,
      tablesLater: old.tablesLater,
      locationId: old.locationId,
      serviceId: old.serviceId,
      tables: 0,
    });
    if (!made) throw new ConflictException('Not copied. Please try again.');
    const ids = new Map(tables.map((t) => [t.id, randomUUID()]));
    await this.change(user, made.id, async (tx) => {
      await tx.seatingTable.createMany({
        data: tables.map((t) => ({
          ...t,
          id: ids.get(t.id)!,
          planId: made.id,
        })),
      });
      await tx.seatingGuest.createMany({
        data: guests.map((g) => ({
          tenantId: g.tenantId,
          planId: made.id,
          token: newToken(),
          name: g.name,
          party: g.party,
          tableId: g.tableId && ids.get(g.tableId),
          seat: g.seat,
          extra: g.mayBring ?? g.extra,
          note: g.note,
          ref: g.ref,
          phone: g.phone,
        })),
      });
    });
    return made;
  }

  async remove(user: Who, id: string) {
    await this.find(user, id, true);
    await this.prisma.seatingPlan.delete({ where: { id } });
    return { ok: true };
  }

  /** One change at a time per list, so counts and names stay right. */
  private async change<T>(
    user: Who,
    id: string,
    fn: (tx: Tx, plan: ListPlan) => Promise<T>,
  ): Promise<T> {
    const plan = await this.find(user, id, true);
    const place = await this.prisma.location.findFirst({
      where: {
        tenantId: user.tenantId,
        ...(plan.locationId && { id: plan.locationId }),
      },
      select: { timezone: true },
      orderBy: { createdAt: 'asc' },
    });
    return this.prisma.$transaction(
      async (tx) => {
        const { count } = await tx.seatingPlan.updateMany({
          where: { id },
          data: { updatedAt: new Date() },
        });
        if (!count)
          throw new NotFoundException('This list does not exist any more.');
        return fn(tx, { ...plan, zone: place?.timezone });
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
  }

  async addTables(user: Who, id: string, dto: AddTablesDto) {
    return this.change(user, id, async (tx, { tableWord }) => {
      const have = await tx.seatingTable.findMany({
        where: { planId: id },
        select: { name: true, sortOrder: true },
      });
      const taken = new Set(have.map((t) => tableKey(t.name, tableWord)));
      const names: string[] = [];
      const name = clean(dto.name);
      if (name) {
        if (taken.has(tableKey(name, tableWord)))
          throw new ConflictException(`There already is a ${name}.`);
        names.push(name);
      } else
        for (let n = 1; names.length < (dto.count ?? 1); n++)
          if (!taken.has(String(n))) names.push(`${tableWord} ${n}`);
      if (have.length + names.length > MAX_TABLES)
        throw new BadRequestException(
          `One list can hold ${MAX_TABLES} tables.`,
        );
      const last = Math.max(-1, ...have.map((t) => t.sortOrder));
      await tx.seatingTable.createMany({
        data: names.map((n, i) => ({
          tenantId: user.tenantId,
          planId: id,
          name: n,
          seats: dto.seats,
          place: clean(dto.place),
          sortOrder: last + 1 + i,
        })),
      });
      return { added: names.length };
    });
  }

  async saveTable(user: Who, id: string, tableId: string, dto: SaveTableDto) {
    return this.change(user, id, async (tx) => {
      try {
        const { count } = await tx.seatingTable.updateMany({
          where: { id: tableId, planId: id },
          data: {
            name: clean(dto.name) ?? undefined,
            seats: dto.seats,
            place: dto.place === undefined ? undefined : clean(dto.place),
          },
        });
        if (!count) throw new NotFoundException('This table is gone.');
      } catch (err) {
        if (isTaken(err))
          throw new ConflictException(`There already is a ${dto.name}.`);
        throw err;
      }
      return { ok: true };
    });
  }

  async removeTable(user: Who, id: string, tableId: string) {
    return this.change(user, id, async (tx) => {
      await tx.seatingTable.deleteMany({ where: { id: tableId, planId: id } });
      return { ok: true };
    });
  }

  private async assertTable(tx: Tx, id: string, tableId?: string | null) {
    if (!tableId) return;
    const found = await tx.seatingTable.count({
      where: { id: tableId, planId: id },
    });
    if (!found) throw new NotFoundException('This table is gone.');
  }

  private async assertRoom(tx: Tx, id: string, more: number) {
    const have = await tx.seatingGuest.count({ where: { planId: id } });
    if (have + more > MAX_GUESTS)
      throw new BadRequestException(
        `One list can hold ${MAX_GUESTS} guests. You have ${have}.`,
      );
  }

  async addGuest(user: Who, id: string, dto: AddGuestDto) {
    const name = clean(dto.name);
    if (!name) throw new BadRequestException('Enter a name.');
    return this.change(user, id, async (tx, plan) => {
      await this.assertRoom(tx, id, 1);
      await this.assertTable(tx, id, dto.tableId);
      const taken = await this.assertNumbers(tx, id, [dto.ref]);
      const row = await tx.seatingGuest.create({
        data: {
          ...guestFields(plan, dto),
          ref:
            clean(dto.ref) ??
            (plan.findBy === 'code' ? freshCode(taken) : null),
          tenantId: user.tenantId,
          planId: id,
          token: newToken(),
          name,
          party: clean(dto.party),
          tableId: dto.tableId || null,
          seat: clean(dto.seat),
          extra: dto.extra ?? 0,
          note: clean(dto.note),
        },
        select: GUEST_FIELDS,
      });
      return decryptMany('SeatingGuest', [row])[0];
    });
  }

  /** Two people with one number would see each other's place. */
  private async assertNumbers(
    tx: Tx,
    id: string,
    refs: (string | null | undefined)[],
    except?: string,
  ): Promise<Set<string>> {
    const rows = await tx.seatingGuest.findMany({
      where: {
        planId: id,
        ref: { not: null },
        ...(except && { id: { not: except } }),
      },
      select: { ref: true },
    });
    const taken = new Set(rows.map((r) => plainNumber(r.ref)));
    const twice = new Set<string>();
    for (const ref of refs) {
      const plain = plainNumber(ref);
      if (!plain) continue;
      if (taken.has(plain)) twice.add(clean(ref)!);
      taken.add(plain);
    }
    if (twice.size)
      throw new ConflictException(
        `More than one person has the number ${[...twice].slice(0, 5).join(', ')}. Each number can be on the list once.`,
      );
    return taken;
  }

  async saveGuest(user: Who, id: string, guestId: string, dto: SaveGuestDto) {
    return this.change(user, id, async (tx, plan) => {
      await this.assertTable(tx, id, dto.tableId);
      if (dto.ref) await this.assertNumbers(tx, id, [dto.ref], guestId);
      const was = await tx.seatingGuest.findFirst({
        where: { id: guestId, planId: id },
        select: { extra: true, reply: true },
      });
      const text = (v: string | null | undefined) =>
        v === undefined ? undefined : clean(v);
      const { count } = await tx.seatingGuest.updateMany({
        where: { id: guestId, planId: id },
        data: {
          name: clean(dto.name) ?? undefined,
          party: text(dto.party),
          tableId: dto.tableId === undefined ? undefined : dto.tableId || null,
          seat: text(dto.seat),
          extra: dto.extra,
          note: text(dto.note),
          ref: text(dto.ref),
          ...guestFields(plan, dto, was?.reply),
          // The team decides anew how many may come along.
          ...(dto.extra !== undefined &&
            dto.extra !== was?.extra && { mayBring: null }),
        },
      });
      if (!count) throw new NotFoundException('This guest is not on the list.');
      return { ok: true };
    });
  }

  async changeGuests(user: Who, id: string, dto: ChangeGuestsDto) {
    const where = { id: { in: dto.ids }, planId: id };
    // Someone arriving is not a change to the list, and must never wait for one.
    if (
      dto.arrived !== undefined &&
      dto.tableId === undefined &&
      dto.party === undefined &&
      dto.ready === undefined &&
      dto.invited === undefined
    ) {
      await this.find(user, id, true);
      return this.prisma.seatingGuest.updateMany({
        where: { ...where, arrivedAt: dto.arrived ? null : { not: null } },
        data: { arrivedAt: dto.arrived ? new Date() : null },
      });
    }
    return this.change(user, id, async (tx) => {
      await this.assertTable(tx, id, dto.tableId);
      return tx.seatingGuest.updateMany({
        where,
        data: {
          tableId: dto.tableId === undefined ? undefined : dto.tableId || null,
          party: dto.party === undefined ? undefined : clean(dto.party),
          ...(dto.arrived !== undefined && {
            arrivedAt: dto.arrived ? new Date() : null,
          }),
          ...(dto.ready !== undefined && {
            readyAt: dto.ready ? new Date() : null,
          }),
          ...(dto.invited !== undefined && {
            invitedAt: dto.invited ? new Date() : null,
          }),
        },
      });
    });
  }

  async removeGuests(user: Who, id: string, ids: string[]) {
    return this.change(user, id, (tx) =>
      tx.seatingGuest.deleteMany({ where: { id: { in: ids }, planId: id } }),
    );
  }

  /** A list from a spreadsheet. Tables it names that do not exist are made. */
  async importGuests(user: Who, id: string, dto: ImportGuestsDto) {
    const rows = dto.rows
      .map((r) => ({
        name: clean(r.name),
        party: clean(r.party),
        table: clean(r.table),
        seat: clean(r.seat),
        extra: r.extra ?? 0,
        note: clean(r.note),
        ref: clean(r.ref),
        phone: clean(r.phone),
        meal: clean(r.meal),
        diet: clean(r.diet),
      }))
      .filter((r) => r.name);
    if (!rows.length)
      throw new BadRequestException('There are no names in this list.');
    return this.change(user, id, async (tx, plan) => {
      const { tableWord } = plan;
      const { tenantId } = user;
      if (dto.replace)
        await tx.seatingGuest.deleteMany({ where: { planId: id } });
      await this.assertRoom(tx, id, rows.length);
      const taken = await this.assertNumbers(
        tx,
        id,
        rows.map((r) => r.ref),
      );

      const tables = await tx.seatingTable.findMany({
        where: { planId: id },
        select: { id: true, name: true, place: true, sortOrder: true },
      });
      const first = !(await tx.seatingGuest.count({ where: { planId: id } }));
      const byKey = new Map(
        tables.map((t) => [tableKey(t.name, tableWord), t.id]),
      );
      const fresh = new Map<string, string>();
      const size = new Map<string, number>();
      for (const r of rows)
        if (r.table) {
          const key = tableKey(r.table, tableWord);
          size.set(key, (size.get(key) ?? 0) + 1 + r.extra);
          if (!byKey.has(key) && !fresh.has(key))
            fresh.set(key, /^\d+$/.test(key) ? `${tableWord} ${key}` : r.table);
        }
      // "Hall A" and "Hall B" for everyone: the "Room 1" to "Room 4" this list
      // started with are not real places.
      const unused =
        first && fresh.size === size.size && rows.every((r) => r.table)
          ? tables.filter(
              (t) => !t.place && /^\d+$/.test(tableKey(t.name, tableWord)),
            )
          : [];
      if (unused.length)
        await tx.seatingTable.deleteMany({
          where: { id: { in: unused.map((t) => t.id) } },
        });
      if (tables.length - unused.length + fresh.size > MAX_TABLES)
        throw new BadRequestException(
          `One list can hold ${MAX_TABLES} tables. Check the table column.`,
        );
      let order = Math.max(-1, ...tables.map((t) => t.sortOrder));
      const made = await tx.seatingTable.createManyAndReturn({
        data: [...fresh]
          .sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))
          .map(([key, name]) => ({
            tenantId,
            planId: id,
            name,
            seats: Math.min(
              500,
              Math.max(
                dto.seats ?? finderWords(plan.kind).seats ?? 500,
                size.get(key) ?? 0,
              ),
            ),
            sortOrder: ++order,
          })),
        select: { id: true, name: true },
      });
      for (const t of made) byKey.set(tableKey(t.name, tableWord), t.id);

      await tx.seatingGuest.createMany({
        data: rows.map((r) => ({
          tenantId,
          planId: id,
          token: newToken(),
          name: r.name!,
          party: r.party,
          tableId: r.table
            ? (byKey.get(tableKey(r.table, tableWord)) ?? null)
            : null,
          seat: r.seat,
          extra: r.extra,
          note: r.note,
          ref: r.ref ?? (plan.findBy === 'code' ? freshCode(taken) : null),
          phone: phoneOf(r.phone, plan.zone),
          meal: r.meal && sameMeal(plan.meals, r.meal),
          ...encryptFields('SeatingGuest', { diet: r.diet }),
        })),
      });
      return { added: rows.length, tables: made.length };
    });
  }

  /** Seats everyone who has no table yet, families together. */
  async seatEveryone(user: Who, id: string, numbers = false) {
    return this.change(user, id, async (tx) => {
      const [tables, guests] = await Promise.all([
        tx.seatingTable.findMany({
          where: { planId: id },
          select: { id: true, seats: true },
          orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
        }),
        tx.seatingGuest.findMany({
          // Whoever said no needs no chair.
          where: { planId: id, OR: [{ reply: null }, { reply: 'yes' }] },
          select: {
            id: true,
            party: true,
            tableId: true,
            extra: true,
            seat: true,
          },
          orderBy: { createdAt: 'asc' },
        }),
      ]);
      const { seated, left } = autoSeat(tables, guests);
      const perTable = new Map<string, string[]>();
      for (const [guest, table] of seated)
        perTable.set(table, [...(perTable.get(table) ?? []), guest]);
      for (const [tableId, ids] of perTable)
        await tx.seatingGuest.updateMany({
          where: { id: { in: ids }, planId: id },
          data: { tableId },
        });
      if (numbers)
        for (const [guest, seat] of numberSeats(
          guests.map((g) => ({
            ...g,
            tableId: seated.get(g.id) ?? g.tableId,
          })),
        ))
          await tx.seatingGuest.update({
            where: { id: guest },
            data: { seat },
          });
      return { seated: seated.size, left: left.length };
    });
  }
}

const isTaken = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
