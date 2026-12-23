import { Injectable, Logger } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'crypto';
import type {
  SmsProvider,
  SmsSendResult,
  SmsStatusUpdate,
} from './sms-provider';

const REASONS: Record<string, string> = {
  '21211': 'This phone number is not valid.',
  '21408': 'SMS to this country is not switched on.',
  '21610': 'This customer opted out of SMS.',
  '21614': 'This number cannot receive SMS.',
  '30003': 'The phone was switched off or out of reach.',
  '30004': 'The customer or their network blocked the SMS.',
  '30005': 'This number does not exist or is no longer in use.',
  '30006': 'This number cannot receive SMS.',
  '30007': 'The mobile network filtered the SMS as unwanted.',
};

const explain = (code?: string) =>
  (code && REASONS[code]) || 'The SMS could not be delivered.';

/** Twilio over plain HTTP (no SDK). */
@Injectable()
export class TwilioSmsProvider implements SmsProvider {
  readonly name = 'TWILIO';
  private readonly logger = new Logger(TwilioSmsProvider.name);

  private get sid() {
    return process.env.TWILIO_ACCOUNT_SID || '';
  }
  private get token() {
    return process.env.TWILIO_AUTH_TOKEN || '';
  }
  private get sender(): Record<string, string> | null {
    if (process.env.TWILIO_MESSAGING_SERVICE_SID)
      return { MessagingServiceSid: process.env.TWILIO_MESSAGING_SERVICE_SID };
    if (process.env.TWILIO_FROM) return { From: process.env.TWILIO_FROM };
    return null;
  }

  isConfigured(): boolean {
    return Boolean(this.sid && this.token && this.sender);
  }

  async send(message: { to: string; body: string }): Promise<SmsSendResult> {
    const sender = this.sender;
    if (!this.isConfigured() || !sender)
      return { success: false, error: 'SMS is not set up.' };
    const form = new URLSearchParams({
      To: `+${message.to}`,
      Body: message.body.slice(0, 1600),
      ...sender,
    });
    if (process.env.SMS_STATUS_CALLBACK_URL)
      form.set('StatusCallback', process.env.SMS_STATUS_CALLBACK_URL);
    try {
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(this.sid)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${Buffer.from(`${this.sid}:${this.token}`).toString('base64')}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: form.toString(),
          signal: AbortSignal.timeout(15000),
        },
      );
      const data = (await res.json().catch(() => ({}))) as {
        sid?: string;
        code?: number;
      };
      if (!res.ok || !data.sid) {
        const errorCode = data.code ? String(data.code) : `HTTP_${res.status}`;
        this.logger.warn(`Twilio refused an SMS (${errorCode})`);
        return { success: false, errorCode, error: explain(errorCode) };
      }
      return { success: true, providerMessageId: data.sid };
    } catch (err) {
      this.logger.warn(
        `Twilio could not be reached: ${err instanceof Error ? err.message : err}`,
      );
      return {
        success: false,
        errorCode: 'UNREACHABLE',
        error: 'The SMS service could not be reached.',
      };
    }
  }

  /** https://www.twilio.com/docs/usage/security#validating-requests */
  verifyCallback(
    url: string,
    params: Record<string, string>,
    signature?: string,
  ): boolean {
    if (!this.token || !signature) return false;
    const payload = Object.keys(params)
      .sort()
      .reduce((acc, key) => acc + key + params[key], url);
    const expected = Buffer.from(
      createHmac('sha1', this.token).update(payload, 'utf8').digest('base64'),
    );
    const given = Buffer.from(signature);
    return expected.length === given.length && timingSafeEqual(expected, given);
  }

  parseCallback(params: Record<string, string>): SmsStatusUpdate | null {
    const providerMessageId = params.MessageSid || params.SmsSid;
    if (!providerMessageId) return null;
    switch (params.MessageStatus || params.SmsStatus) {
      case 'sent':
        return { providerMessageId, status: 'SENT' };
      case 'delivered':
        return { providerMessageId, status: 'DELIVERED' };
      case 'failed':
      case 'undelivered':
        return {
          providerMessageId,
          status: 'FAILED',
          errorCode: params.ErrorCode,
          error: explain(params.ErrorCode),
        };
      default:
        return null;
    }
  }
}
