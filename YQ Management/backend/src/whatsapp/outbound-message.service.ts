import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { MultiTenantEmailService } from '../email/multi-tenant-email.service';
import { createBrandEmailLayout } from '../email/email-layout';
import { loadTenantLook } from '../email/tenant-look';
import { RealtimeBus } from '../events/realtime.bus';
import { phoneMatchCondition } from '../utils/phone.util';
import { decryptFields, encryptFields } from '../crypto';
import { SmsService } from './sms/sms.service';

export type DeliveryStatus = 'SENT' | 'DELIVERED' | 'READ' | 'FAILED';

/** Assistant replies, staff alerts and test sends never become customer emails. */
export const REPLY_EVENT = 'REPLY';
export const TEST_EVENT = 'TEST';
const NO_FALLBACK_EVENTS = [
  REPLY_EVENT,
  TEST_EVENT,
  'STAFF_ALERT',
  'NEGATIVE_REVIEW',
];

/** A later report may only move a message forward. Reports can arrive out of order. */
const MAY_REPLACE: Record<DeliveryStatus, string[]> = {
  SENT: ['QUEUED'],
  DELIVERED: ['QUEUED', 'SENT'],
  READ: ['QUEUED', 'SENT', 'DELIVERED'],
  FAILED: ['QUEUED', 'SENT'],
};

export interface DeliveryReport {
  tenantId?: string;
  /** Our own row id, echoed back by Meta. Survives a report that beats our save. */
  messageId?: string;
  providerMessageId?: string;
  status: DeliveryStatus;
  at?: Date;
  errorCode?: string;
  errorReason?: string;
  pricing?: { billable?: boolean; category?: string };
}

const escapeHtml = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/** Stores every outbound message, its delivery reports and its fallback. */
@Injectable()
export class OutboundMessageService {
  private readonly logger = new Logger(OutboundMessageService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly email: MultiTenantEmailService,
    private readonly sms: SmsService,
    private readonly realtime: RealtimeBus,
  ) {}

  async create(
    data: Prisma.OutboundMessageUncheckedCreateInput,
  ): Promise<string> {
    const row = await this.prisma.outboundMessage.create({
      data: encryptFields('OutboundMessage', data),
      select: { id: true },
    });
    return row.id;
  }

  async markSent(
    id: string,
    data: { providerMessageId?: string; templateName?: string },
  ): Promise<void> {
    await this.prisma.outboundMessage.update({ where: { id }, data });
    await this.prisma.outboundMessage.updateMany({
      where: { id, status: 'QUEUED' },
      data: { status: 'SENT', sentAt: new Date() },
    });
  }

  async markFailed(
    id: string,
    error: { code?: string; reason?: string },
  ): Promise<void> {
    await this.prisma.outboundMessage.updateMany({
      where: { id, status: { in: MAY_REPLACE.FAILED } },
      data: {
        status: 'FAILED',
        failedAt: new Date(),
        errorCode: error.code,
        errorReason: error.reason,
      },
    });
  }

  /** Applies a delivery report. Safe to call twice with the same report. */
  async applyReport(report: DeliveryReport): Promise<void> {
    const ids: Prisma.OutboundMessageWhereInput[] = [];
    if (report.messageId && UUID.test(report.messageId))
      ids.push({ id: report.messageId });
    if (report.providerMessageId)
      ids.push({ providerMessageId: report.providerMessageId });
    if (!ids.length) return;

    const at = report.at || new Date();
    const row = await this.prisma.outboundMessage.findFirst({
      where: {
        OR: ids,
        ...(report.tenantId ? { tenantId: report.tenantId } : {}),
      },
    });

    if (row) {
      const moved = await this.prisma.outboundMessage.updateMany({
        where: { id: row.id, status: { in: MAY_REPLACE[report.status] } },
        data: {
          status: report.status,
          ...(report.providerMessageId
            ? { providerMessageId: report.providerMessageId }
            : {}),
          ...(report.status === 'SENT' ? { sentAt: at } : {}),
          ...(report.status === 'DELIVERED' ? { deliveredAt: at } : {}),
          ...(report.status === 'READ'
            ? { readAt: at, deliveredAt: row.deliveredAt || at }
            : {}),
          ...(report.status === 'FAILED'
            ? {
                failedAt: at,
                errorCode: report.errorCode,
                errorReason: report.errorReason,
              }
            : {}),
        },
      });
      if (report.pricing?.billable !== undefined) {
        await this.prisma.outboundMessage.updateMany({
          where: { id: row.id, billedAt: null },
          data: {
            billable: report.pricing.billable,
            pricingCategory: report.pricing.category,
            billedAt: at,
          },
        });
      }
      if (report.status === 'FAILED' && moved.count > 0)
        await this.deliverFallback(row.id);
    }

    await this.updateLogs(report, row?.tenantId || report.tenantId, at);
  }

  /** Keeps the two older log tables, which the delivery screens read, in step. */
  private async updateLogs(
    report: DeliveryReport,
    tenantId: string | undefined,
    at: Date,
  ) {
    const { providerMessageId, status } = report;
    if (!providerMessageId || !tenantId) return;
    const earlier = MAY_REPLACE[status];
    await this.prisma.notificationLog.updateMany({
      where: { tenantId, providerMessageId, status: { in: earlier } },
      data: {
        status,
        ...(status === 'FAILED'
          ? { errorCode: report.errorReason || report.errorCode }
          : {}),
      },
    });
    await this.prisma.communicationLog.updateMany({
      where: {
        tenantId,
        providerId: providerMessageId,
        status: { in: earlier.map((s) => s.toLowerCase()) },
      },
      data: {
        status: status.toLowerCase(),
        ...(status === 'DELIVERED' ? { deliveredAt: at } : {}),
        ...(status === 'READ' ? { readAt: at } : {}),
        ...(status === 'FAILED'
          ? { failedAt: at, error: report.errorReason }
          : {}),
      },
    });
    this.realtime.broadcastTenantUpdate(
      tenantId,
      'COMMUNICATION_STATUS_UPDATE',
      {
        messageId: providerMessageId,
        status: status.toLowerCase(),
        reason: report.errorReason,
      },
    );
  }

  /**
   * The email address on file for a phone, but only when it is unambiguous:
   * families often share a number and must not get each other's messages.
   */
  async emailForPhone(tenantId: string, phone: string): Promise<string | null> {
    const customers = await this.prisma.customer.findMany({
      where: {
        tenantId,
        phone: phoneMatchCondition(phone),
        email: { not: null },
      },
      select: { email: true },
      take: 5,
    });
    const emails = new Set(
      customers.map((c) => c.email?.trim().toLowerCase()).filter(Boolean),
    );
    return emails.size === 1 ? customers[0].email : null;
  }

  /** Emails the message once, or sends an SMS when the workspace uses SMS. */
  async deliverFallback(id: string): Promise<'EMAIL' | 'SMS' | null> {
    const row = decryptFields(
      'OutboundMessage',
      await this.prisma.outboundMessage.findUnique({
        where: { id },
        include: { tenant: { select: { name: true, smsConnected: true } } },
      }),
    );
    if (
      !row?.body ||
      row.channel !== 'WHATSAPP' ||
      NO_FALLBACK_EVENTS.includes(row.eventType || '')
    )
      return null;
    const claimed = await this.prisma.outboundMessage.updateMany({
      where: { id, emailedAt: null },
      data: { emailedAt: new Date() },
    });
    if (claimed.count === 0) return null;

    const to =
      row.fallbackEmail ||
      (await this.emailForPhone(row.tenantId, row.recipient));
    if (to) {
      const subject =
        row.fallbackSubject || `A message from ${row.tenant.name}`;
      const content = escapeHtml(row.body)
        .replace(/https?:\/\/[^\s<]+/g, (url) => `<a href="${url}">${url}</a>`)
        .replace(/\n/g, '<br/>');
      const look = await loadTenantLook(this.prisma, row.tenantId);
      const result = await this.email
        .sendEmail({
          tenantId: row.tenantId,
          to,
          subject,
          html: createBrandEmailLayout({
            title: subject,
            headerTitle: look.name,
            brandColor: look.color,
            logoUrl: look.logoUrl,
            content: `<p style="line-height:1.6;font-size:14px;">${content}</p>`,
          }),
          text: row.body,
        })
        .catch((err: unknown) => ({
          success: false,
          error: err instanceof Error ? err.message : String(err),
          messageId: undefined,
        }));
      await this.prisma.notificationLog.create({
        data: {
          tenantId: row.tenantId,
          ticketId: row.ticketId,
          eventType: row.eventType || 'MESSAGE',
          channel: 'EMAIL',
          status: result.success ? 'SENT' : 'FAILED',
          providerMessageId: result.messageId,
          errorCode: result.error,
        },
      });
      if (result.success) return 'EMAIL';
      this.logger.warn(`Fallback email failed for message ${id}`);
    }

    if (row.tenant.smsConnected && this.sms.isEnabled()) {
      const result = await this.sms.send({
        tenantId: row.tenantId,
        to: row.recipient,
        body: row.body,
        eventType: row.eventType || undefined,
        ticketId: row.ticketId || undefined,
      });
      if (result.success) return 'SMS';
    }

    // Nothing went out. emailedAt means "already emailed", so clear the claim.
    await this.prisma.outboundMessage.update({
      where: { id },
      data: { emailedAt: null },
    });
    return null;
  }

  /** Messages held because the 24-hour window was shut, once the customer replies. */
  async takeHeldMessages(tenantId: string, phone: string): Promise<string[]> {
    const rows = await this.prisma.outboundMessage.findMany({
      where: {
        tenantId,
        recipient: phone,
        heldForReply: true,
        createdAt: { gte: new Date(Date.now() - 7 * 86400000) },
      },
      orderBy: { createdAt: 'asc' },
      take: 5,
    });
    const taken: string[] = [];
    for (const row of rows) {
      const { count } = await this.prisma.outboundMessage.updateMany({
        where: { id: row.id, heldForReply: true },
        data: { heldForReply: false },
      });
      const { body } = decryptFields('OutboundMessage', row);
      if (count && body) taken.push(body);
    }
    return taken;
  }

  /** Counts only what the provider reported as chargeable. No prices are assumed. */
  async monthlyUsage(tenantId: string, month: string) {
    const start = new Date(`${month}-01T00:00:00.000Z`);
    const end = new Date(start);
    end.setUTCMonth(end.getUTCMonth() + 1);
    const [byCategory, byStatus] = await Promise.all([
      this.prisma.outboundMessage.groupBy({
        by: ['pricingCategory'],
        where: { tenantId, billable: true, billedAt: { gte: start, lt: end } },
        _count: { _all: true },
      }),
      this.prisma.outboundMessage.groupBy({
        by: ['channel', 'status'],
        where: { tenantId, createdAt: { gte: start, lt: end } },
        _count: { _all: true },
      }),
    ]);
    const categories = byCategory
      .map((g) => ({
        category: g.pricingCategory || 'other',
        count: g._count._all,
      }))
      .sort((a, b) => b.count - a.count);
    return {
      month,
      billableTotal: categories.reduce((n, c) => n + c.count, 0),
      byCategory: categories,
      delivery: byStatus.map((g) => ({
        channel: g.channel,
        status: g.status,
        count: g._count._all,
      })),
    };
  }

  async recentFailures(tenantId: string) {
    return this.prisma.outboundMessage.findMany({
      where: { tenantId, status: 'FAILED' },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        channel: true,
        recipient: true,
        eventType: true,
        errorReason: true,
        emailedAt: true,
        createdAt: true,
      },
    });
  }
}
