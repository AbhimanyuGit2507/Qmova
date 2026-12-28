import { hasBrevo, sendWithBrevo } from './brevo';
import { systemEmail } from '../config/public-identity';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import {
  SESv2Client,
  SendEmailCommand,
  CreateEmailIdentityCommand,
  DeleteEmailIdentityCommand,
  GetEmailIdentityCommand,
} from '@aws-sdk/client-sesv2';
import ical, { ICalCalendarMethod } from 'ical-generator';
import { promises as dns } from 'node:dns';
import * as nodemailer from 'nodemailer';
import { decryptSmtpConfig } from './email-crypto.util';
import {
  createBrandEmailLayout,
  emailText,
  generateOtpBoxHtml,
} from './email-layout';
import { escapeHtml } from './templates/email-base.template';
import {
  connectMailServer,
  mailServerProblem,
  type MailServer,
} from './mail-server';
import { brandOf, loadTenantLook, tenantLook } from './tenant-look';
import {
  canSendForDomains,
  hasSes,
  isFreeMail,
  sendingDomain,
  sesRegion,
  type DnsRecord,
} from './sending-domain';
import {
  askDns,
  domainProof,
  hasProof,
  PLAN_GRACE_MS,
  proofRecord,
} from '../tenant/domain-proof';
import { isPlatformDomain } from '../tenant/web-address';
import { normalizePortalDomainInput, planFeaturesOf } from '@yq/shared';

export interface EmailSendOptions {
  tenantId: string;
  to: string;
  subject: string;
  html: string;
  text?: string;
  icsContent?: string;
  calendarEvent?: {
    summary: string;
    description?: string;
    location?: string;
    startTime: Date;
    endTime: Date;
    organizerName?: string;
    organizerEmail?: string;
  };
  attachments?: Array<{
    filename: string;
    content: Buffer | string;
    contentType?: string;
  }>;
  tags?: Record<string, string>;
  /** A branch's own sender name; the business name otherwise. */
  fromName?: string;
}

/** Complained about an email with news: no news from anyone any more. */
export const MARKETING_COMPLAINT = 'MARKETING_COMPLAINT';

const refuse = (error: string) => ({ success: false as const, error });

const OWN_SENDER_OFF = refuse(
  'Sending from your own domain or address is not available yet. Use your own mail server, or the Qmova sender.',
);

const TAKEN = refuse(
  'Another business on Qmova already uses this. Contact us if it is yours.',
);

const NO_SERVICE = refuse(
  'Our mail service did not answer. Nothing was changed. Try again in a few minutes.',
);

const safeName = (value: string) => value.replace(/[\r\n"<>]/g, '').trim();

/** The address a business may send from, once confirmed. */
export function ownAddress(
  settings: {
    senderMode: string;
    sesVerificationStatus: string;
    customDomain?: string | null;
    customFromEmail?: string | null;
  } | null,
): string | null {
  if (settings?.sesVerificationStatus !== 'SUCCESS') return null;
  const { senderMode, customDomain, customFromEmail } = settings;
  if (senderMode === 'CUSTOM_DOMAIN' && customDomain) {
    return customFromEmail?.endsWith(`@${customDomain}`)
      ? customFromEmail
      : `bookings@${customDomain}`;
  }
  // A confirmed domain says nothing about an address somewhere else.
  return senderMode === 'CUSTOM_EMAIL' && !customDomain
    ? (customFromEmail ?? null)
    : null;
}

@Injectable()
export class MultiTenantEmailService {
  private readonly logger = new Logger(MultiTenantEmailService.name);
  private readonly sesClient: SESv2Client;
  private readonly defaultDomain =
    process.env.SES_DEFAULT_DOMAIN || 'mail.qmova.yqbuddy.com';
  private readonly defaultSender =
    process.env.SES_DEFAULT_FROM_EMAIL ||
    process.env.BREVO_SENDER_EMAIL ||
    `notifications@${process.env.SES_DEFAULT_DOMAIN || 'mail.qmova.yqbuddy.com'}`;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly redisService?: RedisService,
  ) {
    this.sesClient = new SESv2Client({
      region: sesRegion(),
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'mock',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'mock',
      },
    });
  }

  private get redisClient() {
    return this.redisService?.client;
  }

  /**
   * Addresses that do not work or do not want our mail. Someone who called an
   * email with news spam gets no more news, but still gets sign-in codes and
   * messages about their own booking.
   */
  async isEmailSuppressed(email: string): Promise<boolean> {
    const suppressed = await this.prisma.suppressedEmail.findUnique({
      where: { email: email.toLowerCase().trim() },
    });
    return !!suppressed && suppressed.reason !== MARKETING_COMPLAINT;
  }

  /**
   * Add email to global suppression list
   */
  async suppressEmail(
    email: string,
    reason: 'HARD_BOUNCE' | 'COMPLAINT',
    tenantId?: string,
  ) {
    await this.prisma.suppressedEmail.upsert({
      where: { email: email.toLowerCase().trim() },
      update: { reason, tenantId: tenantId || null },
      create: {
        email: email.toLowerCase().trim(),
        reason,
        tenantId: tenantId || null,
      },
    });
    this.logger.warn(`Added ${email} to suppression list [${reason}]`);
  }

  /**
   * Check per-tenant circuit breaker: If bounce rate > 3% or complaint > 0.1%, pause sending
   */
  async isTenantCircuitBroken(
    tenantId: string,
  ): Promise<{ broken: boolean; reason?: string }> {
    if (!this.redisClient) return { broken: false };
    try {
      const bounceKey = `ses:bounces:24h:${tenantId}`;
      const sentKey = `ses:sent:24h:${tenantId}`;
      const complaintKey = `ses:complaints:24h:${tenantId}`;

      const [bounces, sent, complaints] = await Promise.all([
        this.redisClient.get(bounceKey),
        this.redisClient.get(sentKey),
        this.redisClient.get(complaintKey),
      ]);

      const sentCount = parseInt(sent || '0', 10);
      const bounceCount = parseInt(bounces || '0', 10);
      const complaintCount = parseInt(complaints || '0', 10);

      if (sentCount >= 50) {
        const bounceRate = (bounceCount / sentCount) * 100;
        const complaintRate = (complaintCount / sentCount) * 100;

        // Persist computed 24h bounce rate in database for tenant dashboard
        await this.prisma.tenantEmailSettings
          .update({
            where: { tenantId },
            data: { bounceRate24h: Math.round(bounceRate * 100) / 100 },
          })
          .catch(() => {});

        if (bounceRate > 3.0) {
          return {
            broken: true,
            reason: `Bounce rate exceeded 3.0% (${bounceRate.toFixed(1)}%)`,
          };
        }
        if (complaintRate > 0.1) {
          return {
            broken: true,
            reason: `Spam complaint rate exceeded 0.1% (${complaintRate.toFixed(2)}%)`,
          };
        }
      }
    } catch {
      // Redis unavailable, do not block delivery
    }
    return { broken: false };
  }

  /**
   * Generate .ics calendar attachment if not pre-compiled
   */
  generateIcsAttachment(
    event: NonNullable<EmailSendOptions['calendarEvent']>,
  ): string {
    const calendar = ical({ name: event.organizerName || 'Appointment' });
    calendar.method(ICalCalendarMethod.REQUEST);
    calendar.createEvent({
      start: event.startTime,
      end: event.endTime,
      summary: event.summary,
      description: event.description || '',
      location: event.location || '',
      organizer: {
        name: event.organizerName || 'Appointment',
        email: event.organizerEmail || systemEmail(),
      },
    });
    return calendar.toString();
  }

  /**
   * Builds an RFC 2822 Raw MIME message buffer using nodemailer
   */
  private async buildRawMimeMessage(
    fromHeader: string,
    to: string,
    replyTo: string,
    options: EmailSendOptions,
  ): Promise<Buffer> {
    const transporter = nodemailer.createTransport({
      streamTransport: true,
      buffer: true,
      newline: 'windows',
    });

    const attachments: any[] = [];

    // Add explicit attachments if any
    if (options.attachments && options.attachments.length > 0) {
      for (const att of options.attachments) {
        attachments.push({
          filename: att.filename,
          content: att.content,
          contentType: att.contentType,
        });
      }
    }

    // Add .ics calendar attachment and method=REQUEST alternative
    const icsContent =
      options.icsContent ||
      (options.calendarEvent
        ? this.generateIcsAttachment(options.calendarEvent)
        : null);
    if (icsContent) {
      attachments.push({
        filename: 'invite.ics',
        content: icsContent,
        contentType: 'text/calendar; charset=UTF-8; method=REQUEST',
      });
    }

    const mailOptions: nodemailer.SendMailOptions = {
      from: fromHeader,
      to,
      replyTo,
      subject: options.subject,
      html: options.html,
      text: options.text,
      attachments,
      icalEvent: icsContent
        ? {
            method: 'REQUEST',
            content: icsContent,
          }
        : undefined,
    };

    const info: any = await transporter.sendMail(mailOptions);
    return info.message;
  }

  /**
   * Main Multi-Tenant Email Dispatcher
   */
  async sendEmail(options: EmailSendOptions): Promise<{
    success: boolean;
    messageId?: string;
    error?: string;
    provider?: string;
  }> {
    const cleanEmail = options.to.toLowerCase().trim();

    // 1. Suppression Check
    if (await this.isEmailSuppressed(cleanEmail)) {
      this.logger.warn(`Skipping email to suppressed recipient: ${cleanEmail}`);
      return { success: false, error: 'EMAIL_SUPPRESSED' };
    }

    // 2. Circuit Breaker Check
    const circuit = await this.isTenantCircuitBroken(options.tenantId);
    if (circuit.broken) {
      this.logger.error(
        `Circuit breaker tripped for tenant ${options.tenantId}: ${circuit.reason}`,
      );
      return {
        success: false,
        error: `TENANT_CIRCUIT_BROKEN: ${circuit.reason}`,
      };
    }

    // 3. Resolve Sender Settings
    const settings = await this.prisma.tenantEmailSettings.findUnique({
      where: { tenantId: options.tenantId },
    });

    if (settings?.isEmailPaused) {
      this.logger.warn(
        `Tenant ${options.tenantId} email sending is paused by admin`,
      );
      return { success: false, error: 'TENANT_EMAIL_PAUSED' };
    }

    // Never "Qmova": customers must see who writes to them.
    const look = tenantLook(
      settings,
      await this.prisma.tenant.findUnique({
        where: { id: options.tenantId },
        select: { name: true, branding: true, supportEmail: true },
      }),
    );
    const fromName =
      safeName(options.fromName || '') || safeName(look.name) || 'Qmova';

    // Sender mode 1: CUSTOM_SMTP
    if (
      settings?.senderMode === 'CUSTOM_SMTP' &&
      settings.smtpConfigEncrypted
    ) {
      const smtpConfig = decryptSmtpConfig(settings.smtpConfigEncrypted);
      if (smtpConfig && smtpConfig.host && smtpConfig.port) {
        try {
          const transporter = await connectMailServer(smtpConfig as MailServer);

          const customFrom = `"${fromName}" <${smtpConfig.from || smtpConfig.user}>`;
          const icsContent =
            options.icsContent ||
            (options.calendarEvent
              ? this.generateIcsAttachment(options.calendarEvent)
              : null);

          const result = await transporter.sendMail({
            from: customFrom,
            to: cleanEmail,
            replyTo: look.replyTo || smtpConfig.from || smtpConfig.user,
            subject: options.subject,
            html: options.html,
            text: options.text,
            attachments: options.attachments,
            icalEvent: icsContent
              ? {
                  method: 'REQUEST',
                  content: icsContent,
                }
              : undefined,
          });

          this.logger.log(
            `Email dispatched via CUSTOM_SMTP to ${cleanEmail} (ID: ${result.messageId})`,
          );
          await this.ownSenderWorked(settings);
          return {
            success: true,
            messageId: result.messageId,
            provider: 'CUSTOM_SMTP',
          };
        } catch (smtpErr: any) {
          this.logger.error(
            `Own mail server of ${options.tenantId} failed: ${smtpErr.message}. Sending from our address.`,
          );
          await this.ownSenderFailed(
            options.tenantId,
            mailServerProblem(smtpErr),
          );
        }
      }
    }

    // The business's own address, once it has shown that it is theirs.
    const ownFrom = ownAddress(settings);
    const platformFrom = `"${fromName}" <${this.defaultSender}>`;
    const fromHeader = ownFrom ? `"${fromName}" <${ownFrom}>` : platformFrom;
    const replyToHeader = look.replyTo || ownFrom || this.defaultSender;

    // 4. Send via SES v2 or Mock (fail closed in production when creds are absent)
    const isMock =
      !process.env.AWS_ACCESS_KEY_ID ||
      process.env.AWS_ACCESS_KEY_ID === 'mock' ||
      !process.env.AWS_SECRET_ACCESS_KEY ||
      process.env.AWS_SECRET_ACCESS_KEY === 'mock';

    const viaBrevo = async (from: string | null) => {
      const ics =
        options.icsContent ||
        (options.calendarEvent
          ? this.generateIcsAttachment(options.calendarEvent)
          : null);
      const res = await sendWithBrevo({
        to: [cleanEmail],
        subject: options.subject,
        html: options.html,
        text: options.text,
        fromName,
        fromEmail: this.defaultSender,
        ownFrom: from ?? undefined,
        replyTo: look.replyTo || undefined,
        attachments: [
          ...(options.attachments ?? []),
          ...(ics ? [{ filename: 'invite.ics', content: ics }] : []),
        ],
      });
      if (res.success) this.logger.log(`Brevo email sent to ${cleanEmail}`);
      else this.logger.error(`Brevo failed for ${cleanEmail}: ${res.error}`);
      return { ...res, provider: 'BREVO' };
    };

    /** An email from our address is better than none. */
    const ownThenOurs = async <T extends { success: boolean; error?: string }>(
      send: (from: string | null) => Promise<T>,
    ): Promise<T> => {
      if (!ownFrom) return send(null);
      const own = await send(ownFrom);
      if (own.success) {
        await this.ownSenderWorked(settings);
        return own;
      }
      const ours = await send(null);
      if (ours.success) {
        await this.ownSenderFailed(
          options.tenantId,
          `Our mail service did not accept ${ownFrom}.`,
        );
      }
      return ours;
    };

    if (isMock) {
      if (hasBrevo()) return ownThenOurs(viaBrevo);
      if (process.env.NODE_ENV === 'production') {
        this.logger.error(
          `SES credentials missing in production — refusing mock send to ${cleanEmail}`,
        );
        return {
          success: false,
          error: 'SES_NOT_CONFIGURED',
          provider: 'AWS_SES_V2',
        };
      }
      this.logger.log(
        `[SES MOCK EMAIL] From: ${fromHeader} | To: ${cleanEmail} | Subject: "${options.subject}"${
          options.calendarEvent || options.icsContent
            ? ' [With .ics Calendar Attachment]'
            : ''
        }`,
      );
      return {
        success: true,
        messageId: `mock-ses-${Date.now()}`,
        provider: 'MOCK_SES',
      };
    }

    const viaSes = async (from: string | null) => {
      const header = from ? fromHeader : platformFrom;
      try {
        const response = await this.sesClient.send(
          await this.sesCommand(header, cleanEmail, replyToHeader, options),
        );
        this.logger.log(
          `SES email dispatched to ${cleanEmail} (ID: ${response.MessageId})`,
        );

        // Increment 24h sent metric in Redis (fixed window, not sliding forever)
        if (this.redisClient) {
          const sentKey = `ses:sent:24h:${options.tenantId}`;
          const count = await this.redisClient.incr(sentKey).catch(() => 0);
          if (count === 1) {
            await this.redisClient.expire(sentKey, 86400).catch(() => {});
          }
        }
        return {
          success: true,
          messageId: response.MessageId,
          provider: 'AWS_SES_V2',
        };
      } catch (err: any) {
        this.logger.error(
          `SES dispatch error for ${cleanEmail}: ${err.message}`,
          err.stack,
        );
        return { success: false, error: err.message, provider: 'AWS_SES_V2' };
      }
    };
    const sent = await ownThenOurs(viaSes);
    return !sent.success && hasBrevo() ? viaBrevo(null) : sent;
  }

  private async sesCommand(
    from: string,
    to: string,
    replyTo: string,
    options: EmailSendOptions,
  ): Promise<SendEmailCommand> {
    const hasAttachment =
      Boolean(options.attachments?.length) ||
      Boolean(options.calendarEvent) ||
      Boolean(options.icsContent);
    return new SendEmailCommand({
      FromEmailAddress: from,
      Destination: { ToAddresses: [to] },
      ReplyToAddresses: [replyTo],
      Content: hasAttachment
        ? {
            // The whole message, to carry attachments and calendar invites.
            Raw: {
              Data: await this.buildRawMimeMessage(from, to, replyTo, options),
            },
          }
        : {
            Simple: {
              Subject: { Data: options.subject, Charset: 'UTF-8' },
              Body: {
                Html: { Data: options.html, Charset: 'UTF-8' },
                Text: options.text
                  ? { Data: options.text, Charset: 'UTF-8' }
                  : undefined,
              },
            },
          },
      EmailTags: [
        { Name: 'tenantId', Value: options.tenantId },
        { Name: 'service', Value: 'qmova-notifications' },
      ],
    });
  }

  /** Shown in the email settings until an email goes out as it should. */
  private async ownSenderFailed(tenantId: string, reason: string) {
    await this.prisma.tenantEmailSettings
      .update({
        where: { tenantId },
        data: { ownSenderError: reason, ownSenderErrorAt: new Date() },
      })
      .catch(() => {});
  }

  private async ownSenderWorked(
    settings: { tenantId: string; ownSenderError?: string | null } | null,
  ) {
    if (!settings?.ownSenderError) return;
    await this.prisma.tenantEmailSettings
      .update({
        where: { tenantId: settings.tenantId },
        data: { ownSenderError: null, ownSenderErrorAt: null },
      })
      .catch(() => {});
  }

  /**
   * All businesses share one mail account, so a domain or address one business
   * confirmed must never become available to another. One that was only typed
   * in blocks nobody.
   */
  private async usedByAnother(
    tenantId: string,
    domain: string,
    address?: string,
  ): Promise<boolean> {
    const other = await this.prisma.tenantEmailSettings.findFirst({
      where: {
        tenantId: { not: tenantId },
        sesVerificationStatus: 'SUCCESS',
        OR: [
          { customDomain: { equals: domain, mode: 'insensitive' } },
          address
            ? { customFromEmail: { equals: address, mode: 'insensitive' } }
            : {
                customFromEmail: {
                  endsWith: `@${domain}`,
                  mode: 'insensitive',
                },
              },
        ],
      },
      select: { tenantId: true },
    });
    return Boolean(other);
  }

  /** Own domain or own confirmed address: needs our Amazon mail account. */
  ownSenderAvailable(): boolean {
    const key = process.env.AWS_ACCESS_KEY_ID;
    return (
      process.env.NODE_ENV !== 'production' || Boolean(key && key !== 'mock')
    );
  }

  /** Own domain: any of our mail services can do that. */
  ownDomainAvailable(): boolean {
    return process.env.NODE_ENV !== 'production' || canSendForDomains();
  }

  private async planIncludesDomain(tenantId: string): Promise<boolean> {
    const sub = await this.prisma.subscription.findUnique({
      where: { tenantId },
      select: {
        status: true,
        metadata: true,
        plan: { select: { features: true } },
      },
    });
    const active = sub?.status === 'ACTIVE' || sub?.status === 'TRIAL';
    return (
      active && planFeaturesOf({ subscriptions: sub }).customDomain === true
    );
  }

  get platformSender(): string {
    return this.defaultSender;
  }

  /**
   * Starts sending from a domain the business owns. It is used once the mail
   * service has found its records and the domain carries this business's code.
   */
  async configureCustomDomain(tenantId: string, rawDomain: string) {
    const domain = normalizePortalDomainInput(
      String(rawDomain ?? '').replace(/^.*@/, ''),
    ).replace(/^www\./, '');
    if (!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(domain)) {
      return refuse('Enter a domain like yourbusiness.co.za.');
    }
    if (isPlatformDomain(domain)) {
      return refuse('This is an address of ours. Enter a domain you own.');
    }
    if (isFreeMail(domain)) {
      return refuse(
        `Nobody can own ${domain}. To send from a mailbox there, choose “Your own mailbox”.`,
      );
    }
    if (!(await this.planIncludesDomain(tenantId))) {
      return refuse(
        'Your plan does not include your own domain. Move to a bigger plan to use it.',
      );
    }
    if (await this.usedByAnother(tenantId, domain)) return TAKEN;
    if (!this.ownDomainAvailable()) return OWN_SENDER_OFF;

    const before = await this.prisma.tenantEmailSettings.findUnique({
      where: { tenantId },
    });
    const same = before?.customDomain === domain;
    const look = await this.lookAtDomain(tenantId, domain);
    if (!look) return NO_SERVICE;

    const now = new Date();
    const data = {
      customDomain: domain,
      sesVerificationStatus: look.status,
      dnsRecords: look.records as object[],
      // An address elsewhere was confirmed for itself, not for this domain.
      customFromEmail: before?.customFromEmail?.endsWith(`@${domain}`)
        ? before.customFromEmail
        : null,
      domainAddedAt: (same && before?.domainAddedAt) || now,
      domainCheckedAt: now,
      // Their own mailbox goes on sending until they choose the domain.
      ...(before?.senderMode === 'CUSTOM_SMTP'
        ? {}
        : { senderMode: 'CUSTOM_DOMAIN' }),
    };
    await this.prisma.tenantEmailSettings.upsert({
      where: { tenantId },
      update: data,
      create: { tenantId, displayName: '', replyToEmail: '', ...data },
    });
    return { success: true, status: look.status, dnsRecords: look.records };
  }

  /** Stops using a domain or address of the business. We send again. */
  async forgetOwnSender(tenantId: string) {
    const settings = await this.prisma.tenantEmailSettings.findUnique({
      where: { tenantId },
      select: { senderMode: true },
    });
    if (!settings) return { success: true };
    await this.prisma.tenantEmailSettings.update({
      where: { tenantId },
      data: {
        customDomain: null,
        customFromEmail: null,
        sesVerificationStatus: 'NOT_STARTED',
        dnsRecords: [],
        domainAddedAt: null,
        domainCheckedAt: null,
        domainNotIncludedSince: null,
        ownSenderError: null,
        ownSenderErrorAt: null,
        ...(settings.senderMode === 'CUSTOM_SMTP'
          ? {}
          : { senderMode: 'DEFAULT' }),
      },
    });
    return { success: true };
  }

  /**
   * How far a domain is. Every business shares our mail account, so what the
   * mail service says is not enough: the code shows whose domain it is.
   * null: our mail service did not answer.
   */
  private async lookAtDomain(
    tenantId: string,
    domain: string,
  ): Promise<{
    status: string;
    records: DnsRecord[];
    /** The code was there before and nobody could tell us now. */
    unsure?: boolean;
  } | null> {
    const proof = domainProof(tenantId, domain);
    const own = proofRecord(domain, proof);
    if (!hasSes() && !hasBrevo()) {
      // A developer's computer: there is nothing to ask.
      return { status: 'SUCCESS', records: [{ ...own, found: true }] };
    }
    try {
      const [service, { found, unsure }, dmarc] = await Promise.all([
        sendingDomain(this.sesClient, domain),
        hasProof(domain, [proof]),
        askDns(() => dns.resolveTxt(`_dmarc.${domain}`)),
      ]);
      const hasDmarc = dmarc?.some((t) => /^v=DMARC1/i.test(t.join('')));
      const records: DnsRecord[] = [
        { ...own, found },
        ...service.records
          // A domain may have only one of these. Theirs stays.
          .filter((r) => !(r.optional && hasDmarc)),
      ];
      return {
        status:
          service.ready && found
            ? 'SUCCESS'
            : service.failed
              ? 'FAILED'
              : 'PENDING',
        records,
        unsure: service.ready && unsure,
      };
    } catch (err) {
      this.logger.error(
        `Mail service gave no answer about ${domain}: ${(err as Error).message}`,
      );
      return null;
    }
  }

  /**
   * Looks again at the domain of a business. One that worked is not switched
   * off by a service that is away; emails would then come from us for no reason.
   */
  async recheckDomain(tenantId: string): Promise<void> {
    const settings = await this.prisma.tenantEmailSettings.findUnique({
      where: { tenantId },
    });
    if (!settings?.customDomain) return;
    const domain = settings.customDomain;
    const included = await this.planIncludesDomain(tenantId);
    const notIncludedSince = included
      ? null
      : (settings.domainNotIncludedSince ?? new Date());
    const look =
      notIncludedSince &&
      Date.now() - notIncludedSince.getTime() >= PLAN_GRACE_MS
        ? { status: 'NOT_INCLUDED', records: [] }
        : await this.lookAtDomain(tenantId, domain);
    // No answer about a confirmed domain says nothing new.
    const news =
      look?.unsure && settings.sesVerificationStatus === 'SUCCESS'
        ? null
        : look;
    await this.prisma.tenantEmailSettings.updateMany({
      // They may have changed the domain while we looked.
      where: { tenantId, customDomain: domain },
      data: {
        domainCheckedAt: new Date(),
        domainNotIncludedSince: notIncludedSince,
        ...(news
          ? {
              sesVerificationStatus: news.status,
              dnsRecords: news.records,
            }
          : {}),
      },
    });
    if (news && news.status !== settings.sesVerificationStatus) {
      this.logger.log(
        `Sending domain of ${tenantId}: ${settings.sesVerificationStatus} to ${news.status}`,
      );
    }
  }

  /**
   * Verify a single custom email address (e.g. Gmail/Outlook/Business email) on AWS SES v2
   */
  async verifyCustomEmailIdentity(tenantId: string, email: string) {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return refuse('Enter a full email address.');
    }
    const domain = cleanEmail.split('@')[1];
    if (isPlatformDomain(domain) || cleanEmail === this.defaultSender) {
      return refuse('This is an address of ours. Enter one of your own.');
    }
    if (isFreeMail(domain)) {
      return refuse(
        `Emails we send for a ${domain} address end up in spam. Choose “Your own mailbox” to send from it.`,
      );
    }
    if (await this.usedByAnother(tenantId, domain, cleanEmail)) {
      return TAKEN;
    }
    const isMock =
      !process.env.AWS_ACCESS_KEY_ID ||
      process.env.AWS_ACCESS_KEY_ID === 'mock';

    if (isMock) {
      if (process.env.NODE_ENV === 'production') return OWN_SENDER_OFF;
      await this.prisma.tenantEmailSettings.upsert({
        where: { tenantId },
        update: {
          customFromEmail: cleanEmail,
          customDomain: null,
          dnsRecords: [],
          senderMode: 'CUSTOM_EMAIL',
          sesVerificationStatus: 'SUCCESS',
        },
        create: {
          tenantId,
          senderMode: 'CUSTOM_EMAIL',
          displayName: '',
          replyToEmail: cleanEmail,
          customFromEmail: cleanEmail,
          sesVerificationStatus: 'SUCCESS',
        },
      });
      return { success: true, email: cleanEmail, status: 'SUCCESS' };
    }

    try {
      const before = await this.prisma.tenantEmailSettings.findUnique({
        where: { tenantId },
        select: { customFromEmail: true },
      });
      const existing = await this.sesClient
        .send(new GetEmailIdentityCommand({ EmailIdentity: cleanEmail }))
        .catch(() => null);
      const verified =
        Boolean(existing?.VerifiedForSendingStatus) &&
        before?.customFromEmail === cleanEmail;
      if (!verified) {
        // Confirmed for a business that left us: ask the inbox again.
        if (existing) {
          await this.sesClient.send(
            new DeleteEmailIdentityCommand({ EmailIdentity: cleanEmail }),
          );
        }
        await this.sesClient.send(
          new CreateEmailIdentityCommand({ EmailIdentity: cleanEmail }),
        );
      }

      const status = verified ? 'SUCCESS' : 'PENDING';

      await this.prisma.tenantEmailSettings.upsert({
        where: { tenantId },
        update: {
          customFromEmail: cleanEmail,
          customDomain: null,
          dnsRecords: [],
          senderMode: 'CUSTOM_EMAIL',
          sesVerificationStatus: status,
        },
        create: {
          tenantId,
          senderMode: 'CUSTOM_EMAIL',
          displayName: '',
          replyToEmail: cleanEmail,
          customFromEmail: cleanEmail,
          sesVerificationStatus: status,
        },
      });

      return {
        success: true,
        email: cleanEmail,
        status,
        message: verified
          ? 'This address is ready to use.'
          : 'We sent a link to that inbox. Open it, then click Check again.',
      };
    } catch (err: any) {
      this.logger.error(
        `Failed to verify custom email ${cleanEmail}: ${err.message}`,
      );
      return NO_SERVICE;
    }
  }

  /** "Check again", for the domain or the address they are confirming. */
  async refreshSesVerificationStatus(tenantId: string) {
    const settings = await this.prisma.tenantEmailSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) return { success: true, status: 'NOT_STARTED' };

    if (settings.customDomain) {
      await this.recheckDomain(tenantId);
      const now = await this.prisma.tenantEmailSettings.findUnique({
        where: { tenantId },
        select: { sesVerificationStatus: true, dnsRecords: true },
      });
      return {
        success: true,
        status: now?.sesVerificationStatus,
        dnsRecords: now?.dnsRecords,
      };
    }

    const address = settings.customFromEmail;
    if (!address || !hasSes()) {
      return { success: true, status: settings.sesVerificationStatus };
    }
    try {
      const identity = await this.sesClient.send(
        new GetEmailIdentityCommand({ EmailIdentity: address }),
      );
      const status = identity.VerifiedForSendingStatus ? 'SUCCESS' : 'PENDING';
      await this.prisma.tenantEmailSettings.updateMany({
        where: { tenantId, customFromEmail: address },
        data: { sesVerificationStatus: status },
      });
      return { success: true, status };
    } catch (err: any) {
      this.logger.error(`No answer about ${address}: ${err.message}`);
      return NO_SERVICE;
    }
  }

  /**
   * Verify SMTP credentials cleanly via nodemailer
   */
  async testSmtpConnection(
    smtpConfig: MailServer,
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const transporter = await connectMailServer(smtpConfig);
      await transporter.verify();
      return { success: true };
    } catch (err) {
      return { success: false, error: mailServerProblem(err) };
    }
  }

  /**
   * Shared transactional OTP email dispatcher used across booking, check-in, and ticket recovery.
   */
  async sendVerificationOtpEmail(params: {
    tenantId: string;
    to: string;
    code: string;
    tenantName?: string;
    purpose?: 'booking' | 'recovery' | 'checkin';
  }) {
    const cleanEmail = params.to?.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      return { success: false, error: 'Invalid email address' };
    }

    const look = await loadTenantLook(this.prisma, params.tenantId);
    const brandName = look.name;

    const html = createBrandEmailLayout({
      title: `Your code for ${brandName}`,
      preheader: `Your code is ${params.code}`,
      brand: brandOf(look),
      reason: 'Did not ask for this code? You can ignore this email.',
      content: `${emailText(
        'Your code',
        `Type this code to go on with ${escapeHtml(brandName)}. It works for 5 minutes.`,
      )}${generateOtpBoxHtml(params.code)}`,
    });

    return this.sendEmail({
      tenantId: params.tenantId,
      to: cleanEmail,
      subject: `${params.code} is your code for ${brandName}`,
      html,
      text: `Your code for ${brandName} is ${params.code}. It works for 5 minutes.`,
    });
  }

  /**
   * Process AWS SNS Bounce & Complaint Webhooks
   */
  async handleSnsNotification(payload: any) {
    try {
      const notificationType = payload.notificationType || payload.eventType;
      const mail = payload.mail;
      const tenantIdTag = mail?.tags?.tenantId?.[0];

      if (notificationType === 'Bounce') {
        const bounce = payload.bounce;
        if (bounce.bounceType === 'Permanent') {
          for (const recipient of bounce.bouncedRecipients || []) {
            await this.suppressEmail(
              recipient.emailAddress,
              'HARD_BOUNCE',
              tenantIdTag,
            );
          }
          if (tenantIdTag && this.redisClient) {
            await this.redisClient
              .incr(`ses:bounces:24h:${tenantIdTag}`)
              .catch(() => {});
            await this.redisClient
              .expire(`ses:bounces:24h:${tenantIdTag}`, 86400)
              .catch(() => {});
          }
        }
      } else if (notificationType === 'Complaint') {
        const complaint = payload.complaint;
        for (const recipient of complaint.complainedRecipients || []) {
          await this.suppressEmail(
            recipient.emailAddress,
            'COMPLAINT',
            tenantIdTag,
          );
        }
        if (tenantIdTag && this.redisClient) {
          await this.redisClient
            .incr(`ses:complaints:24h:${tenantIdTag}`)
            .catch(() => {});
          await this.redisClient
            .expire(`ses:complaints:24h:${tenantIdTag}`, 86400)
            .catch(() => {});
        }
      }
    } catch (err: any) {
      this.logger.error(`Failed to handle SNS webhook: ${err.message}`);
    }
  }
}
