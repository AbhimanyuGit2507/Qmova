import { Injectable, Logger } from '@nestjs/common';
import {
  CreateConfigurationSetCommand,
  CreateConfigurationSetEventDestinationCommand,
  type EventType,
  GetAccountCommand,
  GetConfigurationSetEventDestinationsCommand,
  GetEmailIdentityCommand,
  SendEmailCommand,
  SESv2Client,
  UpdateConfigurationSetEventDestinationCommand,
} from '@aws-sdk/client-sesv2';
import { mailHeaders } from '../email/email.service';
import { hasSes, sesRegion } from '../email/sending-domain';
import { PrismaService } from '../prisma/prisma.service';

export const PLATFORM = { id: 'platform' } as const;
const EVENTS: EventType[] = [
  'DELIVERY',
  'BOUNCE',
  'COMPLAINT',
  'REJECT',
  'OPEN',
  'CLICK',
];
const DESTINATION = 'qmova-app';

export interface MailAccount {
  /** No Amazon keys on this server: nothing really goes out. */
  pretend: boolean;
  /** False: Amazon only lets us write to addresses we confirmed ourselves. */
  production: boolean;
  enabled: boolean;
  /** HEALTHY, PROBATION or SHUTDOWN. */
  standing: string;
  perDay: number;
  usedToday: number;
  perSecond: number;
}

export type SendResult =
  | { ok: true; messageId: string }
  | {
      ok: false;
      /** later: nothing was sent, try again. never: this one will not go. */
      retry: 'later' | 'never';
      /** The whole account cannot send. */
      stop?: boolean;
      error: string;
    };

export interface OutgoingNews {
  deliveryId: string;
  tenantId: string | null;
  to: string;
  fromName: string;
  /** The business's own confirmed address, if it has one. */
  fromEmail?: string | null;
  replyTo?: string | null;
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
}

const nameOfError = (e: unknown) => (e as { name?: string })?.name ?? '';
const exists = (e: unknown) => nameOfError(e) === 'AlreadyExistsException';
const topic = () =>
  (process.env.SES_SNS_TOPIC_ARNS || '').split(',')[0]?.trim() || null;

/**
 * Email with news goes through Amazon only, in a "configuration set" of its
 * own, so its bounces and complaints are counted apart from tickets and codes.
 */
@Injectable()
export class NewsMailer {
  private readonly logger = new Logger(NewsMailer.name);
  private client?: SESv2Client;
  private account?: { at: number; value: MailAccount };

  readonly configSet =
    process.env.SES_MARKETING_CONFIG_SET || 'qmova-marketing';
  readonly from =
    process.env.SES_MARKETING_FROM_EMAIL ||
    `news@${process.env.SES_DEFAULT_DOMAIN || 'mail.qmova.yqbuddy.com'}`;

  constructor(private readonly prisma: PrismaService) {}

  private get ses(): SESv2Client {
    return (this.client ??= new SESv2Client({
      region: sesRegion(),
      // A send that may have worked is never repeated by the library.
      maxAttempts: 1,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
      },
    }));
  }

  /** On a developer's machine without keys, sending is acted out. */
  get pretend() {
    return !hasSes() && process.env.NODE_ENV !== 'production';
  }

  /** Made on first use; two requests at once both get the same one. */
  async platform() {
    const db = this.prisma.marketingPlatform;
    const made = await db.findUnique({ where: PLATFORM });
    if (made) return made;
    await db.createMany({ data: [PLATFORM], skipDuplicates: true });
    return db.findUniqueOrThrow({ where: PLATFORM });
  }

  async mailAccount(fresh = false): Promise<MailAccount | null> {
    if (this.pretend)
      return {
        pretend: true,
        production: true,
        enabled: true,
        standing: 'HEALTHY',
        perDay: 50_000,
        usedToday: 0,
        perSecond: 14,
      };
    if (!hasSes()) return null;
    if (!fresh && this.account && Date.now() - this.account.at < 60_000)
      return this.account.value;
    try {
      const a = await this.ses.send(new GetAccountCommand({}));
      const value: MailAccount = {
        pretend: false,
        production: a.ProductionAccessEnabled === true,
        enabled: a.SendingEnabled !== false,
        standing: a.EnforcementStatus ?? 'HEALTHY',
        perDay: a.SendQuota?.Max24HourSend ?? 0,
        usedToday: a.SendQuota?.SentLast24Hours ?? 0,
        perSecond: a.SendQuota?.MaxSendRate ?? 1,
      };
      this.account = { at: Date.now(), value };
      return value;
    } catch (e) {
      this.logger.warn(`Amazon SES did not answer: ${(e as Error).message}`);
      return null;
    }
  }

  /** Why nobody can send news now, for the platform team; null: they can. */
  async notReady(): Promise<string | null> {
    const [platform, account] = await Promise.all([
      this.platform(),
      this.mailAccount(),
    ]);
    if (platform.paused)
      return platform.pausedReason || 'All email news is paused.';
    if (!account)
      return hasSes()
        ? 'Amazon SES does not answer.'
        : 'Amazon SES is not connected on this server.';
    if (account.pretend) return null;
    if (!account.production)
      return 'Amazon still has our account in its test mode.';
    if (!account.enabled || account.standing === 'SHUTDOWN')
      return 'Amazon has stopped our account.';
    if (!platform.configSetReady) return 'The set-up for news is not finished.';
    return null;
  }

  /** Makes the configuration set and sends its events to our webhook. */
  async setUp(): Promise<void> {
    const TopicArn = topic();
    if (!TopicArn) throw new Error('SES_SNS_TOPIC_ARNS is not set');
    const set = { ConfigurationSetName: this.configSet };
    await this.ses
      .send(
        new CreateConfigurationSetCommand({
          ...set,
          ReputationOptions: { ReputationMetricsEnabled: true },
          SendingOptions: { SendingEnabled: true },
          SuppressionOptions: { SuppressedReasons: ['BOUNCE', 'COMPLAINT'] },
        }),
      )
      .catch((e: unknown) => {
        if (!exists(e)) throw e;
      });
    const destination = {
      ...set,
      EventDestinationName: DESTINATION,
      EventDestination: {
        Enabled: true,
        MatchingEventTypes: EVENTS,
        SnsDestination: { TopicArn },
      },
    };
    await this.ses
      .send(new CreateConfigurationSetEventDestinationCommand(destination))
      .catch((e: unknown) => {
        if (!exists(e)) throw e;
        return this.ses.send(
          new UpdateConfigurationSetEventDestinationCommand(destination),
        );
      });
    await this.prisma.marketingPlatform.upsert({
      where: PLATFORM,
      update: { configSetReady: true },
      create: { ...PLATFORM, configSetReady: true },
    });
  }

  /** What is set up at Amazon, for the check list in the admin panel. */
  async checks() {
    const domain = this.from.split('@')[1];
    if (!hasSes())
      return {
        keys: false,
        topic: Boolean(topic()),
        events: false,
        domain: false,
      };
    const [events, identity] = await Promise.all([
      this.ses
        .send(
          new GetConfigurationSetEventDestinationsCommand({
            ConfigurationSetName: this.configSet,
          }),
        )
        .then((r) =>
          (r.EventDestinations ?? []).some(
            (d) => d.Enabled && d.SnsDestination?.TopicArn === topic(),
          ),
        )
        .catch(() => false),
      this.ses
        .send(new GetEmailIdentityCommand({ EmailIdentity: domain }))
        .then((r) => r.VerifiedForSendingStatus === true)
        .catch(() => false),
    ]);
    return { keys: true, topic: Boolean(topic()), events, domain: identity };
  }

  async send(mail: OutgoingNews): Promise<SendResult> {
    if (this.pretend) {
      this.logger.log(`[pretend] news to ${mail.to}: ${mail.subject}`);
      return { ok: true, messageId: `pretend-${mail.deliveryId}` };
    }
    const first = await this.trySend(mail, mail.fromEmail || this.from);
    // Their domain was confirmed once but Amazon does not accept it any more.
    if (!first.ok && mail.fromEmail && /not verified/i.test(first.error))
      return this.trySend(mail, this.from);
    return first;
  }

  private async trySend(mail: OutgoingNews, from: string): Promise<SendResult> {
    const name = mail.fromName.replace(/[\r\n"<>]/g, '').trim();
    try {
      const res = await this.ses.send(
        new SendEmailCommand({
          FromEmailAddress: `"${name}" <${from}>`,
          Destination: { ToAddresses: [mail.to] },
          ReplyToAddresses: mail.replyTo ? [mail.replyTo] : undefined,
          ConfigurationSetName: this.configSet,
          EmailTags: [
            { Name: 'newsDelivery', Value: mail.deliveryId },
            { Name: 'tenantId', Value: mail.tenantId ?? 'platform' },
          ],
          Content: {
            Simple: {
              Subject: { Data: mail.subject, Charset: 'UTF-8' },
              Body: {
                Html: { Data: mail.html, Charset: 'UTF-8' },
                Text: { Data: mail.text, Charset: 'UTF-8' },
              },
              Headers: mailHeaders(mail.headers),
            },
          },
        }),
      );
      return { ok: true, messageId: res.MessageId ?? '' };
    } catch (e) {
      return sendProblem(e);
    }
  }
}

/** What went wrong, and whether trying again could send the email twice. */
export function sendProblem(e: unknown): Extract<SendResult, { ok: false }> {
  const name = nameOfError(e);
  const error = (e as Error)?.message || name || 'Not sent';
  if (
    ['TooManyRequestsException', 'LimitExceededException'].includes(name) ||
    /throttl|rate exceeded|quota exceeded/i.test(`${name} ${error}`)
  )
    return { ok: false, retry: 'later', error };
  if (
    ['AccountSuspendedException', 'SendingPausedException'].includes(name) ||
    ['AccessDeniedException', 'UnrecognizedClientException'].includes(name)
  )
    return { ok: false, retry: 'later', stop: true, error };
  // No answer: it may have gone out. Nobody gets the same news twice.
  if (
    !(e as { $metadata?: { httpStatusCode?: number } })?.$metadata
      ?.httpStatusCode
  )
    return { ok: false, retry: 'never', error: `No answer: ${error}` };
  return { ok: false, retry: 'never', error };
}
