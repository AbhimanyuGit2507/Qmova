import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { type MarketingCampaign, Prisma } from '@prisma/client';
import type { NewsBlock } from '@yq/shared';
import { SingleInstance } from '../common/cron/single-instance.decorator';
import { signLink } from '../common/signed-link';
import { publicApiUrl } from '../config/public-identity';
import { PrismaService } from '../prisma/prisma.service';
import { CampaignsService } from './campaigns.service';
import {
  ContactsService,
  PLATFORM_STOP_LINK,
  STOP_LINK,
} from './contacts.service';
import { type NewsLook, renderNews } from './news-email';
import { NewsMailer, PLATFORM, type MailAccount } from './news-mailer';

const MINUTE = 60_000;
/** One run ends before the next one starts. */
const RUN_MS = 45_000;
const BATCH = 10;
/** No news of a send for this long: the server stopped halfway. */
const LOST_MS = 10 * MINUTE;

interface Claimed {
  id: string;
  campaignId: string;
  tenantId: string | null;
  contactId: string | null;
  email: string;
  name: string | null;
}

interface Going {
  campaign: MarketingCampaign;
  look: NewsLook;
  sender: Awaited<ReturnType<CampaignsService['sender']>>;
}

/** How many news emails this minute: codes and tickets always go first. */
export function roomFor(
  account: MailAccount,
  newsToday: number,
  share: number,
): { count: number; perSecond: number } {
  // Half the speed at most, so a booking confirmation never waits for news.
  const perSecond = Math.max(
    1,
    Math.min(50, Math.floor(account.perSecond / 2)),
  );
  const count = Math.floor(
    Math.min(
      (perSecond * RUN_MS) / 1000,
      (account.perDay * share) / 100 - newsToday,
      account.perDay * 0.95 - account.usedToday,
    ),
  );
  return { count: Math.max(0, count), perSecond };
}

@Injectable()
export class NewsWorker {
  private readonly logger = new Logger(NewsWorker.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly campaigns: CampaignsService,
    private readonly contacts: ContactsService,
    private readonly mailer: NewsMailer,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  @SingleInstance('NewsWorker.run', 120)
  async tick() {
    await this.run();
  }

  async run(now = new Date()): Promise<{ sent: number }> {
    await this.prisma.marketingDelivery.updateMany({
      where: {
        status: 'SENDING',
        claimedAt: { lt: new Date(now.getTime() - LOST_MS) },
      },
      // It may have gone out. Better one email less than the same one twice.
      data: { status: 'FAILED', error: 'We do not know if this one arrived' },
    });
    if (await this.mailer.notReady()) return { sent: 0 };

    const due = await this.prisma.marketingCampaign.findMany({
      where: { status: 'SCHEDULED', scheduledAt: { lte: now }, ...ALLOWED },
      orderBy: { scheduledAt: 'asc' },
      take: 20,
    });
    for (const c of due) {
      try {
        await this.campaigns.start(c);
      } catch (e) {
        this.logger.error(`Starting ${c.id}: ${(e as Error).message}`);
      }
    }
    const sent = await this.sendAll();
    await this.finish();
    return { sent };
  }

  private async sendAll(): Promise<number> {
    const account = await this.mailer.mailAccount();
    if (!account) return 0;
    const [platform, newsToday] = await Promise.all([
      this.mailer.platform(),
      this.prisma.marketingDelivery.count({
        where: { sentAt: { gt: new Date(Date.now() - 24 * 60 * MINUTE) } },
      }),
    ]);
    const room = roomFor(account, newsToday, platform.quotaShare);
    const until = Date.now() + RUN_MS;
    let left = room.count;
    let sent = 0;
    while (left > 0 && Date.now() < until) {
      const campaigns = await this.prisma.marketingCampaign.findMany({
        where: {
          status: 'SENDING',
          deliveries: { some: { status: 'QUEUED' } },
          ...ALLOWED,
        },
        orderBy: { startedAt: 'asc' },
      });
      if (!campaigns.length) break;
      // In turns: a big list must not keep a small one waiting for an hour.
      for (const campaign of campaigns) {
        if (left <= 0 || Date.now() >= until) break;
        const people = await this.claim(campaign.id, Math.min(BATCH, left));
        if (!people.length) continue;
        left -= people.length;
        const look = await this.campaigns.lookOf(campaign.tenantId);
        const going: Going = {
          campaign,
          look,
          sender: await this.campaigns.sender(campaign.tenantId, look),
        };
        const started = Date.now();
        const results = await Promise.all(
          people.map((p) => this.one(going, p)),
        );
        sent += results.filter((r) => r === 'sent').length;
        if (results.includes('stop')) return sent;
        const pace = (people.length / room.perSecond) * 1000;
        const rest = pace - (Date.now() - started);
        if (rest > 0 && !account.pretend)
          await new Promise((r) => setTimeout(r, rest));
      }
      // An admin may have pressed pause in the meantime.
      if ((await this.mailer.platform()).paused) break;
    }
    return sent;
  }

  private claim(campaignId: string, take: number): Promise<Claimed[]> {
    return this.prisma.$queryRaw<Claimed[]>`
      UPDATE "MarketingDelivery" SET "status" = 'SENDING', "claimedAt" = now()
      WHERE "id" IN (
        SELECT "id" FROM "MarketingDelivery"
        WHERE "campaignId" = ${campaignId} AND "status" = 'QUEUED'
        ORDER BY "createdAt" LIMIT ${take} FOR UPDATE SKIP LOCKED)
      RETURNING "id", "campaignId", "tenantId", "contactId", "email", "name"`;
  }

  private settle(
    id: string,
    data: Prisma.MarketingDeliveryUpdateManyMutationInput,
  ) {
    // Amazon's answer can come in before ours is written down.
    return this.prisma.marketingDelivery.updateMany({
      where: { id, status: 'SENDING' },
      data,
    });
  }

  private async one(
    { campaign, look, sender }: Going,
    p: Claimed,
  ): Promise<'sent' | 'not' | 'stop'> {
    const why = await this.notAnyMore(p);
    if (why) {
      await this.settle(p.id, { status: 'SKIPPED', error: why });
      return 'not';
    }
    const token = p.contactId
      ? signLink(STOP_LINK, [p.contactId, p.id])
      : signLink(PLATFORM_STOP_LINK, [p.email]);
    const stopUrl =
      p.contactId && p.tenantId
        ? await this.contacts.stopLink(p.tenantId, p.contactId, p.id)
        : this.campaigns.platformStopUrl(p.email);
    const mail = renderNews(
      {
        subject: campaign.subject,
        preheader: campaign.preheader,
        blocks: campaign.blocks as unknown as NewsBlock[],
      },
      look,
      { name: p.name, stopUrl },
    );
    const result = await this.mailer.send({
      deliveryId: p.id,
      tenantId: p.tenantId,
      to: p.email,
      ...sender,
      ...mail,
      headers: {
        'List-Unsubscribe': `<${publicApiUrl()}/email-news/link/${token}>`,
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    });
    if (result.ok) {
      const now = new Date();
      // Two steps: an event may already have moved the status along.
      await this.prisma.marketingDelivery.update({
        where: { id: p.id },
        data: { messageId: result.messageId, sentAt: now },
      });
      await this.settle(p.id, { status: 'SENT' });
      if (p.contactId)
        await this.prisma.marketingContact.update({
          where: { id: p.contactId },
          data: { lastEmailedAt: now },
        });
      return 'sent';
    }
    if (result.retry === 'later') {
      await this.settle(p.id, { status: 'QUEUED', claimedAt: null });
      if (result.stop) {
        this.logger.error(`News stopped by Amazon: ${result.error}`);
        await this.prisma.marketingPlatform.update({
          where: PLATFORM,
          data: {
            paused: true,
            pausedAt: new Date(),
            pausedReason: `Amazon refused: ${result.error}`.slice(0, 300),
          },
        });
      }
      return 'stop';
    }
    this.logger.warn(`News ${p.id} not sent: ${result.error}`);
    await this.settle(p.id, {
      status: 'FAILED',
      error: result.error.slice(0, 300),
    });
    return 'not';
  }

  /** They may have stopped it since the list was made. */
  private async notAnyMore(p: Claimed): Promise<string | null> {
    if (p.contactId) {
      const c = await this.prisma.marketingContact.findUnique({
        where: { id: p.contactId },
        select: { status: true },
      });
      if (c?.status !== 'SUBSCRIBED') return 'Stopped the emails';
    } else {
      const s = await this.prisma.marketingSubscriber.findUnique({
        where: { email: p.email },
      });
      if (s?.active === false) return 'Stopped the emails';
    }
    const dead = await this.prisma.suppressedEmail.findUnique({
      where: { email: p.email },
    });
    return dead ? 'This address does not accept email' : null;
  }

  private async finish() {
    const done = await this.prisma.marketingCampaign.findMany({
      where: {
        status: 'SENDING',
        deliveries: { none: { status: { in: ['QUEUED', 'SENDING'] } } },
      },
    });
    for (const c of done) {
      const { count } = await this.prisma.marketingCampaign.updateMany({
        where: { id: c.id, status: 'SENDING' },
        data: { status: 'SENT', finishedAt: new Date() },
      });
      if (!count) continue;
      const sent = await this.prisma.marketingDelivery.count({
        where: { campaignId: c.id, sentAt: { not: null } },
      });
      await this.campaigns.tell(
        c,
        'sent',
        `“${c.name}” went out to ${sent} ${sent === 1 ? 'person' : 'people'}`,
        'See who opened it and what they pressed.',
      );
    }
  }
}

/** Not from a business that is paused or whose plan has ended. */
const ALLOWED = {
  OR: [
    { tenantId: null },
    {
      tenant: {
        marketingSettings: { is: { status: 'ACTIVE' } },
        subscriptions: { is: { status: { in: ['ACTIVE', 'TRIAL'] } } },
      },
    },
  ],
} satisfies Prisma.MarketingCampaignWhereInput;
