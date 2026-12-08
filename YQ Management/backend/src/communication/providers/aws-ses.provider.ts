import { Injectable, Logger } from '@nestjs/common';
import {
  EmailProvider,
  EmailMessage,
  EmailResult,
} from '../interfaces/email.provider';
import {
  SESv2Client,
  SendEmailCommand,
  GetAccountCommand,
} from '@aws-sdk/client-sesv2';

@Injectable()
export class AwsSesEmailProvider implements EmailProvider {
  private readonly logger = new Logger(AwsSesEmailProvider.name);
  private readonly sesClient?: SESv2Client;
  private readonly isConfigured: boolean;
  private readonly defaultSenderEmail: string;
  private readonly defaultSenderName: string;

  constructor() {
    const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
    const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
    const region = process.env.AWS_REGION || 'us-east-1';
    this.isConfigured = Boolean(
      accessKeyId && secretAccessKey && accessKeyId !== 'mock',
    );

    if (this.isConfigured) {
      this.sesClient = new SESv2Client({
        region,
        credentials: {
          accessKeyId: accessKeyId!,
          secretAccessKey: secretAccessKey!,
        },
      });
    }

    this.defaultSenderEmail =
      process.env.SES_DEFAULT_FROM_EMAIL ||
      process.env.BREVO_SENDER_EMAIL ||
      'notifications@mail.qmova.yqbuddy.com';
    this.defaultSenderName = process.env.SES_DEFAULT_SENDER_NAME || 'Qmova';
  }

  async send(message: EmailMessage): Promise<EmailResult> {
    const senderName = message.from?.name || this.defaultSenderName;
    const senderEmail = message.from?.email || this.defaultSenderEmail;
    const fromAddress = `${senderName} <${senderEmail}>`;

    if (!this.isConfigured || !this.sesClient) {
      // Never report a mock send as delivered in production: it hides a
      // misconfiguration and records messages that were never sent.
      if (process.env.NODE_ENV === 'production') {
        this.logger.error(
          `AWS SES is not configured; email to ${message.to} was NOT sent.`,
        );
        return { success: false, error: 'SES_NOT_CONFIGURED' };
      }
      this.logger.warn(
        `[AWS SES MOCK SEND] To: ${message.to} | Subject: ${message.subject} | From: ${fromAddress}`,
      );
      return { success: true, providerId: `mock-ses-${Date.now()}` };
    }

    try {
      const command = new SendEmailCommand({
        FromEmailAddress: fromAddress,
        Destination: {
          ToAddresses: [message.to],
        },
        ReplyToAddresses: message.replyTo ? [message.replyTo] : undefined,
        Content: {
          Simple: {
            Subject: { Data: message.subject, Charset: 'UTF-8' },
            Body: {
              Html: { Data: message.htmlContent, Charset: 'UTF-8' },
              ...(message.textContent
                ? { Text: { Data: message.textContent, Charset: 'UTF-8' } }
                : {}),
            },
          },
        },
      });

      const response = await this.sesClient.send(command);
      this.logger.log(
        `Sent email via AWS SES to ${message.to}: ${message.subject}`,
      );
      return { success: true, providerId: response.MessageId };
    } catch (error: any) {
      this.logger.error(
        `AWS SES delivery error to ${message.to}: ${error.message}`,
        error,
      );
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  async testConnection(): Promise<boolean> {
    if (!this.isConfigured || !this.sesClient) return false;
    try {
      const command = new GetAccountCommand({});
      const res = await this.sesClient.send(command);
      return res.SendingEnabled !== false;
    } catch {
      return false;
    }
  }
}
