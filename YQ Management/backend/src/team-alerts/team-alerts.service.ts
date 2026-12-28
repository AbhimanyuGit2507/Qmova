import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { formatInTimeZone, toZonedTime } from 'date-fns-tz';
import {
  ALERT_DELIVERIES,
  alertMeta,
  alertsFor,
  isQuietHour,
  type AlertDelivery,
  type AlertKind,
} from '@yq/shared';
import { validZone } from '../analytics/weekly-report.service';
import { readLink, signLink } from '../common/signed-link';
import { publicApiUrl, publicSiteUrl } from '../config/public-identity';
import { EmailService } from '../email/email.service';
import { MultiTenantEmailService } from '../email/multi-tenant-email.service';
import { generateButtonHtml } from '../email/email-layout';
import { escapeHtml } from '../email/templates/email-base.template';
import { PrismaService } from '../prisma/prisma.service';
import { bullets, reportDay } from './daily-report';
import type { UpdateAlertsDto } from './dto/team-alerts.dto';
import {
  PERSON_FIELDS,
  type Person,
  RUNNING_TENANT,
  branchesFor,
  deliveryFor,
  featuresOf,
  hearsBranch,
  mayHear,
} from './recipients';
import { type BuiltReport, ReportService } from './report.service';

export interface AlertInput {
  tenantId: string;
  kind: AlertKind;
  /** The same key never reaches the same person twice. */
  key: string;
  title: string;
  body?: string;
  /** Where the button goes, on the dashboard. */
  path?: string;
  locationId?: string | null;
  /** Whose booking it is: staff only hear about their own. */
  staffId?: string | null;
  /** Whose visit; an alert about waiting is not sent once they are helped. */
  visitId?: string;
}

const MINUTE = 60_000;
/** After an alert email, the next ones are collected for this long. */
export const GATHER_MS = 10 * MINUTE;
/** Somebody has to act now: these only wait for each other. */
const URGENT = ['waitTooLong', 'setupProblem'];
/** A row somebody was sending when the server stopped is free again after this. */
const LEASE_MS = 10 * MINUTE;
const RETRY_MS = [2 * MINUTE, 15 * MINUTE];
const LINES = 20;
const TESTS_AN_HOUR = 10;
const REPORTS: readonly string[] = ['dailyReport', 'weeklyReport'];
const WAITS: readonly string[] = ['waitTooLong', 'waitWarning'];
const STILL_WAITING = ['WAITING', 'CHECKED_IN'];

export const STOP_LINK = 'alerts';

type Row = Prisma.TeamAlertGetPayload<object>;

@Injectable()
export class TeamAlertsService {
  private readonly logger = new Logger(TeamAlertsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: EmailService,
    private readonly reports: ReportService,
    private readonly addresses: MultiTenantEmailService,
  ) {}

  // ------------------------------------------------------------------ raise

  /** Puts an alert in the out-tray of everyone who wants it. Never throws. */
  async raise(alert: AlertInput): Promise<number> {
    try {
      const meta = alertMeta(alert.kind);
      if (!meta) return 0;
      const tenant = await this.prisma.tenant.findFirst({
        where: { id: alert.tenantId, ...RUNNING_TENANT },
        select: {
          subscriptions: {
            select: { metadata: true, plan: { select: { features: true } } },
          },
        },
      });
      if (!tenant) return 0;
      if (meta.feature && featuresOf(tenant)[meta.feature] !== true) return 0;

      const people = await this.prisma.user.findMany({
        where: {
          tenantId: alert.tenantId,
          role: { in: [...meta.roles] },
          isDemo: false,
        },
        select: PERSON_FIELDS,
      });
      const owner =
        alert.staffId && people.some((p) => p.role === 'STAFF')
          ? await this.prisma.staff.findFirst({
              where: { id: alert.staffId, tenantId: alert.tenantId },
              select: { userId: true },
            })
          : null;
      const zone = await this.zoneOf(alert.tenantId, alert.locationId);
      const now = new Date();
      const rows = people.flatMap((p) => {
        const delivery = deliveryFor(p, alert.kind);
        if (delivery === 'OFF' || !hearsBranch(p, alert.locationId)) return [];
        if (p.role === 'STAFF' && owner?.userId !== p.id) return [];
        const daily = delivery === 'DAILY';
        return [
          {
            tenantId: alert.tenantId,
            userId: p.id,
            kind: alert.kind,
            locationId: alert.locationId ?? null,
            visitId: alert.visitId ?? null,
            dedupeKey: `${alert.kind}:${alert.key}`,
            title: alert.title.slice(0, 300),
            body: alert.body?.slice(0, 1000) ?? null,
            path: alert.path ?? null,
            daily,
            sendAfter: daily
              ? nextReportTime(now, zone, p.alertSettings?.reportHour ?? 7)
              : now,
          },
        ];
      });
      if (!rows.length) return 0;
      const { count } = await this.prisma.teamAlert.createMany({
        data: rows,
        skipDuplicates: true,
      });
      return count;
    } catch (e) {
      this.logger.error(
        `Alert ${alert.kind} not stored for ${alert.tenantId}: ${(e as Error).message}`,
      );
      return 0;
    }
  }

  /** Puts the reports that are due now in the out-tray. */
  async queueReports(now = new Date()): Promise<number> {
    const running = await this.prisma.tenant.findMany({
      where: RUNNING_TENANT,
      select: { id: true },
    });
    const people = await this.prisma.user.findMany({
      where: {
        tenantId: { in: running.map((t) => t.id) },
        role: { in: ['OWNER', 'ADMIN', 'MANAGER'] },
        isDemo: false,
      },
      select: PERSON_FIELDS,
    });
    const zones = await this.zones(people);
    const rows = people.flatMap((p) => {
      const zone = this.zoneFor(p, zones);
      const local = toZonedTime(now, zone);
      const late = local.getHours() - (p.alertSettings?.reportHour ?? 7);
      // Up to two hours late, so a restart does not lose a report.
      if (late < 0 || late > 2) return [];
      const row = (kind: AlertKind, day: string) => ({
        tenantId: p.tenantId,
        userId: p.id,
        kind,
        dedupeKey: `${kind}:${day}`,
        title: alertMeta(kind)!.label,
        body: day,
        sendAfter: now,
      });
      const today = formatInTimeZone(now, zone, 'yyyy-MM-dd');
      return [
        ...(deliveryFor(p, 'dailyReport') === 'OFF'
          ? []
          : [row('dailyReport', reportDay(now, zone))]),
        ...(local.getDay() === 1 && deliveryFor(p, 'weeklyReport') !== 'OFF'
          ? [row('weeklyReport', today)]
          : []),
      ];
    });
    if (!rows.length) return 0;
    const { count } = await this.prisma.teamAlert.createMany({
      data: rows,
      skipDuplicates: true,
    });
    return count;
  }

  // ------------------------------------------------------------------- send

  /** Sends what is due: at most one email with alerts per person per ten minutes. */
  async flush(now = new Date()): Promise<{ emails: number }> {
    await this.prisma.teamAlert.updateMany({
      where: { status: 'SENDING', sendAfter: { lte: now } },
      data: { status: 'PENDING' },
    });
    const due = await this.prisma.teamAlert.findMany({
      where: { status: 'PENDING', sendAfter: { lte: now } },
      orderBy: { createdAt: 'asc' },
      take: 2000,
    });
    if (!due.length) return { emails: 0 };
    const byUser = new Map<string, Row[]>();
    for (const row of due)
      byUser.set(row.userId, [...(byUser.get(row.userId) ?? []), row]);

    const people = new Map(
      (
        await this.prisma.user.findMany({
          where: {
            id: { in: [...byUser.keys()] },
            tenantId: { in: [...new Set(due.map((r) => r.tenantId))] },
          },
          select: PERSON_FIELDS,
        })
      ).map((p) => [p.id, p]),
    );
    const zones = await this.zones([...people.values()]);
    let emails = 0;
    const todo = [...byUser];
    // A few at a time: a slow mail service must not hold up everybody.
    const worker = async () => {
      for (let next = todo.shift(); next; next = todo.shift()) {
        const [userId, rows] = next;
        const person = people.get(userId);
        if (!person) continue;
        try {
          emails += await this.sendTo(
            person,
            rows,
            this.zoneFor(person, zones),
            now,
          );
        } catch (e) {
          this.logger.error(
            `Alerts for ${userId} failed: ${(e as Error).message}`,
          );
        }
      }
    };
    await Promise.all(Array.from({ length: 5 }, worker));
    return { emails };
  }

  private async sendTo(
    person: Person,
    rows: Row[],
    zone: string,
    now: Date,
  ): Promise<number> {
    const reports = rows.filter((r) => REPORTS.includes(r.kind));
    const instant = rows.filter((r) => !r.daily && !reports.includes(r));
    let emails = 0;
    // The first daily report takes the collected lines with it.
    const collected = await this.prisma.teamAlert.findMany({
      where: { userId: person.id, status: 'PENDING', daily: true },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });
    let lines = collected;
    for (const row of reports) {
      const withLines = row.kind === 'dailyReport' ? lines : [];
      emails += await this.sendReport(person, row, withLines, zone, now);
      if (row.kind === 'dailyReport') lines = [];
    }
    // Lines whose report did not come (turned off, or a closed day).
    const overdue = lines.filter((r) => r.sendAfter <= now);
    if (overdue.length) emails += await this.sendAlerts(person, overdue, now);
    if (!instant.length) return emails;

    const { quietFrom, quietTo } = person.alertSettings ?? {};
    const hour = toZonedTime(now, zone).getHours();
    if (isQuietHour(hour, quietFrom, quietTo)) {
      const until = new Date(now);
      until.setMinutes(0, 0, 0);
      const hours = (quietTo! - hour + 24) % 24;
      until.setTime(until.getTime() + hours * 60 * MINUTE);
      await this.prisma.teamAlert.updateMany({
        where: { id: { in: instant.map((r) => r.id) }, status: 'PENDING' },
        data: { sendAfter: until },
      });
      return emails;
    }
    const last = await this.prisma.teamAlert.findFirst({
      where: {
        userId: person.id,
        status: 'SENT',
        daily: false,
        kind: instant.some((r) => URGENT.includes(r.kind))
          ? { in: URGENT }
          : { notIn: [...REPORTS, 'test'] },
        sentAt: { gt: new Date(now.getTime() - GATHER_MS) },
      },
      select: { id: true },
    });
    if (last) return emails;
    return emails + (await this.sendAlerts(person, instant, now));
  }

  private async claim(rows: Row[], now: Date): Promise<Row[]> {
    const mine: Row[] = [];
    for (const row of rows) {
      const { count } = await this.prisma.teamAlert.updateMany({
        where: { id: row.id, status: 'PENDING' },
        data: {
          status: 'SENDING',
          attempts: { increment: 1 },
          sendAfter: new Date(now.getTime() + LEASE_MS),
        },
      });
      if (count) mine.push({ ...row, attempts: row.attempts + 1 });
    }
    return mine;
  }

  private async done(
    rows: Row[],
    result: { success: boolean; error?: string },
    now: Date,
  ) {
    if (!rows.length) return;
    const ids = (list: Row[]) => ({ id: { in: list.map((r) => r.id) } });
    if (result.success) {
      await this.prisma.teamAlert.updateMany({
        where: ids(rows),
        data: { status: 'SENT', sentAt: now, error: null },
      });
      return;
    }
    for (const row of rows) {
      const wait = RETRY_MS[row.attempts - 1];
      await this.prisma.teamAlert.update({
        where: { id: row.id },
        data: {
          status: wait ? 'PENDING' : 'FAILED',
          error: result.error?.slice(0, 500) ?? 'Not sent',
          ...(wait ? { sendAfter: new Date(now.getTime() + wait) } : {}),
        },
      });
    }
  }

  private skip(rows: Row[], why: string) {
    return this.prisma.teamAlert.updateMany({
      where: { id: { in: rows.map((r) => r.id) } },
      data: { status: 'SKIPPED', error: why },
    });
  }

  private async sendAlerts(person: Person, rows: Row[], now: Date) {
    const off = rows.filter(
      (r) =>
        r.kind !== 'test' &&
        (deliveryFor(person, r.kind as AlertKind) === 'OFF' ||
          !hearsBranch(person, r.locationId)),
    );
    if (off.length) await this.skip(off, 'Turned off');
    let left = rows.filter((r) => !off.includes(r));

    // Nobody needs to run to someone who has been helped in the meantime.
    const waits = left.filter(
      (r) => r.visitId && !r.daily && WAITS.includes(r.kind),
    );
    if (waits.length) {
      const still = new Set(
        (
          await this.prisma.visit.findMany({
            where: {
              id: { in: waits.map((r) => r.visitId!) },
              currentState: { in: STILL_WAITING as never },
              serviceStart: null,
            },
            select: { id: true },
          })
        ).map((v) => v.id),
      );
      const helped = waits.filter((r) => !still.has(r.visitId!));
      if (helped.length) await this.skip(helped, 'Helped in the meantime');
      left = left.filter((r) => !helped.includes(r));
    }
    const mine = await this.claim(left, now);
    if (!mine.length) return 0;
    const result = await this.deliver(person, this.alertMail(mine));
    await this.done(mine, result, now);
    return result.success ? 1 : 0;
  }

  private async sendReport(
    person: Person,
    row: Row,
    collected: Row[],
    zone: string,
    now: Date,
  ) {
    const kind = row.kind as AlertKind;
    if (deliveryFor(person, kind) === 'OFF') {
      await this.skip([row], 'Turned off');
      return 0;
    }
    const locationIds = branchesFor(person);
    const lines = collected.map(lineOf);
    const built =
      kind === 'dailyReport'
        ? await this.reports.daily(person.tenantId, row.body!, zone, {
            locationIds,
            money: ['OWNER', 'ADMIN'].includes(person.role),
            alsoToday: lines,
          })
        : await this.reports.week(person.tenantId, now, locationIds);
    if (built.empty) {
      // A closed day has nothing to say; silence beats a page of zeros.
      await this.skip([row], 'Nothing happened');
      return 0;
    }
    const [mine] = await this.claim([row], now);
    if (!mine) return 0;
    const taken =
      kind === 'dailyReport' ? await this.claim(collected, now) : [];
    const result = await this.deliver(person, { ...built, kinds: [kind] });
    await this.done([mine, ...taken], result, now);
    return result.success ? 1 : 0;
  }

  private alertMail(rows: Row[]): Mail {
    const kinds = [...new Set(rows.map((r) => r.kind))] as AlertKind[];
    const one = rows.length === 1 ? rows[0] : null;
    const urgent = rows.find((r) => r.kind === 'waitTooLong');
    const path =
      (one ?? urgent ?? rows.find((r) => r.path))?.path ?? '/dashboard';
    const shown = rows.slice(0, LINES).map(lineOf);
    const more = rows.length - shown.length;
    if (more) shown.push(`And ${more} more.`);
    const sameKind = kinds.length === 1 ? alertMeta(kinds[0])?.label : null;
    const heading = one
      ? one.title
      : urgent && !sameKind
        ? `${urgent.title}, and ${rows.length - 1} more`
        : `${rows.length} things to know${sameKind ? `: ${sameKind.toLowerCase()}` : ''}`;
    const url = `${publicSiteUrl()}${path}`;
    const paragraph = (t: string) =>
      `<p class="body-text" style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#334155;">${escapeHtml(t)}</p>`;
    return {
      subject: heading,
      heading,
      preheader: one?.body || shown[0],
      html:
        (one ? (one.body ? paragraph(one.body) : '') : bullets(shown)) +
        generateButtonHtml('Open Qmova', url),
      text: [...(one ? [one.title, one.body ?? ''] : shown), url]
        .filter(Boolean)
        .join('\n'),
      kinds,
    };
  }

  /** The email itself, with a way to stop it at the bottom and in the mail program. */
  private async deliver(person: Person, mail: Mail) {
    const blocked = await this.blockedReason(person.email);
    if (blocked) return { success: false, error: blocked };
    const site = publicSiteUrl();
    const only = mail.kinds.length === 1 && alertMeta(mail.kinds[0]);
    const token = only ? signLink(STOP_LINK, [person.id, only.id]) : null;
    const settings = `${site}/dashboard/settings/alerts`;
    const link = (href: string, text: string) =>
      `<a href="${escapeHtml(href)}" class="subdued-text" style="color:#64748b;text-decoration:underline;">${escapeHtml(text)}</a>`;
    const stop = token ? `${site}/alerts/${token}` : null;
    return this.email.sendDesigned(person.email, {
      ...mail,
      reason: `You get this because you work with ${await this.reports.nameOf(person.tenantId)} on Qmova.`,
      footer: [
        link(settings, 'Choose which emails you get'),
        ...(stop ? [link(stop, 'Stop this kind of email')] : []),
      ].join(' &nbsp;|&nbsp; '),
      text: `${mail.text}\n\nChoose which emails you get: ${settings}${stop ? `\nStop this kind of email: ${stop}` : ''}`,
      headers: token
        ? {
            'List-Unsubscribe': `<${publicApiUrl()}/team-alerts/stop/${token}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          }
        : undefined,
    });
  }

  private async blockedReason(email: string): Promise<string | null> {
    return (await this.addresses.isEmailSuppressed(email))
      ? 'This address does not accept our emails.'
      : null;
  }

  // --------------------------------------------------------------- settings

  private async person(userId: string, tenantId: string): Promise<Person> {
    const person = await this.prisma.user.findFirst({
      where: { id: userId, tenantId },
      select: PERSON_FIELDS,
    });
    if (!person) throw new NotFoundException('Person not found');
    return person;
  }

  /** Owners and admins may look after others; nobody looks after the owner. */
  private async lookAfter(
    actor: { sub: string; tenantId: string; role: string },
    userId: string,
  ): Promise<Person> {
    const person = await this.person(userId, actor.tenantId);
    if (person.id === actor.sub) return person;
    if (
      !['OWNER', 'ADMIN'].includes(actor.role) ||
      (person.role === 'OWNER' && actor.role !== 'OWNER')
    )
      throw new ForbiddenException('You cannot change alerts for this person.');
    return person;
  }

  async forPerson(
    actor: { sub: string; tenantId: string; role: string },
    userId = actor.sub,
  ) {
    const person = await this.lookAfter(actor, userId);
    const [tenant, branches, blocked, recent, limits] = await Promise.all([
      this.prisma.tenant.findUniqueOrThrow({
        where: { id: actor.tenantId },
        select: {
          subscriptions: {
            select: { metadata: true, plan: { select: { features: true } } },
          },
        },
      }),
      this.prisma.location.findMany({
        where: { tenantId: actor.tenantId },
        orderBy: { createdAt: 'asc' },
        select: { id: true, name: true, timezone: true },
      }),
      this.blockedReason(person.email),
      this.prisma.teamAlert.findMany({
        where: { userId: person.id, tenantId: actor.tenantId },
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: {
          id: true,
          kind: true,
          title: true,
          status: true,
          error: true,
          createdAt: true,
          sentAt: true,
          sendAfter: true,
          daily: true,
        },
      }),
      this.prisma.slaPolicy.count({ where: { tenantId: actor.tenantId } }),
    ]);
    const s = person.alertSettings;
    const scoped = branchesFor({
      ...person,
      alertSettings: s && { ...s, locationIds: [] },
    });
    const mine = branches.filter((b) => !scoped || scoped.includes(b.id));
    return {
      person: {
        id: person.id,
        name: person.name,
        email: person.email,
        role: person.role,
      },
      alerts: alertsFor(person.role, featuresOf(tenant))
        .filter((a) => mayHear(person, a.id))
        .map((a) => ({ id: a.id, delivery: deliveryFor(person, a.id) })),
      locationIds: (s?.locationIds ?? []).filter((id) =>
        mine.some((b) => b.id === id),
      ),
      branches: mine.map(({ id, name }) => ({ id, name })),
      reportHour: s?.reportHour ?? 7,
      quietFrom: s?.quietFrom ?? null,
      quietTo: s?.quietTo ?? null,
      timezone: validZone(mine[0]?.timezone),
      hasWaitLimits: limits > 0,
      emailBlocked: Boolean(blocked),
      recent,
    };
  }

  async update(
    actor: { sub: string; tenantId: string; role: string },
    dto: UpdateAlertsDto,
    userId = actor.sub,
  ) {
    const person = await this.lookAfter(actor, userId);
    const choices = {
      ...((person.alertSettings?.choices as Record<string, AlertDelivery>) ??
        {}),
    };
    for (const [kind, delivery] of Object.entries(dto.choices ?? {})) {
      const meta = alertMeta(kind);
      if (!meta || !ALERT_DELIVERIES.includes(delivery))
        throw new BadRequestException('We do not know this alert.');
      choices[kind] = delivery;
    }
    if (dto.locationIds?.length) {
      const allowed = branchesFor({ ...person, alertSettings: null });
      const known = await this.prisma.location.count({
        where: { tenantId: actor.tenantId, id: { in: dto.locationIds } },
      });
      if (
        known !== new Set(dto.locationIds).size ||
        (allowed && dto.locationIds.some((id) => !allowed.includes(id)))
      )
        throw new BadRequestException('Choose branches this person can see.');
    }
    if ((dto.quietFrom == null) !== (dto.quietTo == null))
      throw new BadRequestException('Choose both quiet hours, or neither.');
    const data = {
      choices,
      ...(dto.locationIds ? { locationIds: dto.locationIds } : {}),
      ...(dto.reportHour !== undefined ? { reportHour: dto.reportHour } : {}),
      ...(dto.quietFrom !== undefined
        ? { quietFrom: dto.quietFrom, quietTo: dto.quietTo ?? null }
        : {}),
    };
    await this.prisma.teamAlertSettings.upsert({
      where: { userId: person.id },
      update: data,
      create: { userId: person.id, tenantId: person.tenantId, ...data },
    });
    return this.forPerson(actor, person.id);
  }

  /** People whose alerts an owner or admin may look after. */
  async people(actor: { sub: string; tenantId: string; role: string }) {
    const people = await this.prisma.user.findMany({
      where: { tenantId: actor.tenantId, isDemo: false },
      orderBy: [{ role: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, email: true, role: true },
    });
    return people.filter(
      (p) =>
        p.role !== 'SUPER_ADMIN' &&
        (p.id === actor.sub || p.role !== 'OWNER' || actor.role === 'OWNER'),
    );
  }

  /** Sends one alert or report to the person who asks, as it would look. */
  async sendTest(
    actor: { sub: string; tenantId: string; role: string },
    kind: AlertKind,
  ) {
    const person = await this.person(actor.sub, actor.tenantId);
    const meta = alertMeta(kind);
    if (!meta || !mayHear(person, kind))
      throw new BadRequestException('You cannot get this email.');
    const now = new Date();
    const recent = await this.prisma.teamAlert.count({
      where: {
        userId: person.id,
        kind: 'test',
        createdAt: { gt: new Date(now.getTime() - 60 * MINUTE) },
      },
    });
    if (recent >= TESTS_AN_HOUR)
      throw new BadRequestException(
        'That is enough examples for now. Try again in an hour.',
      );
    let mail: Mail;
    if (kind === 'dailyReport' || kind === 'weeklyReport') {
      const zone = this.zoneFor(person, await this.zones([person]));
      const locationIds = branchesFor(person);
      const built =
        kind === 'dailyReport'
          ? await this.reports.daily(
              person.tenantId,
              reportDay(now, zone),
              zone,
              { locationIds, money: ['OWNER', 'ADMIN'].includes(person.role) },
            )
          : await this.reports.week(person.tenantId, now, locationIds);
      mail = { ...built, kinds: [kind] };
    } else {
      const sample = {
        title: `Example: ${meta.label.toLowerCase()}`,
        body: `${meta.description} This is only an example, nothing happened.`,
        path: '/dashboard/settings/alerts',
      };
      mail = { ...this.alertMail([sample as Row]), kinds: [kind] };
    }
    const result = await this.deliver(person, mail);
    await this.prisma.teamAlert.create({
      data: {
        tenantId: person.tenantId,
        userId: person.id,
        kind: 'test',
        dedupeKey: `test:${now.getTime()}`,
        title: `Example: ${meta.label.toLowerCase()}`,
        status: result.success ? 'SENT' : 'FAILED',
        error: result.success ? null : result.error,
        sentAt: result.success ? now : null,
      },
    });
    if (!result.success)
      throw new BadRequestException(
        'The example was not sent. Please try again in a few minutes.',
      );
    return { sentTo: person.email };
  }

  // -------------------------------------------------------------- stop link

  private async fromLink(token: string) {
    const parts = readLink(STOP_LINK, token);
    const meta = parts && alertMeta(parts[1]);
    const person =
      parts &&
      (await this.prisma.user.findUnique({
        where: { id: parts[0] },
        select: PERSON_FIELDS,
      }));
    if (!meta || !person)
      throw new NotFoundException('This link does not work any more.');
    return { person, meta };
  }

  async linkInfo(token: string) {
    const { person, meta } = await this.fromLink(token);
    return {
      label: meta.label,
      business: await this.reports.nameOf(person.tenantId),
      off: deliveryFor(person, meta.id) === 'OFF',
    };
  }

  async setByLink(token: string, on: boolean) {
    const { person, meta } = await this.fromLink(token);
    const choices = {
      ...((person.alertSettings?.choices as Record<string, AlertDelivery>) ??
        {}),
      [meta.id]: on ? 'INSTANT' : 'OFF',
    };
    await this.prisma.teamAlertSettings.upsert({
      where: { userId: person.id },
      update: { choices },
      create: { userId: person.id, tenantId: person.tenantId, choices },
    });
    return this.linkInfo(token);
  }

  // ------------------------------------------------------------------ zones

  private async zoneOf(tenantId: string, locationId?: string | null) {
    const branch = await this.prisma.location.findFirst({
      where: { tenantId, ...(locationId ? { id: locationId } : {}) },
      orderBy: { createdAt: 'asc' },
      select: { timezone: true },
    });
    return validZone(branch?.timezone);
  }

  private zones(people: { tenantId: string }[]) {
    return this.prisma.location.findMany({
      where: { tenantId: { in: [...new Set(people.map((p) => p.tenantId))] } },
      orderBy: { createdAt: 'asc' },
      select: { id: true, tenantId: true, timezone: true },
    });
  }

  /** The clock of the first branch a person hears about. */
  private zoneFor(
    person: Person,
    zones: { id: string; tenantId: string; timezone: string }[],
  ): string {
    const branches = branchesFor(person);
    const mine = zones.filter((z) => z.tenantId === person.tenantId);
    return validZone(
      (mine.find((z) => !branches || branches.includes(z.id)) ?? mine[0])
        ?.timezone,
    );
  }
}

type Mail = Omit<BuiltReport, 'empty'> & { kinds: AlertKind[] };

const lineOf = (r: Row) => (r.body ? `${r.title}. ${r.body}` : r.title);

/** Ten past the report hour: by then the report itself has taken the lines. */
export function nextReportTime(now: Date, zone: string, hour: number): Date {
  const local = toZonedTime(now, zone);
  const minutesNow = local.getHours() * 60 + local.getMinutes();
  let wait = hour * 60 + 10 - minutesNow;
  if (wait <= 0) wait += 24 * 60;
  return new Date(now.getTime() + wait * MINUTE);
}
