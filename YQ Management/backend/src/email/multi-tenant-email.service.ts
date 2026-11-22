import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  SESv2Client,
  SendEmailCommand,
  CreateEmailIdentityCommand,
  GetEmailIdentityCommand,
} from '@aws-sdk/client-sesv2';
import ical, { ICalCalendarMethod } from 'ical-generator';
import * as nodemailer from 'nodemailer';
import Redis from 'ioredis';
import { decryptSmtpConfig } from './email-crypto.util';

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
}

@Injectable()
export class MultiTenantEmailService {
  private readonly logger = new Logger(MultiTenantEmailService.name);
  private readonly sesClient: SESv2Client;
  private readonly redisClient: Redis;
  private readonly defaultDomain =
    process.env.SES_DEFAULT_DOMAIN || 'mail.qmova.yqbuddy.com';
  private readonly defaultSender = `notifications@${
    process.env.SES_DEFAULT_DOMAIN || 'mail.qmova.yqbuddy.com'
  }`;

  constructor(private readonly prisma: PrismaService) {
    this.sesClient = new SESv2Client({
      region: process.env.AWS_REGION || 'af-south-1',
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'mock',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'mock',
      },
    });

    const redisHost = process.env.REDIS_HOST || 'localhost';
    const redisPort = parseInt(process.env.REDIS_PORT || '6379', 10);
    this.redisClient = new Redis({
      host: redisHost,
      port: redisPort,
      lazyConnect: true,
    });
    this.redisClient.connect().catch(() => {});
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
        email: event.organizerEmail || 'notifications@qmova.com',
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

    // Sender mode 1: CUSTOM_SMTP
    if (
      settings?.senderMode === 'CUSTOM_SMTP' &&
      settings.smtpConfigEncrypted
    ) {
      const smtpConfig = decryptSmtpConfig(settings.smtpConfigEncrypted);
      if (smtpConfig && smtpConfig.host && smtpConfig.port) {
        try {
          const transporter = nodemailer.createTransport({
            host: smtpConfig.host,
            port: Number(smtpConfig.port),
            secure: smtpConfig.secure ?? Number(smtpConfig.port) === 465,
            auth: {
              user: smtpConfig.user,
              pass: smtpConfig.pass,
            },
            tls: {
              rejectUnauthorized: smtpConfig.rejectUnauthorized ?? true,
            },
          });

          const customFrom = `"${settings.displayName || 'Qmova'}" <${smtpConfig.from || smtpConfig.user}>`;
          const icsContent =
            options.icsContent ||
            (options.calendarEvent
              ? this.generateIcsAttachment(options.calendarEvent)
              : null);

          const result = await transporter.sendMail({
            from: customFrom,
            to: cleanEmail,
            replyTo:
              settings.replyToEmail || smtpConfig.from || smtpConfig.user,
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
    let fromHeader = `"${settings?.displayName || 'Qmova'}" <${this.defaultSender}>`;
    const replyToHeader = settings?.replyToEmail || 'support@qmova.com';

    if (
      settings?.senderMode === 'CUSTOM_DOMAIN' &&
      settings.customDomain &&
      settings.sesVerificationStatus === 'SUCCESS'
    ) {
      fromHeader = `"${settings.displayName}" <${settings.customFromEmail || `bookings@${settings.customDomain}`}>`;
    }

    // 4. Send via SES v2 or Mock
    const isMock =
      !process.env.AWS_ACCESS_KEY_ID ||
      process.env.AWS_ACCESS_KEY_ID === 'mock';

    if (isMock) {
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

      // Increment 24h sent metric in Redis
      await this.redisClient
        .incr(`ses:sent:24h:${options.tenantId}`)
        .catch(() => {});
      await this.redisClient
        .expire(`ses:sent:24h:${options.tenantId}`, 86400)
        .catch(() => {});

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
  }

  /**
   * Verify and configure a custom domain on AWS SES v2 (Generates DKIM CNAME records)
   */
  async configureCustomDomain(tenantId: string, domain: string) {
    const isMock =
      !process.env.AWS_ACCESS_KEY_ID ||
      process.env.AWS_ACCESS_KEY_ID === 'mock';

    if (isMock) {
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
          displayName: 'Macheni Health Centre',
          replyToEmail: 'support@macheni.co.za',
          customDomain: domain,
          sesVerificationStatus: 'SUCCESS',
          dnsRecords: mockDkim,
        },
      });

      return { success: true, status: 'SUCCESS', dnsRecords: mockDkim };
    }

    try {
      await this.sesClient.send(
        new CreateEmailIdentityCommand({
          EmailIdentity: domain,
          DkimSigningAttributes: {
            NextSigningKeyLength: 'RSA_2048_BIT',
          },
        }),
      );

      const identity = await this.sesClient.send(
        new GetEmailIdentityCommand({
          EmailIdentity: domain,
        }),
      );

      const dkimTokens = identity.DkimAttributes?.Tokens || [];
      const dnsRecords = dkimTokens.map((token) => ({
        type: 'CNAME',
        name: `${token}._domainkey.${domain}`,
        value: `${token}.dkim.amazonses.com`,
        status: identity.DkimAttributes?.Status || 'PENDING',
      }));

      const status =
        identity.DkimAttributes?.Status === 'SUCCESS' ? 'SUCCESS' : 'PENDING';

      await this.prisma.tenantEmailSettings.update({
        where: { tenantId },
        data: {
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
          if (tenantIdTag) {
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
        if (tenantIdTag) {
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
