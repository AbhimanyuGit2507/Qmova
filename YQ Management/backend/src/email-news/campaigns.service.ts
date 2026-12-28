import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { type MarketingCampaign, Prisma } from '@prisma/client';
import {
  NEWS_PER_MONTH,
  type NewsBlock,
  newsProblems,
  newsTemplates,
  newsTips,
  planFeaturesOf,
} from '@yq/shared';
import { signLink } from '../common/signed-link';
import { publicSiteUrl } from '../config/public-identity';
import { ownAddress } from '../email/multi-tenant-email.service';
import { loadTenantLook, tenantLook } from '../email/tenant-look';
import { PrismaService } from '../prisma/prisma.service';
import { TeamAlertsService } from '../team-alerts/team-alerts.service';
import { portalUrl } from '../utils/portal-url';
import {
  WENT_OUT,
  chosen,
  cleanAudience,
  mayGetNews,
  notTooMuch,
} from './audience';
import { cleanBlocks } from './blocks';
import { ContactsService, PLATFORM_STOP_LINK } from './contacts.service';
import { type NewsLook, renderNews } from './news-email';
import { NewsMailer } from './news-mailer';

const EDITABLE = ['DRAFT', 'REJECTED'];
const TESTS_AN_HOUR = 10;
/** Someone who brings in this many addresses gets a look from us first. */
const BIG_IMPORT = 200;
const AHEAD_DAYS = 365;

export interface CampaignInput {
  name?: string;
  subject?: string;
  preheader?: string | null;
  blocks?: unknown;
  audience?: unknown;
}

/** `tenantId` null: news from Qmova itself, written by the platform team. */
type Whose = string | null;

const draftOf = (c: MarketingCampaign) => ({
  subject: c.subject,
  preheader: c.preheader,
  blocks: c.blocks as unknown as NewsBlock[],
});

@Injectable()
export class CampaignsService {
  private readonly logger = new Logger(CampaignsService.name);
  private readonly tests = new Map<string, number[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly contacts: ContactsService,
    private readonly mailer: NewsMailer,
    private readonly alerts: TeamAlertsService,
  ) {}

  // ---------------------------------------------------------------- writing

  async list(tenantId: Whose) {
    const rows = await this.prisma.marketingCampaign.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        name: true,
        subject: true,
        status: true,
        statusReason: true,
        scheduledAt: true,
        startedAt: true,
        finishedAt: true,
        recipients: true,
        createdAt: true,
      },
    });
    const stats = await this.stats(rows.map((r) => r.id));
    return rows.map((r) => ({ ...r, stats: stats.get(r.id) ?? null }));
  }

  async stats(ids: string[]) {
    const out = new Map<string, CampaignStats>();
    if (!ids.length) return out;
    const rows = await this.prisma.$queryRaw<
      (CampaignStats & { campaignId: string })[]
    >`
      SELECT "campaignId",
        count(*) FILTER (WHERE "status" IN ('QUEUED', 'SENDING'))::int AS waiting,
        count(*) FILTER (WHERE "sentAt" IS NOT NULL)::int AS sent,
        count(*) FILTER (WHERE "deliveredAt" IS NOT NULL)::int AS delivered,
        count("openedAt")::int AS opened,
        count("clickedAt")::int AS clicked,
        count("stoppedAt")::int AS stopped,
        count(*) FILTER (WHERE "status" = 'BOUNCED')::int AS bounced,
        count(*) FILTER (WHERE "status" = 'COMPLAINED')::int AS complained,
        count(*) FILTER (WHERE "status" IN ('FAILED', 'SKIPPED'))::int AS "notSent"
      FROM "MarketingDelivery"
      WHERE "campaignId" IN (${Prisma.join(ids)}) GROUP BY 1`;
    for (const { campaignId, ...s } of rows) out.set(campaignId, s);
    return out;
  }

  async one(tenantId: Whose, id: string): Promise<MarketingCampaign> {
    const c = await this.prisma.marketingCampaign.findFirst({
      where: { id, tenantId },
    });
    if (!c) throw new NotFoundException('Email not found');
    return c;
  }

  async open(tenantId: Whose, id: string) {
    const campaign = await this.one(tenantId, id);
    const stats = await this.stats([id]);
    const problems = await this.problems(campaign);
    const failed = await this.prisma.marketingDelivery.groupBy({
      by: ['error'],
      where: { campaignId: id, status: { in: ['FAILED', 'SKIPPED'] } },
      _count: true,
      orderBy: { _count: { error: 'desc' } },
      take: 5,
    });
    return {
      ...campaign,
      stats: stats.get(id) ?? null,
      problems,
      tips: newsTips(draftOf(campaign)),
      notSent: failed.map((f) => ({ why: f.error, people: f._count })),
    };
  }

  async create(tenantId: Whose, userId: string, template?: string) {
    const link = tenantId ? await this.bookingLink(tenantId) : publicSiteUrl();
    const t =
      newsTemplates(link).find((x) => x.id === template) ??
      newsTemplates(link).find((x) => x.id === 'blank')!;
    return this.prisma.marketingCampaign.create({
      data: {
        tenantId,
        name: t.id === 'blank' ? 'New email' : t.label,
        subject: t.subject,
        preheader: t.preheader,
        blocks: t.blocks,
        audience: (tenantId
          ? (t.audience ?? {})
          : { to: 'OWNERS' }) as Prisma.InputJsonValue,
        createdById: userId,
      },
    });
  }

  /** Where a new button leads. */
  async bookingLink(tenantId: string) {
    const t = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        subdomain: true,
        customPortalDomain: true,
        customPortalDomainStatus: true,
      },
    });
    return portalUrl(t);
  }

  async copy(tenantId: Whose, userId: string, id: string) {
    const c = await this.one(tenantId, id);
    return this.prisma.marketingCampaign.create({
      data: {
        tenantId,
        name: `${c.name} (copy)`.slice(0, 120),
        subject: c.subject,
        preheader: c.preheader,
        blocks: c.blocks as Prisma.InputJsonValue,
        audience: c.audience as Prisma.InputJsonValue,
        createdById: userId,
      },
    });
  }

  async save(tenantId: Whose, id: string, input: CampaignInput) {
    const c = await this.one(tenantId, id);
    const data: Prisma.MarketingCampaignUpdateManyMutationInput = {};
    if (input.name !== undefined)
      data.name = input.name.trim().slice(0, 120) || 'New email';
    if (input.subject !== undefined)
      data.subject = input.subject.replace(/[\r\n]+/g, ' ').slice(0, 300);
    if (input.preheader !== undefined)
      data.preheader = input.preheader?.slice(0, 300) ?? null;
    if (input.blocks !== undefined) data.blocks = cleanBlocks(input.blocks);
    if (input.audience !== undefined)
      data.audience = (
        tenantId
          ? await this.ownAudience(tenantId, input.audience)
          : { to: platformAudience(input.audience) }
      ) as Prisma.InputJsonValue;
    // Guarded: it may have started going out while someone was typing.
    const { count } = await this.prisma.marketingCampaign.updateMany({
      where: { id: c.id, tenantId, status: { in: EDITABLE } },
      data: { ...data, status: 'DRAFT', statusReason: null },
    });
    if (!count)
      throw new ConflictException(
        'This email is on its way and cannot be changed. Make a copy instead.',
      );
    return this.open(tenantId, id);
  }

  /** Branches and services of somebody else never get into a query. */
  private async ownAudience(tenantId: string, raw: unknown) {
    const a = cleanAudience(raw);
    if (a.locationIds) {
      const own = await this.prisma.location.findMany({
        where: { tenantId, id: { in: a.locationIds } },
        select: { id: true },
      });
      a.locationIds = own.map((x) => x.id);
    }
    if (a.serviceIds) {
      const own = await this.prisma.service.findMany({
        where: { tenantId, id: { in: a.serviceIds } },
        select: { id: true },
      });
      a.serviceIds = own.map((x) => x.id);
    }
    return cleanAudience(a);
  }

  async remove(tenantId: Whose, id: string) {
    await this.one(tenantId, id);
    const { count } = await this.prisma.marketingCampaign.deleteMany({
      where: { id, tenantId, status: { in: EDITABLE } },
    });
    if (!count)
      throw new ConflictException(
        'Only an email that has not been sent can be deleted.',
      );
    return { deleted: true };
  }

  // ------------------------------------------------------------ looking at it

  async lookOf(tenantId: Whose): Promise<NewsLook> {
    if (!tenantId)
      return {
        look: tenantLook(null, null),
        reason:
          'You get this because you use Qmova or asked for our news. We write now and then about what is new.',
      };
    const [look, branch] = await Promise.all([
      loadTenantLook(this.prisma, tenantId),
      this.prisma.location.findFirst({
        where: { tenantId, address: { not: '' } },
        orderBy: { createdAt: 'asc' },
        select: { address: true },
      }),
    ]);
    return {
      // People may ask who writes to them, and the law in many places says so.
      look: {
        ...look,
        address: look.address ?? branch?.address?.trim() ?? null,
      },
      reason: `You get this because you agreed to news from ${look.name}.`,
    };
  }

  async preview(tenantId: Whose, id: string) {
    const c = await this.one(tenantId, id);
    return renderNews(draftOf(c), await this.lookOf(tenantId), {
      name: 'Thandi',
      stopUrl: `${publicSiteUrl()}/news/example`,
    });
  }

  async sendTest(tenantId: Whose, id: string, userId: string) {
    const c = await this.one(tenantId, id);
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { email: true, name: true },
    });
    const why = await this.mailer.notReady();
    if (why) throw new BadRequestException(this.closed(tenantId, why));
    const now = Date.now();
    const recent = (this.tests.get(userId) ?? []).filter(
      (t) => now - t < 3_600_000,
    );
    if (recent.length >= TESTS_AN_HOUR)
      throw new BadRequestException(
        'That is enough examples for now. Try again in an hour.',
      );
    this.tests.set(userId, [...recent, now]);
    const look = await this.lookOf(tenantId);
    const mail = renderNews(draftOf(c), look, {
      name: user.name,
      stopUrl: `${publicSiteUrl()}/news/example`,
    });
    const sent = await this.mailer.send({
      deliveryId: `test-${c.id}`,
      tenantId,
      to: user.email,
      ...(await this.sender(tenantId, look)),
      ...mail,
      subject: `[Example] ${mail.subject}`,
      headers: {},
    });
    if (!sent.ok)
      throw new BadRequestException(
        'The example was not sent. Please try again in a few minutes.',
      );
    return { sentTo: user.email };
  }

  async sender(tenantId: Whose, { look }: NewsLook) {
    const settings = tenantId
      ? await this.prisma.tenantEmailSettings.findUnique({
          where: { tenantId },
        })
      : null;
    return {
      fromName: look.name,
      fromEmail: ownAddress(settings),
      replyTo: look.replyTo,
    };
  }

  /** What a business reads when the reason is ours, not theirs. */
  private closed(tenantId: Whose, why: string) {
    return tenantId
      ? 'Sending news is not open yet. Your drafts and your list are safe, and people can already sign up.'
      : why;
  }

  // ---------------------------------------------------------------- who

  async allowance(tenantId: string) {
    const [settings, sub] = await Promise.all([
      this.contacts.settings(tenantId),
      this.prisma.subscription.findUnique({
        where: { tenantId },
        select: {
          status: true,
          metadata: true,
          plan: { select: { type: true, limits: true, features: true } },
        },
      }),
    ]);
    const limits = {
      ...((sub?.plan?.limits as Record<string, unknown>) ?? {}),
      ...((sub?.metadata as { customLimits?: Record<string, unknown> })
        ?.customLimits ?? {}),
    };
    const inPlan = Number(
      limits.marketingEmailsPerMonth ??
        NEWS_PER_MONTH[
          (sub?.status === 'TRIAL' ? 'trial' : (sub?.plan?.type ?? 'basic'))
            .toString()
            .toLowerCase()
        ] ??
        0,
    );
    const perMonth =
      settings.monthlyLimit ?? (Number.isFinite(inPlan) ? inPlan : 0);
    const start = new Date();
    start.setUTCDate(1);
    start.setUTCHours(0, 0, 0, 0);
    const used = await this.prisma.marketingDelivery.count({
      where: {
        tenantId,
        status: { in: [...WENT_OUT, 'BOUNCED'] },
        OR: [{ sentAt: { gte: start } }, { sentAt: null }],
      },
    });
    return {
      perMonth,
      used,
      left: Math.max(0, perMonth - used),
      trial: sub?.status === 'TRIAL',
      inPlan: planFeaturesOf({ subscriptions: sub }).emailMarketing === true,
    };
  }

  /** How many would get it now, and who is left out. */
  async count(tenantId: Whose, rawAudience: unknown) {
    if (!tenantId) {
      const people = await this.platformPeople(platformAudience(rawAudience));
      return { people: people.length, tooMuch: 0, left: null };
    }
    const audience = await this.ownAudience(tenantId, rawAudience);
    const settings = await this.contacts.settings(tenantId);
    const [all] = await this.prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM "MarketingContact" c
      WHERE ${mayGetNews(tenantId)} ${chosen(tenantId, audience)}`;
    const [now] = await this.prisma.$queryRaw<{ n: number }[]>`
      SELECT count(*)::int AS n FROM "MarketingContact" c
      WHERE ${mayGetNews(tenantId)} ${chosen(tenantId, audience)}
        ${notTooMuch(tenantId, settings.maxPerWeek)}`;
    return {
      people: now.n,
      tooMuch: all.n - now.n,
      left: (await this.allowance(tenantId)).left,
    };
  }

  async platformPeople(
    to: string,
  ): Promise<{ email: string; name: string | null }[]> {
    const plan = to.startsWith('PLAN_') ? to.slice(5) : null;
    const owners =
      to === 'SUBSCRIBERS'
        ? []
        : await this.prisma.user.findMany({
            where: {
              role: 'OWNER',
              isDemo: false,
              tenantId: { not: '' },
              ...(plan
                ? {
                    tenant: { subscriptions: { is: { plan: { name: plan } } } },
                  }
                : {}),
            },
            select: { email: true, name: true },
          });
    const known = await this.prisma.marketingSubscriber.findMany({
      select: { email: true, name: true, active: true },
    });
    const stopped = new Set(
      known.filter((k) => !k.active).map((k) => k.email.toLowerCase()),
    );
    const more = to === 'ALL' || to === 'SUBSCRIBERS' ? known : [];
    const people = new Map<string, string | null>();
    for (const p of [...owners, ...more]) {
      const email = p.email.trim().toLowerCase();
      if (!stopped.has(email) && !people.has(email)) people.set(email, p.name);
    }
    const dead = await this.prisma.suppressedEmail.findMany({
      where: { email: { in: [...people.keys()] } },
      select: { email: true },
    });
    for (const d of dead) people.delete(d.email);
    return [...people].map(([email, name]) => ({ email, name }));
  }

  // ------------------------------------------------------------------ launch

  async problems(c: MarketingCampaign): Promise<string[]> {
    const problems = newsProblems(draftOf(c));
    if (c.tenantId) {
      const { look } = await this.lookOf(c.tenantId);
      if (!look.address)
        problems.push(
          'Fill in the address of your branch under Settings, Branch details. Every email with news has to show it.',
        );
    }
    return problems;
  }

  async launch(tenantId: Whose, id: string, when?: Date) {
    const c = await this.one(tenantId, id);
    if (!EDITABLE.includes(c.status))
      throw new ConflictException('This email is already on its way.');
    const now = new Date();
    if (when && when.getTime() > now.getTime() + AHEAD_DAYS * 86_400_000)
      throw new BadRequestException('Choose a time within the next year.');
    const problems = await this.problems(c);
    if (problems.length) throw new BadRequestException(problems[0]);
    const why = await this.mailer.notReady();
    if (why) throw new BadRequestException(this.closed(tenantId, why));

    let review = false;
    if (tenantId) {
      const settings = await this.contacts.settings(tenantId);
      if (settings.status !== 'ACTIVE')
        throw new BadRequestException(
          `Your news is paused: ${settings.statusReason ?? 'contact us'}`,
        );
      const { people, left, tooMuch } = await this.count(tenantId, c.audience);
      if (!people)
        throw new BadRequestException(
          tooMuch
            ? `Everyone in this group already got ${settings.maxPerWeek} emails in the last seven days. Try again later.`
            : 'Nobody in this group has agreed to your news yet.',
        );
      if (left !== null && people > left)
        throw new BadRequestException(
          `This goes to ${people} people, but your plan has ${left} emails left this month. Choose a smaller group or a bigger plan.`,
        );
      review = await this.needsLook(tenantId, settings.approvedAt);
    } else if (!(await this.count(null, c.audience)).people)
      throw new BadRequestException('Nobody is in this group.');

    const { count } = await this.prisma.marketingCampaign.updateMany({
      where: { id, tenantId, status: { in: EDITABLE } },
      data: {
        status: review ? 'REVIEW' : 'SCHEDULED',
        statusReason: null,
        scheduledAt: when && when > now ? when : now,
      },
    });
    if (!count)
      throw new ConflictException('This email is already on its way.');
    return this.open(tenantId, id);
  }

  /** New senders are the ones who get everybody's email into trouble. */
  private async needsLook(tenantId: string, approvedAt: Date | null) {
    if (approvedAt) return false;
    const platform = await this.mailer.platform();
    if (platform.reviewTrials && (await this.allowance(tenantId)).trial)
      return true;
    const imported = await this.prisma.marketingContact.count({
      where: { tenantId, source: 'IMPORT' },
    });
    return imported > BIG_IMPORT;
  }

  /** Before it starts: back to a draft. While it goes out: the rest stays home. */
  async stop(tenantId: Whose, id: string, reason?: string) {
    await this.one(tenantId, id);
    const waiting = await this.prisma.marketingCampaign.updateMany({
      where: { id, tenantId, status: { in: ['SCHEDULED', 'REVIEW'] } },
      data: {
        status: 'DRAFT',
        scheduledAt: null,
        statusReason: reason ?? null,
      },
    });
    if (!waiting.count) {
      const { count } = await this.prisma.marketingCampaign.updateMany({
        where: { id, tenantId, status: { in: ['SENDING', 'PAUSED'] } },
        data: {
          status: 'CANCELLED',
          finishedAt: new Date(),
          statusReason: reason ?? 'Stopped by you',
        },
      });
      if (!count)
        throw new ConflictException('This email has already gone out.');
      await this.prisma.marketingDelivery.updateMany({
        where: { campaignId: id, status: 'QUEUED' },
        data: { status: 'SKIPPED', error: 'Stopped' },
      });
    }
    return this.open(tenantId, id);
  }

  // --------------------------------------------------------- the platform team

  async approve(id: string) {
    const c = await this.prisma.marketingCampaign.findUnique({ where: { id } });
    if (!c?.tenantId || c.status !== 'REVIEW')
      throw new ConflictException('This email is not waiting for a look.');
    const now = new Date();
    await this.prisma.$transaction([
      this.prisma.marketingCampaign.updateMany({
        where: { id, status: 'REVIEW' },
        data: {
          status: 'SCHEDULED',
          reviewedAt: now,
          scheduledAt:
            c.scheduledAt && c.scheduledAt > now ? c.scheduledAt : now,
        },
      }),
      this.prisma.marketingSettings.update({
        where: { tenantId: c.tenantId },
        data: { approvedAt: now },
      }),
    ]);
    await this.tell(
      c,
      'approved',
      `“${c.name}” is approved`,
      'It goes out at the time you chose.',
    );
    return { ok: true };
  }

  async reject(id: string, reason: string) {
    const { count } = await this.prisma.marketingCampaign.updateMany({
      where: { id, status: 'REVIEW' },
      data: {
        status: 'REJECTED',
        statusReason: reason,
        reviewedAt: new Date(),
        scheduledAt: null,
      },
    });
    if (!count)
      throw new ConflictException('This email is not waiting for a look.');
    const c = await this.prisma.marketingCampaign.findUniqueOrThrow({
      where: { id },
    });
    await this.tell(
      c,
      `rejected-${Date.now()}`,
      `“${c.name}” needs a change before it can go out`,
      reason,
    );
    return { ok: true };
  }

  async tell(
    c: { id: string; tenantId: string | null },
    key: string,
    title: string,
    body?: string,
  ) {
    if (!c.tenantId) return;
    await this.alerts.raise({
      tenantId: c.tenantId,
      kind: 'emailNews',
      key: `${c.id}:${key}`,
      title,
      body,
      path: `/dashboard/marketing?email=${c.id}`,
    });
  }

  // ------------------------------------------------------------------- start

  /** Writes down everyone who gets it. From here on the list is fixed. */
  async start(c: MarketingCampaign): Promise<number> {
    const now = new Date();
    const { tenantId } = c;
    if (tenantId) {
      const settings = await this.contacts.settings(tenantId);
      const allowance = await this.allowance(tenantId);
      const { people } = await this.count(tenantId, c.audience);
      const why = !allowance.inPlan
        ? 'Your plan does not include email news.'
        : people > allowance.left
          ? `It would go to ${people} people, but your plan has ${allowance.left} emails left this month.`
          : null;
      if (why) {
        await this.prisma.marketingCampaign.updateMany({
          where: { id: c.id, status: 'SCHEDULED' },
          data: { status: 'DRAFT', statusReason: why, scheduledAt: null },
        });
        await this.tell(
          c,
          `held-${now.getTime()}`,
          `“${c.name}” did not go out`,
          why,
        );
        return 0;
      }
      return this.fill(
        c,
        (tx) => tx.$executeRaw`
          INSERT INTO "MarketingDelivery" ("id", "campaignId", "tenantId", "contactId", "email", "name", "status", "createdAt")
          SELECT gen_random_uuid()::text, ${c.id}, c."tenantId", c."id", c."email", c."name", 'QUEUED', now()
          FROM "MarketingContact" c
          WHERE ${mayGetNews(tenantId)} ${chosen(tenantId, cleanAudience(c.audience))}
            ${notTooMuch(tenantId, settings.maxPerWeek)}
          ON CONFLICT DO NOTHING`,
      );
    }
    const people = await this.platformPeople(platformAudience(c.audience));
    return this.fill(c, async (tx) => {
      const { count } = await tx.marketingDelivery.createMany({
        data: people.map((p) => ({ campaignId: c.id, ...p })),
        skipDuplicates: true,
      });
      return count;
    });
  }

  private fill(
    c: MarketingCampaign,
    write: (tx: Prisma.TransactionClient) => Promise<number>,
  ) {
    return this.prisma.$transaction(
      async (tx) => {
        const { count } = await tx.marketingCampaign.updateMany({
          where: { id: c.id, status: 'SCHEDULED' },
          data: { status: 'SENDING', startedAt: new Date() },
        });
        if (!count) return 0;
        const recipients = await write(tx);
        await tx.marketingCampaign.update({
          where: { id: c.id },
          data: { recipients },
        });
        return recipients;
      },
      { timeout: 60_000 },
    );
  }

  platformStopUrl(email: string) {
    return `${publicSiteUrl()}/news/${signLink(PLATFORM_STOP_LINK, [email])}`;
  }
}

export interface CampaignStats {
  waiting: number;
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  stopped: number;
  bounced: number;
  complained: number;
  notSent: number;
}

export function platformAudience(raw: unknown): string {
  const to = (raw as { to?: unknown } | null)?.to;
  return typeof to === 'string' &&
    (['OWNERS', 'SUBSCRIBERS', 'ALL'].includes(to) || /^PLAN_.{1,80}$/.test(to))
    ? to
    : 'OWNERS';
}
