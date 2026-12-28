import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { EmailService } from '../email/email.service';
import { DomainEvents, type SesMailEvent } from '../events/domain-events';
import { PrismaService } from '../prisma/prisma.service';
import { CampaignsService } from './campaigns.service';
import { ContactsService } from './contacts.service';
import { PLATFORM } from './news-mailer';

export interface Record30 {
  sent: number;
  bounced: number;
  complained: number;
}

/**
 * Amazon asks senders to stay under 2% dead addresses and 0.1% complaints.
 * We stop a business a little above that, long before Amazon stops all of us.
 * A few unlucky ones in a small list are no pattern yet.
 */
export function tooBad(r: Record30): string | null {
  const share = (n: number) =>
    `${((n / Math.max(1, r.sent)) * 100).toFixed(1)}%`;
  if (r.bounced >= 5 && r.bounced / r.sent > 0.03)
    return `Too many addresses do not work (${r.bounced} of ${r.sent}, ${share(r.bounced)}).`;
  if (r.complained >= 2 && r.complained / r.sent > 0.003)
    return `Too many people called the emails spam (${r.complained} of ${r.sent}, ${share(r.complained)}).`;
  return null;
}

/** The same for everything we send together, over one day. */
export function allTooBad(r: Record30): string | null {
  if (r.sent < 200) return null;
  if (
    r.bounced / r.sent > 0.04 ||
    (r.complained >= 3 && r.complained / r.sent > 0.002)
  )
    return `Too many bounces or complaints today (${r.bounced} bounced and ${r.complained} complained of ${r.sent}).`;
  return null;
}

/** What Amazon tells us about news after it was sent. */
@Injectable()
export class NewsEventsService {
  private readonly logger = new Logger(NewsEventsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly contacts: ContactsService,
    private readonly campaigns: CampaignsService,
    private readonly email: EmailService,
  ) {}

  @OnEvent(DomainEvents.NewsMailEvent)
  async heard(event: SesMailEvent) {
    try {
      await this.handle(event);
    } catch (e) {
      this.logger.error(`Mail event not handled: ${(e as Error).message}`);
    }
  }

  /** True when the event was about news, so nobody else has to look at it. */
  async handle(event: SesMailEvent): Promise<boolean> {
    const tag = event.mail?.tags?.newsDelivery?.[0];
    const messageId = event.mail?.messageId;
    if (!tag) return false;
    if (tag.startsWith('test-')) return true;
    const found = await this.prisma.marketingDelivery.findFirst({
      where: { OR: [{ id: tag }, ...(messageId ? [{ messageId }] : [])] },
    });
    await this.prisma.marketingPlatform.updateMany({
      where: PLATFORM,
      data: { lastEventAt: new Date() },
    });
    if (!found) return true;
    const at = new Date();
    const where = { id: found.id };
    switch (event.eventType ?? event.notificationType) {
      case 'Delivery':
        await this.prisma.marketingDelivery.updateMany({
          where: { ...where, deliveredAt: null },
          data: { deliveredAt: at },
        });
        await this.prisma.marketingDelivery.updateMany({
          where: { ...where, status: { in: ['SENDING', 'SENT'] } },
          data: { status: 'DELIVERED' },
        });
        break;
      case 'Bounce': {
        // A full mailbox may work again tomorrow.
        const dead = event.bounce?.bounceType === 'Permanent';
        const { count } = await this.prisma.marketingDelivery.updateMany({
          where: { ...where, status: { not: 'BOUNCED' } },
          data: {
            status: dead ? 'BOUNCED' : 'FAILED',
            error: dead
              ? 'This address does not exist'
              : 'The mailbox did not take it this time',
          },
        });
        if (!count || !dead) break;
        await this.contacts.stopFor(found.email, 'BOUNCED', found.tenantId);
        await this.judge(found.tenantId);
        break;
      }
      case 'Complaint': {
        const { count } = await this.prisma.marketingDelivery.updateMany({
          where: { ...where, status: { not: 'COMPLAINED' } },
          data: { status: 'COMPLAINED', stoppedAt: at },
        });
        if (!count) break;
        await this.contacts.stopFor(found.email, 'COMPLAINED', found.tenantId);
        await this.judge(found.tenantId);
        break;
      }
      case 'Reject':
        await this.prisma.marketingDelivery.updateMany({
          where,
          data: {
            status: 'FAILED',
            error: event.reject?.reason?.slice(0, 200) ?? 'Refused by Amazon',
          },
        });
        break;
      case 'Open':
        if (!event.open?.isBotEvent) await this.first(found.id, 'openedAt', at);
        break;
      case 'Click':
        if (event.click?.isBotEvent) break;
        await this.first(found.id, 'clickedAt', at);
        // Pictures may be off; whoever clicks has opened it.
        await this.first(found.id, 'openedAt', at);
        break;
    }
    return true;
  }

  private first(id: string, field: 'openedAt' | 'clickedAt', at: Date) {
    return this.prisma.marketingDelivery.updateMany({
      where: { id, [field]: null },
      data: { [field]: at },
    });
  }

  async record(
    tenantId: string | null | undefined,
    days: number,
  ): Promise<Record30> {
    const since = new Date(Date.now() - days * 86_400_000);
    const where = {
      sentAt: { gt: since },
      ...(tenantId === undefined ? {} : { tenantId }),
    };
    const [sent, bounced, complained] = await Promise.all([
      this.prisma.marketingDelivery.count({ where }),
      this.prisma.marketingDelivery.count({
        where: { ...where, status: 'BOUNCED' },
      }),
      this.prisma.marketingDelivery.count({
        where: { ...where, status: 'COMPLAINED' },
      }),
    ]);
    return { sent, bounced, complained };
  }

  /** Stops one business, or everybody, before Amazon does it for us. */
  private async judge(tenantId: string | null) {
    if (tenantId) {
      const why = tooBad(await this.record(tenantId, 30));
      if (why) {
        const { count } = await this.prisma.marketingSettings.updateMany({
          where: { tenantId, status: 'ACTIVE' },
          data: {
            status: 'PAUSED_AUTO',
            statusReason: why,
            statusAt: new Date(),
          },
        });
        if (count) {
          this.logger.warn(`News of ${tenantId} paused: ${why}`);
          await this.campaigns.tell(
            { id: 'news', tenantId },
            `paused-${Date.now()}`,
            'We paused your email news',
            `${why} Your tickets, reminders and codes still go out. Contact us, and we will look at your list together.`,
          );
        }
      }
    }
    const all = allTooBad(await this.record(undefined, 1));
    if (!all) return;
    const { count } = await this.prisma.marketingPlatform.updateMany({
      where: { ...PLATFORM, paused: false },
      data: { paused: true, pausedAt: new Date(), pausedReason: all },
    });
    if (!count) return;
    const admins = await this.prisma.user.findMany({
      where: { role: 'SUPER_ADMIN', tenantId: { not: '' } },
      select: { email: true },
    });
    for (const a of admins)
      await this.email.sendNotice(a.email, {
        subject: 'Email news is paused for every business',
        lines: [
          all,
          'Look at which business it comes from before you start it again.',
        ],
        button: { text: 'Open email controls', path: '/super-admin/email' },
      });
  }
}
