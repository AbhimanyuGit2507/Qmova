import { Injectable, NotFoundException } from '@nestjs/common';
import { LOOK_FIELDS, tenantLook } from '../email/tenant-look';
import { PrismaService } from '../prisma/prisma.service';
import {
  type Indexed,
  findGuests,
  indexGuests,
  nameWords,
  plainName,
} from './find-guest';
import { MAX_CHOICES, OPEN_DAYS_AFTER } from './seating.limits';
import { dayText } from './seating.service';

const DAY_MS = 86_400_000;
/** Lists kept ready in memory; a wedding asks for the same one all evening. */
const KEEP = 50;

interface ListedGuest {
  token: string;
  name: string;
  party: string | null;
  tableId: string | null;
}

export const isOpen = (plan: { open: boolean; eventDate: Date | null }) =>
  plan.open &&
  (!plan.eventDate ||
    Date.now() < plan.eventDate.getTime() + OPEN_DAYS_AFTER * DAY_MS);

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
      open: isOpen(plan),
      business: look.name,
      logoUrl: look.logoUrl,
      color: look.color,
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
        select: { token: true, name: true, party: true, tableId: true },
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
    const { guests, sure } = findGuests(await this.index(plan), typed);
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
            ? (g.party ?? tables.find((t) => t.id === g.tableId)?.name ?? null)
            : null,
      })),
    };
  }

  async pick(code: string, token: string) {
    return this.show(await this.openPlan(code), token);
  }

  private async show(
    plan: {
      id: string;
      showTablemates: boolean;
      checkIn: boolean;
      mapUrl: string | null;
    },
    token: string,
    asFamily = false,
  ) {
    const me = await this.prisma.seatingGuest.findFirst({
      where: { token, planId: plan.id },
      select: { id: true, name: true, party: true, extra: true, tableId: true },
    });
    if (!me) return { status: 'none' as const };
    const guests = await this.prisma.seatingGuest.findMany({
      where: {
        planId: plan.id,
        OR: [
          { id: me.id },
          ...(me.party
            ? [{ party: { equals: me.party, mode: 'insensitive' as const } }]
            : []),
          ...(plan.showTablemates && me.tableId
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
        tableId: true,
        table: { select: { name: true, place: true, sortOrder: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    const own = plainName(me.party ?? '');
    const related = (g: (typeof guests)[number]) =>
      g.id === me.id || Boolean(own && plainName(g.party ?? '') === own);
    const family = guests.filter(related);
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
        name: table?.name ?? null,
        place: table?.place ?? null,
        guests: family
          .filter((g) => g.tableId === id)
          .map((g) => ({
            name: g.name,
            seat: g.seat,
            extra: g.extra,
            you: !asFamily && g.id === me.id,
          })),
      }));
    return {
      status: 'found' as const,
      token,
      name: asFamily ? me.party! : me.name,
      family: asFamily,
      tables,
      tablemates: guests.filter((g) => !related(g)).map((g) => g.name),
      mapUrl: plan.mapUrl,
      checkIn: plan.checkIn,
      arrived: family.find((g) => g.id === me.id)!.arrivedAt !== null,
      familyArrived: family.every((g) => g.arrivedAt !== null),
      people: family.reduce((n, g) => n + 1 + g.extra, 0),
    };
  }

  async arrive(code: string, token: string, everyone: boolean) {
    const plan = await this.openPlan(code);
    if (!plan.checkIn) throw new NotFoundException('This list is closed.');
    const me = await this.prisma.seatingGuest.findFirst({
      where: { token, planId: plan.id },
      select: { id: true, party: true },
    });
    if (!me) throw new NotFoundException('This guest is not on the list.');
    await this.prisma.seatingGuest.updateMany({
      where: {
        planId: plan.id,
        arrivedAt: null,
        ...(everyone && me.party
          ? { party: { equals: me.party, mode: 'insensitive' } }
          : { id: me.id }),
      },
      data: { arrivedAt: new Date() },
    });
    return this.show(plan, token);
  }
}
