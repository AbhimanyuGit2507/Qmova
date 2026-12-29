import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { finderWords, plainNumber } from '@yq/shared';
import { encryptFields } from '../crypto/field-crypto';
import type { SeatingPlan } from '@prisma/client';
import { LOOK_FIELDS, tenantLook } from '../email/tenant-look';
import { PrismaService } from '../prisma/prisma.service';
import {
  type Indexed,
  findGuests,
  indexGuests,
  nameWords,
  plainName,
} from './find-guest';
import { MAX_ANSWERS, MAX_CHOICES, isOpenByDate } from './seating.limits';
import { dayText, sameMeal } from './seating.service';
import type { ReplyDto } from './dto/seating.dto';

/** Lists kept ready in memory; a wedding asks for the same one all evening. */
const KEEP = 50;

interface ListedGuest {
  token: string;
  name: string;
  party: string | null;
  tableId: string | null;
  ref: string | null;
}

type Plan = SeatingPlan;
const DAY = 86_400_000;

/** Whether it still is this day somewhere on earth. */
const notOver = (day: Date | null) =>
  !day || day.getTime() + 1.5 * DAY > Date.now();

/** Guests may still say whether they come, until the last day for it and the event itself. */
export const takesReplies = (plan: Plan) =>
  finderWords(plan.kind).replies &&
  plan.replies &&
  notOver(plan.replyBy) &&
  notOver(plan.eventDate);

/** With a secret seating plan, tables appear from the day before. */
const tablesShown = (plan: Plan) =>
  !plan.tablesLater ||
  !plan.eventDate ||
  Date.now() > plan.eventDate.getTime() - 1.5 * DAY;

/** Nobody is here weeks before the day. */
const mayArrive = (plan: Plan) =>
  plan.checkIn &&
  (!plan.eventDate || Date.now() > plan.eventDate.getTime() - 1.5 * DAY);

export const isOpen = (plan: { open: boolean; eventDate: Date | null }) =>
  plan.open && isOpenByDate(plan.eventDate);

/** What a guest sees after scanning the banner. Nobody is signed in here. */
@Injectable()
export class FinderService {
  private readonly lists = new Map<
    string,
    { version: number; index: Promise<Indexed<ListedGuest>[]> }
  >();

  constructor(private readonly prisma: PrismaService) {}

  private async plan(code: string) {
    const plan = await this.prisma.seatingPlan.findUnique({
      where: { code: code.trim().toLowerCase().slice(0, 20) },
    });
    if (!plan) throw new NotFoundException('This page does not exist.');
    return plan;
  }

  private async openPlan(code: string) {
    const plan = await this.plan(code);
    if (!isOpen(plan)) throw new NotFoundException('This list is closed.');
    return plan;
  }

  async page(code: string) {
    const plan = await this.plan(code);
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: plan.tenantId },
      select: { ...LOOK_FIELDS, id: true },
    });
    const look = tenantLook(null, tenant);
    return {
      title: plan.title,
      subtitle: plan.subtitle,
      date: dayText(plan.eventDate),
      welcome: plan.welcome,
      tableWord: plan.tableWord,
      kind: plan.kind,
      findBy: plan.findBy,
      replies: takesReplies(plan),
      open: isOpen(plan),
      business: plan.showBusiness ? look.name : null,
      logoUrl: plan.showBusiness ? look.logoUrl : null,
      coverUrl: plan.coverUrl,
      color: plan.color ?? look.color,
      whiteLabel: look.whiteLabel,
    };
  }

  /** The first guest after a change loads the list; the others wait for it. */
  private index(plan: { id: string; updatedAt: Date }) {
    const version = plan.updatedAt.getTime();
    const kept = this.lists.get(plan.id);
    if (kept?.version === version) return kept.index;
    const index = this.prisma.seatingGuest
      .findMany({
        where: { planId: plan.id },
        select: {
          token: true,
          name: true,
          party: true,
          tableId: true,
          ref: true,
        },
      })
      .then(indexGuests);
    const entry = { version, index };
    index.catch(() => {
      if (this.lists.get(plan.id) === entry) this.lists.delete(plan.id);
    });
    this.lists.delete(plan.id);
    this.lists.set(plan.id, entry);
    if (this.lists.size > KEEP)
      this.lists.delete(this.lists.keys().next().value);
    return index;
  }

  async find(code: string, typed: string) {
    const plan = await this.openPlan(code);
    const index = await this.index(plan);
    if (plan.findBy !== 'name') {
      // A number is right or it is not: a near miss is somebody else's.
      const number = plainNumber(typed);
      const hit =
        number.length > 0 &&
        index.find((row) => plainNumber(row.guest.ref) === number);
      return hit
        ? this.show(plan, hit.guest.token)
        : { status: 'none' as const };
    }
    const { guests, sure } = findGuests(index, typed);
    if (!guests.length) return { status: 'none' as const };
    if (guests.length === 1 && sure) return this.show(plan, guests[0].token);

    // "Patel family": all of them came together, so show them all at once.
    const party = plainName(guests[0].party ?? '');
    if (
      sure &&
      party &&
      guests.every((g) => plainName(g.party ?? '') === party) &&
      nameWords(typed).join(' ') === nameWords(party).join(' ')
    )
      return this.show(plan, guests[0].token, true);

    if (guests.length > MAX_CHOICES) return { status: 'many' as const };
    const names = guests.map((g) => plainName(g.name));
    const tables = await this.prisma.seatingTable.findMany({
      where: { planId: plan.id },
      select: { id: true, name: true },
    });
    return {
      status: 'choose' as const,
      choices: guests.map((g, i) => ({
        token: g.token,
        name: g.name,
        // Two people with one name: their family or table tells them apart.
        hint:
          names.filter((n) => n === names[i]).length > 1
            ? (g.party ??
              (tablesShown(plan)
                ? tables.find((t) => t.id === g.tableId)?.name
                : null) ??
              null)
            : null,
      })),
    };
  }

  async pick(code: string, token: string) {
    return this.show(await this.openPlan(code), token);
  }

  private async show(plan: Plan, token: string, asFamily = false) {
    // Whoever types a number sees what belongs to that number, and no names.
    const named = plan.findBy === 'name';
    const shown = tablesShown(plan);
    const asks = takesReplies(plan);
    const me = await this.prisma.seatingGuest.findFirst({
      where: { token, planId: plan.id },
      select: {
        id: true,
        name: true,
        party: true,
        extra: true,
        tableId: true,
        ref: true,
        reply: true,
      },
    });
    if (!me) return { status: 'none' as const };
    const guests = await this.prisma.seatingGuest.findMany({
      where: {
        planId: plan.id,
        OR: [
          { id: me.id },
          ...(named && me.party
            ? [{ party: { equals: me.party, mode: 'insensitive' as const } }]
            : []),
          ...(named && shown && plan.showTablemates && me.tableId
            ? [{ tableId: me.tableId }]
            : []),
        ],
      },
      select: {
        id: true,
        name: true,
        party: true,
        seat: true,
        extra: true,
        arrivedAt: true,
        readyAt: true,
        token: true,
        reply: true,
        mayBring: true,
        meal: true,
        extraMeals: true,
        diet: true,
        tableId: true,
        table: { select: { name: true, place: true, sortOrder: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    const own = plainName(me.party ?? '');
    const related = (g: (typeof guests)[number]) =>
      g.id === me.id || Boolean(own && plainName(g.party ?? '') === own);
    const everyone = guests.filter(related);
    // Someone who does not come is not waited for.
    const family = everyone.filter((g) => g.id === me.id || g.reply !== 'no');
    const tables = [
      ...new Map(
        family.map((g) => [g.tableId, { id: g.tableId, table: g.table }]),
      ).values(),
    ]
      // The guest's own table first, then in the order of the room.
      .sort(
        (a, b) =>
          Number(b.id === me.tableId) - Number(a.id === me.tableId) ||
          (a.table?.sortOrder ?? 1e9) - (b.table?.sortOrder ?? 1e9),
      )
      .map(({ id, table }) => ({
        name: (shown && table?.name) || null,
        place: (shown && table?.place) || null,
        guests: family
          .filter((g) => g.tableId === id)
          .map((g) => ({
            name: named ? g.name : null,
            seat: shown ? g.seat : null,
            extra: g.extra,
            you: !asFamily && g.id === me.id,
          })),
      }));
    return {
      status: 'found' as const,
      token,
      name: asFamily ? me.party! : named ? me.name : (me.ref ?? me.name),
      family: asFamily,
      tables,
      tablemates: guests.filter((g) => !related(g)).map((g) => g.name),
      mapUrl: plan.mapUrl,
      checkIn: mayArrive(plan),
      arrived: family.find((g) => g.id === me.id)!.arrivedAt !== null,
      familyArrived: family.every((g) => g.arrivedAt !== null),
      people: family.reduce((n, g) => n + 1 + g.extra, 0),
      /** The table is known, and shown from the day before. */
      later: !shown,
      ready: finderWords(plan.kind).ready
        ? family.find((g) => g.id === me.id)!.readyAt !== null
        : null,
      coming: me.reply === null ? null : me.reply === 'yes',
      rsvp: asks
        ? {
            by: dayText(plan.replyBy),
            meals: plan.meals,
            // A whole company in one group: they answer one by one.
            people: (everyone.length > MAX_ANSWERS
              ? everyone.filter((g) => g.id === me.id)
              : everyone
            ).map((g) => ({
              token: g.token,
              name: named ? g.name : (me.ref ?? g.name),
              you: !asFamily && g.id === me.id,
              coming: g.reply === null ? null : g.reply === 'yes',
              extra: g.extra,
              most: g.mayBring ?? g.extra,
              meal: g.meal,
              extraMeals: g.extraMeals,
              // Only that something was said: anyone may type a name.
              diet: g.diet !== null,
            })),
          }
        : null,
    };
  }

  /** A guest says who of the family comes, what they eat and who comes along. */
  async reply(code: string, dto: ReplyDto) {
    const plan = await this.openPlan(code);
    if (!takesReplies(plan))
      throw new BadRequestException(
        'You cannot answer here any more. Please tell the people who invited you.',
      );
    await this.prisma.$transaction(
      async (tx) => {
        // One answer at a time for this list, as for every other change to it.
        await tx.seatingPlan.updateMany({
          where: { id: plan.id },
          data: { updatedAt: new Date() },
        });
        const me = await tx.seatingGuest.findFirst({
          where: { token: dto.token, planId: plan.id },
          select: { token: true, party: true },
        });
        if (!me) throw new NotFoundException('This guest is not on the list.');
        const own = plan.findBy === 'name' && me.party;
        const rows = await tx.seatingGuest.findMany({
          where: {
            planId: plan.id,
            token: { in: dto.people.map((p) => p.token) },
            // A guest answers for the family, and for nobody else.
            ...(own ? {} : { AND: [{ token: me.token }] }),
          },
          select: {
            id: true,
            token: true,
            party: true,
            extra: true,
            mayBring: true,
          },
        });
        for (const row of rows) {
          if (
            row.token !== me.token &&
            plainName(row.party ?? '') !== plainName(me.party ?? '')
          )
            continue;
          const said = dto.people.find((p) => p.token === row.token)!;
          const most = row.mayBring ?? row.extra;
          const extra = Math.min(most, said.extra ?? row.extra);
          await tx.seatingGuest.update({
            where: { id: row.id },
            data: said.coming
              ? {
                  reply: 'yes',
                  repliedAt: new Date(),
                  mayBring: most,
                  extra,
                  meal: sameMeal(plan.meals, said.meal),
                  extraMeals: (said.extraMeals ?? [])
                    .slice(0, extra)
                    .map((m) => sameMeal(plan.meals, m) ?? ''),
                  ...(said.diet !== undefined &&
                    encryptFields('SeatingGuest', {
                      diet: said.diet?.replace(/\s+/g, ' ').trim() || null,
                    })),
                }
              : {
                  reply: 'no',
                  repliedAt: new Date(),
                  mayBring: most,
                  // Their chair is free for somebody else.
                  tableId: null,
                  seat: null,
                  meal: null,
                  extraMeals: [],
                  diet: null,
                },
          });
        }
      },
      { maxWait: 10_000, timeout: 30_000 },
    );
    return this.show(plan, dto.token);
  }

  async arrive(code: string, token: string, everyone: boolean) {
    const plan = await this.openPlan(code);
    if (!mayArrive(plan)) throw new NotFoundException('This list is closed.');
    const me = await this.prisma.seatingGuest.findFirst({
      where: { token, planId: plan.id },
      select: { id: true, party: true },
    });
    if (!me) throw new NotFoundException('This guest is not on the list.');
    await this.prisma.seatingGuest.updateMany({
      where: {
        planId: plan.id,
        arrivedAt: null,
        ...(everyone && me.party && plan.findBy === 'name'
          ? {
              party: { equals: me.party, mode: 'insensitive' },
              OR: [{ id: me.id }, { reply: null }, { reply: 'yes' }],
            }
          : { id: me.id }),
      },
      data: { arrivedAt: new Date() },
    });
    return this.show(plan, token);
  }
}
