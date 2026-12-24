import { hasBrevo, sendWithBrevo } from './brevo';
import { systemEmail } from '../config/public-identity';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import {
  SESv2Client,
  SendEmailCommand,
  CreateEmailIdentityCommand,
  GetEmailIdentityCommand,
} from '@aws-sdk/client-sesv2';
import ical, { ICalCalendarMethod } from 'ical-generator';
import * as nodemailer from 'nodemailer';
import { decryptSmtpConfig } from './email-crypto.util';
import { createBrandEmailLayout } from './email-layout';
import {
  connectMailServer,
  mailServerProblem,
  type MailServer,
} from './mail-server';
import { loadTenantLook, tenantLook } from './tenant-look';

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

const OWN_SENDER_OFF = {
  success: false,
  error:
    'Sending from your own domain or address is not available yet. Use your own mail server, or the Qmova sender.',
};

const TAKEN = {
  success: false,
  error:
    'Another business on Qmova already uses this. Contact us if it is yours.',
};

const safeName = (value: string) => value.replace(/[\r\n"<>]/g, '').trim();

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
      region: process.env.AWS_REGION || 'us-east-1',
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
   * Check if an email address is in the global suppression list (Hard Bounces & Complaints)
   */
  async isEmailSuppressed(email: string): Promise<boolean> {
    const suppressed = await this.prisma.suppressedEmail.findUnique({
      where: { email: email.toLowerCase().trim() },
    });
    return !!suppressed;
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
    const calendar = ical({ name: 'Qmova Appointment' });
    calendar.method(ICalCalendarMethod.REQUEST);
    calendar.createEvent({
      start: event.startTime,
      end: event.endTime,
      summary: event.summary,
      description: event.description || '',
      location: event.location || '',
      organizer: {
        name: event.organizerName || 'Qmova Appointment',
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
          return {
            success: true,
            messageId: result.messageId,
            provider: 'CUSTOM_SMTP',
          };
        } catch (smtpErr: any) {
          this.logger.error(
            `CUSTOM_SMTP dispatch failed: ${smtpErr.message}. Falling back to SES.`,
          );
        }
      }
    }

    // Resolve From Header for SES
    let fromHeader = `"${fromName}" <${this.defaultSender}>`;
    const replyToHeader = look.replyTo || this.defaultSender;

    if (
      settings?.senderMode === 'CUSTOM_DOMAIN' &&
      settings.customDomain &&
      settings.sesVerificationStatus === 'SUCCESS'
    ) {
      fromHeader = `"${fromName}" <${settings.customFromEmail || `bookings@${settings.customDomain}`}>`;
    } else if (
      settings?.senderMode === 'CUSTOM_EMAIL' &&
      settings.customFromEmail &&
      settings.sesVerificationStatus === 'SUCCESS'
    ) {
      fromHeader = `"${fromName}" <${settings.customFromEmail}>`;
    }

    // 4. Send via SES v2 or Mock (fail closed in production when creds are absent)
    const isMock =
      !process.env.AWS_ACCESS_KEY_ID ||
      process.env.AWS_ACCESS_KEY_ID === 'mock' ||
      !process.env.AWS_SECRET_ACCESS_KEY ||
      process.env.AWS_SECRET_ACCESS_KEY === 'mock';

    const viaBrevo = async () => {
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

    if (isMock) {
      if (hasBrevo()) return viaBrevo();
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

    try {
      const hasAttachment =
        Boolean(options.attachments && options.attachments.length > 0) ||
        Boolean(options.calendarEvent) ||
        Boolean(options.icsContent);

      let command: SendEmailCommand;

      if (hasAttachment) {
        // Build RFC 2822 Raw MIME message to properly deliver attachments & calendar invites
        const rawBuffer = await this.buildRawMimeMessage(
          fromHeader,
          cleanEmail,
          replyToHeader,
          options,
        );

        command = new SendEmailCommand({
          FromEmailAddress: fromHeader,
          Destination: {
            ToAddresses: [cleanEmail],
          },
          ReplyToAddresses: [replyToHeader],
          Content: {
            Raw: {
              Data: rawBuffer,
            },
          },
          EmailTags: [
            { Name: 'tenantId', Value: options.tenantId },
            { Name: 'service', Value: 'qmova-notifications' },
          ],
        });
      } else {
        // Standard Simple message
        command = new SendEmailCommand({
          FromEmailAddress: fromHeader,
          Destination: {
            ToAddresses: [cleanEmail],
          },
          ReplyToAddresses: [replyToHeader],
          Content: {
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

      const response = await this.sesClient.send(command);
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
      if (hasBrevo()) return viaBrevo();
      return { success: false, error: err.message, provider: 'AWS_SES_V2' };
    }
  }

  /**
   * All businesses share one mail account, so a domain or address one business
   * confirmed must never become available to another.
   */
  private async usedByAnother(
    tenantId: string,
    domain: string,
    address?: string,
  ): Promise<boolean> {
    const other = await this.prisma.tenantEmailSettings.findFirst({
      where: {
        tenantId: { not: tenantId },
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

  get platformSender(): string {
    return this.defaultSender;
  }

  /**
   * Verify and configure a custom domain on AWS SES v2 (Generates DKIM CNAME records)
   */
  async configureCustomDomain(tenantId: string, rawDomain: string) {
    const domain = String(rawDomain ?? '')
      .trim()
      .toLowerCase();
    if (!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(domain)) {
      return {
        success: false,
        error: 'Enter a domain like yourbusiness.co.za.',
      };
    }
    if (await this.usedByAnother(tenantId, domain)) return TAKEN;
    const isMock =
      !process.env.AWS_ACCESS_KEY_ID ||
      process.env.AWS_ACCESS_KEY_ID === 'mock';

    if (isMock) {
      if (process.env.NODE_ENV === 'production') return OWN_SENDER_OFF;
      const mockDkim = [
        {
          type: 'CNAME',
          name: `qmova1._domainkey.${domain}`,
          value: `qmova1.dkim.amazonses.com`,
          status: 'SUCCESS',
        },
        {
          type: 'CNAME',
          name: `qmova2._domainkey.${domain}`,
          value: `qmova2.dkim.amazonses.com`,
          status: 'SUCCESS',
        },
        {
          type: 'CNAME',
          name: `qmova3._domainkey.${domain}`,
          value: `qmova3.dkim.amazonses.com`,
          status: 'SUCCESS',
        },
        {
          type: 'MX',
          name: `mail.${domain}`,
          value: `feedback-smtp.${process.env.AWS_REGION || 'af-south-1'}.amazonses.com`,
          status: 'SUCCESS',
        },
      ];

      await this.prisma.tenantEmailSettings.upsert({
        where: { tenantId },
        update: {
          customDomain: domain,
          sesVerificationStatus: 'SUCCESS',
          dnsRecords: mockDkim,
        },
        create: {
          tenantId,
          displayName: '',
          replyToEmail: '',
          customDomain: domain,
          sesVerificationStatus: 'SUCCESS',
          dnsRecords: mockDkim,
        },
      });

      return { success: true, status: 'SUCCESS', dnsRecords: mockDkim };
    }

    try {
      let identity: any = null;
      try {
        identity = await this.sesClient.send(
          new GetEmailIdentityCommand({ EmailIdentity: domain }),
        );
      } catch {
        identity = null;
      }

      if (!identity) {
        await this.sesClient.send(
          new CreateEmailIdentityCommand({
            EmailIdentity: domain,
            DkimSigningAttributes: {
              NextSigningKeyLength: 'RSA_2048_BIT',
            },
          }),
        );
        identity = await this.sesClient.send(
          new GetEmailIdentityCommand({ EmailIdentity: domain }),
        );
      }

      const dkimTokens = identity.DkimAttributes?.Tokens || [];
      const dnsRecords = dkimTokens.map((token: string) => ({
        type: 'CNAME',
        name: `${token}._domainkey.${domain}`,
        value: `${token}.dkim.amazonses.com`,
        status: identity.DkimAttributes?.Status || 'PENDING',
      }));

      const status =
        identity.DkimAttributes?.Status === 'SUCCESS' ? 'SUCCESS' : 'PENDING';

      await this.prisma.tenantEmailSettings.upsert({
        where: { tenantId },
        update: {
          customDomain: domain,
          sesVerificationStatus: status,
          dnsRecords,
        },
        create: {
          tenantId,
          senderMode: 'CUSTOM_DOMAIN',
          displayName: '',
          replyToEmail: '',
          customDomain: domain,
          sesVerificationStatus: status,
          dnsRecords,
        },
      });

      return { success: true, status, dnsRecords };
    } catch (err: any) {
      this.logger.error(
        `Failed to configure custom domain ${domain}: ${err.message}`,
      );
      return { success: false, error: err.message };
    }
  }

  /**
   * Verify a single custom email address (e.g. Gmail/Outlook/Business email) on AWS SES v2
   */
  async verifyCustomEmailIdentity(tenantId: string, email: string) {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return { success: false, error: 'Enter a full email address.' };
    }
    if (
      await this.usedByAnother(tenantId, cleanEmail.split('@')[1], cleanEmail)
    ) {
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
      let verified = false;
      try {
        const existing = await this.sesClient.send(
          new GetEmailIdentityCommand({ EmailIdentity: cleanEmail }),
        );
        verified = Boolean(existing.VerifiedForSendingStatus);
      } catch {
        await this.sesClient.send(
          new CreateEmailIdentityCommand({ EmailIdentity: cleanEmail }),
        );
      }

      const status = verified ? 'SUCCESS' : 'PENDING';

      await this.prisma.tenantEmailSettings.upsert({
        where: { tenantId },
        update: {
          customFromEmail: cleanEmail,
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
      return { success: false, error: err.message };
    }
  }

  /**
   * Check live AWS SES verification status for tenant's custom domain or custom email
   */
  async refreshSesVerificationStatus(tenantId: string) {
    const settings = await this.prisma.tenantEmailSettings.findUnique({
      where: { tenantId },
    });
    if (!settings) {
      return { success: true, status: 'NOT_STARTED' };
    }

    const identityName =
      settings.senderMode === 'CUSTOM_DOMAIN'
        ? settings.customDomain
        : settings.senderMode === 'CUSTOM_EMAIL'
          ? settings.customFromEmail
          : null;

    if (!identityName) {
      return { success: true, status: settings.sesVerificationStatus };
    }

    const isMock =
      !process.env.AWS_ACCESS_KEY_ID ||
      process.env.AWS_ACCESS_KEY_ID === 'mock' ||
      !process.env.AWS_SECRET_ACCESS_KEY ||
      process.env.AWS_SECRET_ACCESS_KEY === 'mock';
    if (isMock) {
      return { success: true, status: settings.sesVerificationStatus };
    }

    try {
      const identity = await this.sesClient.send(
        new GetEmailIdentityCommand({ EmailIdentity: identityName }),
      );
      const dkimStatus = identity.DkimAttributes?.Status;
      const isVerified =
        Boolean(identity.VerifiedForSendingStatus) || dkimStatus === 'SUCCESS';
      const status = isVerified
        ? 'SUCCESS'
        : dkimStatus === 'FAILED' || dkimStatus === 'TEMPORARY_FAILURE'
          ? 'FAILED'
          : 'PENDING';

      const dkimTokens = identity.DkimAttributes?.Tokens || [];
      const dnsRecords =
        settings.senderMode === 'CUSTOM_DOMAIN' && dkimTokens.length > 0
          ? dkimTokens.map((token) => ({
              type: 'CNAME',
              name: `${token}._domainkey.${identityName}`,
              value: `${token}.dkim.amazonses.com`,
              status: identity.DkimAttributes?.Status || 'PENDING',
            }))
          : (settings.dnsRecords as any);

      await this.prisma.tenantEmailSettings.update({
        where: { tenantId },
        data: {
          sesVerificationStatus: status,
          ...(dnsRecords ? { dnsRecords } : {}),
        },
      });

      return { success: true, status, dnsRecords, identity: identityName };
    } catch (err: any) {
      return { success: false, status: 'PENDING', error: err.message };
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

    const purposeLabel =
      params.purpose === 'recovery'
        ? 'ticket recovery code'
        : params.purpose === 'checkin'
          ? 'self check-in verification code'
          : 'verification code';

    const html = createBrandEmailLayout({
      title: `${brandName} Verification Code`,
      preheader: `Your verification code is ${params.code}`,
      headerTitle: brandName,
      brandColor: look.color,
      logoUrl: look.logoUrl,
      content: `
        <h2 style="margin:0 0 12px;font-size:20px;color:#0f172a;">Confirm your request</h2>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">
          Use the 6-digit ${purposeLabel} below to continue with <strong>${brandName}</strong>. This code expires in 5 minutes.
        </p>
        <div style="margin:24px 0;padding:18px 24px;border-radius:14px;background:#f8fafc;border:1px solid #e2e8f0;text-align:center;">
          <span style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:32px;font-weight:800;letter-spacing:8px;color:#0f172a;">
            ${params.code}
          </span>
        </div>
        <p style="margin:0;font-size:12px;color:#64748b;">
          If you didn&apos;t request this code, you can safely ignore this email.
        </p>
      `,
    });

    return this.sendEmail({
      tenantId: params.tenantId,
      to: cleanEmail,
      subject: `${params.code} is your ${brandName} verification code`,
      html,
      text: `Your ${brandName} ${purposeLabel} is ${params.code}. It expires in 5 minutes.`,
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
