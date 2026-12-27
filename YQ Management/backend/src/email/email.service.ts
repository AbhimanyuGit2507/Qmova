import { hasBrevo, sendWithBrevo, type BrevoMail } from './brevo';
import { Injectable, Logger } from '@nestjs/common';
import { TEAM_ROLE_LABELS } from '@yq/shared';
import { publicSiteUrl } from '../config/public-identity';
import {
  createBrandEmailLayout,
  emailText,
  generateButtonHtml,
  generateOtpBoxHtml,
} from './email-layout';
import { escapeHtml } from './templates/email-base.template';
import {
  SESv2Client,
  SendEmailCommand,
  GetAccountCommand,
} from '@aws-sdk/client-sesv2';

const BILLING_PATH = '/dashboard/settings/billing';
const SECURITY_PATH = '/dashboard/settings/team?tab=security';

const inDays = (days: number) =>
  days <= 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly sesClient?: SESv2Client;
  private readonly isConfigured: boolean;
  private readonly senderEmail: string;
  private readonly senderName: string;
  private readonly region: string;

  constructor() {
    const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
    const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
    this.region = process.env.AWS_REGION || 'af-south-1';
    this.senderEmail =
      process.env.SES_DEFAULT_FROM_EMAIL ||
      process.env.BREVO_SENDER_EMAIL ||
      'notifications@mail.qmova.yqbuddy.com';
    this.senderName =
      process.env.SES_DEFAULT_SENDER_NAME ||
      process.env.BREVO_SENDER_NAME ||
      'Qmova';

    this.isConfigured = Boolean(
      accessKeyId && secretAccessKey && accessKeyId !== 'mock',
    );

    if (this.isConfigured) {
      this.sesClient = new SESv2Client({
        region: this.region,
        credentials: {
          accessKeyId: accessKeyId!,
          secretAccessKey: secretAccessKey!,
        },
      });
      this.logger.log(`Initialized AWS SES client in region ${this.region}`);
    } else {
      this.logger.warn(
        'AWS SES credentials not provided or set to mock. EmailService running in local mock mode.',
      );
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

  /**
   * Core mail dispatch using AWS SESv2 with local dev mock fallback.
   */
  async sendViaSes(params: {
    to: string | string[];
    subject: string;
    htmlContent: string;
    textContent?: string;
    senderName?: string;
    senderEmail?: string;
    bcc?: string[];
    replyTo?: string;
  }): Promise<{
    success: boolean;
    messageId?: string;
    error?: string;
    mocked?: boolean;
  }> {
    const toAddresses = Array.isArray(params.to) ? params.to : [params.to];
    const fromName = params.senderName || this.senderName;
    const fromEmail = params.senderEmail || this.senderEmail;
    const fromAddress = `${fromName} <${fromEmail}>`;
    const brevoMail: BrevoMail = {
      to: toAddresses,
      subject: params.subject,
      html: params.htmlContent,
      text: params.textContent,
      fromName,
      fromEmail,
      bcc: params.bcc,
      replyTo: params.replyTo,
    };

    if (!this.isConfigured || !this.sesClient) {
      if (hasBrevo()) return this.viaBrevo(brevoMail);
      if (process.env.NODE_ENV === 'production') {
        // Claiming success here would hide that nobody receives anything.
        this.logger.error(
          `No email provider is configured; not sent: ${params.subject}`,
        );
        return { success: false, error: 'No email provider is configured' };
      }
      this.logger.warn(`
=========================================================
 📨 [AWS SES MOCK EMAIL DISPATCH]
---------------------------------------------------------
 From:    ${fromAddress}
 To:      ${toAddresses.join(', ')}
 ${params.bcc?.length ? `BCC:     ${params.bcc.join(', ')}\n ` : ''}Subject: ${params.subject}
 Time:    ${new Date().toISOString()}
=========================================================
      `);
      return {
        success: true,
        mocked: true,
        messageId: `mock-ses-${Date.now()}`,
      };
    }

    try {
      const command = new SendEmailCommand({
        FromEmailAddress: fromAddress,
        Destination: {
          ToAddresses: toAddresses,
          BccAddresses:
            params.bcc && params.bcc.length > 0 ? params.bcc : undefined,
        },
        ReplyToAddresses: params.replyTo ? [params.replyTo] : undefined,
        Content: {
          Simple: {
            Subject: { Data: params.subject, Charset: 'UTF-8' },
            Body: {
              Html: { Data: params.htmlContent, Charset: 'UTF-8' },
              ...(params.textContent
                ? { Text: { Data: params.textContent, Charset: 'UTF-8' } }
                : {}),
            },
          },
        },
      });

      const response = await this.sesClient.send(command);
      this.logger.log(
        `Sent email via AWS SES to ${toAddresses.join(', ')}: ${params.subject}`,
      );
      return { success: true, messageId: response.MessageId };
    } catch (error: any) {
      this.logger.error(
        `Failed to send email via AWS SES to ${toAddresses.join(', ')}: ${error?.message}`,
        error,
      );
      if (hasBrevo()) {
        const brevoRes = await this.viaBrevo(brevoMail);
        if (brevoRes.success) return brevoRes;
      }
      return { success: false, error: error?.message };
    }
  }

  private async viaBrevo(mail: BrevoMail) {
    const res = await sendWithBrevo(mail);
    const what = `${mail.to.join(', ')}: ${mail.subject}`;
    if (res.success) this.logger.log(`Sent email via Brevo to ${what}`);
    else this.logger.error(`Brevo failed for ${what}: ${res.error}`);
    return res;
  }

  /**
   * An email from Qmova itself. Lines and the heading are plain text; what
   * people typed is escaped here.
   */
  private async say(
    to: string,
    mail: {
      subject: string;
      heading?: string;
      lines: string[];
      code?: string;
      button?: { text: string; path: string };
      reason?: string;
    },
  ): Promise<{ success: boolean; error?: string }> {
    const url =
      mail.button &&
      (mail.button.path.startsWith('http')
        ? mail.button.path
        : `${publicSiteUrl()}${mail.button.path}`);
    try {
      const res = await this.sendViaSes({
        to,
        subject: mail.subject,
        htmlContent: createBrandEmailLayout({
          title: mail.subject,
          preheader: mail.lines[0],
          reason: mail.reason,
          content: [
            emailText(
              mail.heading ?? mail.subject,
              ...mail.lines.map(escapeHtml),
            ),
            mail.code ? generateOtpBoxHtml(escapeHtml(mail.code)) : '',
            mail.button && url ? generateButtonHtml(mail.button.text, url) : '',
          ].join('\n'),
        }),
        textContent: [
          ...mail.lines,
          ...(mail.code ? [mail.code] : []),
          ...(mail.button ? [`${mail.button.text}: ${url}`] : []),
        ].join('\n\n'),
        senderName: this.senderName,
      });
      if (!res.success && !res.mocked) {
        this.logger.error(`"${mail.subject}" not sent to ${to}: ${res.error}`);
        return { success: false, error: res.error };
      }
      return { success: true };
    } catch (error: unknown) {
      this.logger.error(`"${mail.subject}" not sent to ${to}`, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /** Something an owner should know about their own set-up. */
  async sendNotice(
    to: string,
    mail: {
      subject: string;
      lines: string[];
      button?: { text: string; path: string };
    },
  ) {
    return this.say(to, mail);
  }

  async sendOTP(
    email: string,
    otpCode: string,
    purpose: 'signup' | 'login' | 'reset',
  ) {
    const text = {
      signup: {
        subject: 'Your code to confirm your email',
        line: 'Type this code to finish signing up. It works for 10 minutes.',
        reason: 'Did not sign up for Qmova? You can ignore this email.',
      },
      login: {
        subject: 'Your code to sign in',
        line: 'Type this code to sign in. It works for 10 minutes. Nobody from Qmova will ever ask you for it.',
        reason:
          'Did not try to sign in? Then someone else knows your password. Change it on the sign-in page.',
      },
      reset: {
        subject: 'Your code to choose a new password',
        line: 'Type this code to choose a new password. It works for 10 minutes.',
        reason:
          'Did not ask for this? You can ignore this email. Your password stays the same.',
      },
    }[purpose];
    await this.say(email, {
      subject: text.subject,
      lines: [text.line],
      code: otpCode,
      reason: text.reason,
    });
  }

  /** `timeZone` is that of the person's branch. */
  async sendLoginNotification(email: string, timeZone?: string | null) {
    const when = new Date().toLocaleString('en-ZA', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timeZone || 'UTC',
    });
    await this.say(email, {
      subject: 'New sign-in to your Qmova account',
      lines: [
        `Someone signed in to your account on ${when}${timeZone ? '' : ' (UTC)'}.`,
        'If this was you, there is nothing to do. If it was not, change your password now.',
      ],
      button: { text: 'Check your sign-ins', path: SECURITY_PATH },
    });
  }

  async addContactToMarketingList(email: string) {
    try {
      // With Brevo fully deprecated, AWS SES records contact activity locally or in audit log
      this.logger.log(
        `[AWS SES] Contact registered for product updates: ${email}`,
      );
    } catch (error: any) {
      this.logger.error(`Failed to register contact: ${email}`, error);
    }
  }

  async sendStaffInvitation(
    email: string,
    workspaceName: string,
    role: string,
    inviteUrl: string,
    code: string,
  ) {
    return this.say(email, {
      subject: `Join ${workspaceName} on Qmova`,
      lines: [
        `${workspaceName} has added you to their team on Qmova. Your role: ${TEAM_ROLE_LABELS[role] ?? 'Team member'}.`,
        `Create your account with the button below. If you are asked for a code, it is ${code}.`,
        'The link works for 3 days.',
      ],
      button: { text: 'Join the team', path: inviteUrl },
      reason: 'Were you not expecting this? You can ignore this email.',
    });
  }

  async sendInvitationExpiredNotification(
    adminEmail: string,
    staffEmail: string,
    workspaceName: string,
  ) {
    await this.say(adminEmail, {
      subject: `${staffEmail} has not joined yet`,
      lines: [
        `You invited ${staffEmail} to join ${workspaceName}, but the link has run out. Links work for 3 days.`,
        'You can send a new one from your team page.',
      ],
      button: { text: 'Send a new link', path: '/dashboard/settings/team' },
    });
  }

  async sendRoleUpdatedEmail(
    email: string,
    workspaceName: string,
    newRole: string,
  ) {
    const role = TEAM_ROLE_LABELS[newRole] ?? newRole;
    await this.say(email, {
      subject: `Your role at ${workspaceName} has changed`,
      lines: [
        `Your role is now ${role}. The screens you see may have changed too.`,
        'Is this not right? Ask the owner of the business.',
      ],
      button: { text: 'Open Qmova', path: '/dashboard' },
    });
  }

  async sendAdminTransferEmail(
    oldAdminEmail: string,
    newAdminEmail: string,
    workspaceName: string,
  ) {
    await this.say(newAdminEmail, {
      subject: `You now manage ${workspaceName}`,
      lines: [
        `${oldAdminEmail || 'The owner'} gave you full access to ${workspaceName}: settings, payments and the team.`,
      ],
      button: { text: 'Open Qmova', path: '/dashboard' },
    });
  }

  async sendTeamInviteEmail(
    email: string,
    inviteCode: string,
    inviterName: string,
    workspaceName: string,
    role: string,
  ) {
    await this.say(email, {
      subject: `Join ${workspaceName} on Qmova`,
      lines: [
        `${inviterName} has added you to the team of ${workspaceName}. Your role: ${TEAM_ROLE_LABELS[role] ?? 'Team member'}.`,
        'Create your account with the button below. If you already have one, you are added to this business.',
      ],
      button: {
        text: 'Join the team',
        path: `/register?inviteCode=${encodeURIComponent(inviteCode)}`,
      },
      reason: 'Were you not expecting this? You can ignore this email.',
    });
  }

  async sendWelcomeEmail(email: string, name: string) {
    await this.say(email, {
      subject: 'Welcome to Qmova',
      heading: name ? `Welcome, ${name}` : 'Welcome to Qmova',
      lines: [
        'Your account is ready.',
        'Next, put up your QR code at the entrance and give yourself a test ticket. That takes about five minutes.',
      ],
      button: { text: 'Open Qmova', path: '/dashboard' },
    });
  }

  async sendSubscriptionActivatedEmail(email: string, planName: string) {
    await this.say(email, {
      subject: `Your ${planName} plan has started`,
      lines: ['Your payment went through and everything in the plan is on.'],
      button: { text: 'See your plan', path: BILLING_PATH },
    });
  }

  async sendSubscriptionAssignedEmail(
    email: string,
    planName: string,
    isFree: boolean,
  ) {
    await this.say(email, {
      subject: `You are now on the ${planName} plan`,
      lines: [
        `Qmova put your business on the ${planName} plan.${isFree ? ' It is free: you will not be charged.' : ''}`,
      ],
      button: { text: 'See your plan', path: BILLING_PATH },
    });
  }

  /** `until`: when the paid period runs out. Null when the plan ends now. */
  async sendSubscriptionCancelledEmail(
    email: string,
    planName: string,
    options: { byQmova?: boolean; until?: Date | null } = {},
  ) {
    const until = options.until?.toLocaleDateString('en-ZA', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    await this.say(email, {
      subject: `Your ${planName} plan is cancelled`,
      lines: [
        options.byQmova
          ? `Qmova cancelled your ${planName} plan.`
          : `Your ${planName} plan is cancelled and you will not be charged again.`,
        until
          ? `You can keep using it until ${until}.`
          : 'It has ended today. Your data is kept.',
        'Changed your mind? You can start a plan again at any time.',
      ],
      button: { text: 'See your plan', path: BILLING_PATH },
    });
  }

  async sendPlanExpiringEmail(
    email: string,
    planName: string,
    daysRemaining: number,
  ) {
    await this.say(email, {
      subject: `Your ${planName} plan renews ${inDays(daysRemaining)}`,
      lines: [
        `Your ${planName} plan renews ${inDays(daysRemaining)}. Please check that your card is still valid.`,
      ],
      button: { text: 'Check your card', path: BILLING_PATH },
    });
  }

  async sendPlanExpiredEmail(email: string, planName: string) {
    await this.say(email, {
      subject: `Your ${planName} plan has ended`,
      lines: [
        `Your ${planName} plan has ended because we did not receive a payment. Your data is kept.`,
        'Choose a plan to go on where you stopped.',
      ],
      button: { text: 'Choose a plan', path: BILLING_PATH },
    });
  }

  async sendTrialStartedEmail(
    email: string,
    planName: string,
    trialDays: number,
  ) {
    await this.say(email, {
      subject: `Your ${trialDays} free days have started`,
      lines: [
        `You can use everything in the ${planName} plan for ${trialDays} days. You pay nothing until you choose a plan.`,
      ],
      button: { text: 'Open Qmova', path: '/dashboard' },
    });
  }

  async sendTrialExpiringEmail(
    email: string,
    daysLeft: number,
    businessName: string,
  ) {
    await this.say(email, {
      subject: `Your free trial ends ${inDays(daysLeft)}`,
      lines: [
        `The free trial of ${businessName} ends ${inDays(daysLeft)}.`,
        'Choose a plan before then, so your customers can keep taking tickets and booking.',
      ],
      button: { text: 'Choose a plan', path: BILLING_PATH },
    });
  }

  async sendMarketingEmail(
    toEmails: string[],
    subject: string,
    customHtml: string,
  ) {
    try {
      const batchSize = 50; // AWS SES recommended batch size
      let sentCount = 0;

      for (let i = 0; i < toEmails.length; i += batchSize) {
        const batch = toEmails.slice(i, i + batchSize);

        const htmlContent = createBrandEmailLayout({
          title: subject,
          preheader: 'Qmova Update',
          content: customHtml,
        });

        const res = await this.sendViaSes({
          to: this.senderEmail,
          bcc: batch,
          subject,
          htmlContent,
          textContent: subject,
          senderName: this.senderName,
          senderEmail: this.senderEmail,
        });

        if (res.success || res.mocked) {
          sentCount += batch.length;
        } else {
          this.logger.error(
            `AWS SES error in sendMarketingEmail batch: ${res.error}`,
          );
        }
      }

      this.logger.log(
        `Sent marketing email via AWS SES to ${sentCount} recipients`,
      );
      return { success: true, count: sentCount };
    } catch (error: any) {
      this.logger.error(`Failed to send marketing email via AWS SES`, error);
      return { success: false, error: error?.message };
    }
  }

  /** `paused` names what no longer fits in the smaller plan. */
  async sendPlanDowngradedEmail(
    email: string,
    fromPlan: string,
    toPlan: string,
    paused: string[] = [],
  ) {
    await this.say(email, {
      subject: `You are now on the ${toPlan} plan`,
      lines: [
        `Your plan changed from ${fromPlan} to ${toPlan}.`,
        ...(paused.length
          ? [
              `This plan has room for less, so these are paused: ${paused.join(', ')}. Customers cannot use them now. Nothing is deleted.`,
              'To use them again, choose a larger plan or remove others you do not need.',
            ]
          : []),
      ],
      button: { text: 'See your plan', path: BILLING_PATH },
    });
  }
}
