import {
  Injectable,
  Logger,
  InternalServerErrorException,
} from '@nestjs/common';
import { TEAM_ROLE_LABELS } from '@yq/shared';
import {
  createBrandEmailLayout,
  generateOtpBoxHtml,
  generateButtonHtml,
} from './email-layout';
import { escapeHtml } from './templates/email-base.template';
import {
  SESv2Client,
  SendEmailCommand,
  GetAccountCommand,
} from '@aws-sdk/client-sesv2';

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

    if (!this.isConfigured || !this.sesClient) {
      if (process.env.BREVO_API_KEY) {
        return this.sendViaBrevo({
          to: toAddresses,
          subject: params.subject,
          htmlContent: params.htmlContent,
          textContent: params.textContent,
          senderName: fromName,
          senderEmail: process.env.BREVO_SENDER_EMAIL || fromEmail,
          bcc: params.bcc,
          replyTo: params.replyTo,
        });
      }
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
      if (process.env.BREVO_API_KEY) {
        const brevoRes = await this.sendViaBrevo({
          to: toAddresses,
          subject: params.subject,
          htmlContent: params.htmlContent,
          textContent: params.textContent,
          senderName: fromName,
          senderEmail: process.env.BREVO_SENDER_EMAIL || fromEmail,
          bcc: params.bcc,
          replyTo: params.replyTo,
        });
        if (brevoRes.success) return brevoRes;
      }
      return { success: false, error: error?.message };
    }
  }

  private async sendViaBrevo(params: {
    to: string[];
    subject: string;
    htmlContent: string;
    textContent?: string;
    senderName: string;
    senderEmail: string;
    bcc?: string[];
    replyTo?: string;
  }): Promise<{ success: boolean; messageId?: string; error?: string }> {
    const apiKey = process.env.BREVO_API_KEY;
    if (!apiKey) return { success: false, error: 'BREVO_API_KEY not set' };
    try {
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: { name: params.senderName, email: params.senderEmail },
          to: params.to.map((email) => ({ email })),
          ...(params.bcc?.length
            ? { bcc: params.bcc.map((email) => ({ email })) }
            : {}),
          ...(params.replyTo ? { replyTo: { email: params.replyTo } } : {}),
          subject: params.subject,
          htmlContent: params.htmlContent,
          ...(params.textContent ? { textContent: params.textContent } : {}),
        }),
      });
      if (!res.ok) {
        const errBody = await res.text();
        this.logger.error(
          `Brevo fallback failed (${res.status}) for ${params.to.join(', ')}: ${errBody.slice(0, 300)}`,
        );
        return { success: false, error: `Brevo ${res.status}` };
      }
      const data = (await res.json()) as { messageId?: string };
      this.logger.log(
        `Sent email via Brevo fallback to ${params.to.join(', ')}: ${params.subject}`,
      );
      return { success: true, messageId: data.messageId };
    } catch (err: any) {
      this.logger.error(
        `Brevo fallback error for ${params.to.join(', ')}: ${err?.message}`,
      );
      return { success: false, error: err?.message };
    }
  }

  async sendOTP(
    email: string,
    otpCode: string,
    purpose: 'signup' | 'login' | 'reset',
  ) {
    try {
      let subject = '';
      let title = '';
      let bodyContent = '';

      if (purpose === 'signup') {
        subject = 'Verify your Qmova Account';
        title = 'Account Verification';
        bodyContent = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Verify Your Email Address</h2>
        <p style="color: #4b5563; line-height: 1.6;">Thank you for registering with Qmova. Please use the verification code below to complete your account authentication:</p>
        ${generateOtpBoxHtml(otpCode)}
        <p style="color: #4b5563; line-height: 1.6; font-size: 14px;">This verification code is valid for <strong>10 minutes</strong>. For security purposes, do not disclose this code to anyone. If you did not initiate this request, simply disregard this message.</p>`;
      } else if (purpose === 'login') {
        subject = 'Your Qmova Authentication Code';
        title = 'Login Verification';
        bodyContent = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Login Authentication Code</h2>
        <p style="color: #4b5563; line-height: 1.6;">A sign-in request was initiated for your Qmova account. Enter the verification code below to proceed securely:</p>
        ${generateOtpBoxHtml(otpCode)}
        <p style="color: #4b5563; line-height: 1.6; font-size: 14px;">This code expires in <strong>10 minutes</strong>. If you did not attempt to sign in, please review your account security immediately or contact support.</p>`;
      } else {
        subject = 'Reset your Qmova Password';
        title = 'Password Reset Code';
        bodyContent = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Password Reset Verification</h2>
        <p style="color: #4b5563; line-height: 1.6;">We received a request to reset the password associated with your Qmova account. Use the verification code below to authorize this change:</p>
        ${generateOtpBoxHtml(otpCode)}
        <p style="color: #4b5563; line-height: 1.6; font-size: 14px;">This verification code is valid for <strong>10 minutes</strong>. If you did not request a password reset, no action is required and your existing password remains safe.</p>`;
      }

      const htmlContent = createBrandEmailLayout({
        title,
        preheader: `Your verification code is ${otpCode}. Valid for 10 minutes.`,
        content: bodyContent,
      });

      const res = await this.sendViaSes({
        to: email,
        subject,
        htmlContent,
        textContent: `Your verification code is: ${otpCode}. Valid for 10 minutes.`,
        senderName: `${this.senderName} Authentication`,
      });

      if (!res.success && !res.mocked) {
        throw new InternalServerErrorException(`AWS SES error: ${res.error}`);
      }

      this.logger.log(`Sent ${purpose} OTP to ${email}`);
    } catch (error) {
      this.logger.error(`Failed to send OTP to ${email}`, error);
    }
  }

  async sendLoginNotification(email: string) {
    try {
      const htmlContent = createBrandEmailLayout({
        title: 'Security Notice: New Login Detected',
        preheader: 'A successful login occurred on your Qmova account.',
        content: `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Security Notification</h2>
        <p style="color: #4b5563; line-height: 1.6;">We observed a successful login to your Qmova account on <strong>${new Date().toLocaleString()}</strong>.</p>
        <p style="color: #4b5563; line-height: 1.6;">If this login activity was initiated by you, no further action is required. If you do not recognize this access, please change your password immediately to secure your account.</p>`,
      });

      await this.sendViaSes({
        to: email,
        subject: 'Security Alert: New login to your Qmova Account',
        htmlContent,
        textContent: `Security Notice: A successful login occurred on your Qmova account on ${new Date().toLocaleString()}.`,
        senderName: `${this.senderName} Security`,
      });
    } catch (error) {
      this.logger.error(`Failed to send login notification to ${email}`, error);
    }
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
    try {
      const roleName = TEAM_ROLE_LABELS[role] ?? 'Team member';
      const title = `Join ${workspaceName} on Qmova`;
      const content = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Join ${escapeHtml(workspaceName)}</h2>
      <p style="color: #4b5563; line-height: 1.6;"><strong>${escapeHtml(workspaceName)}</strong> has added you to their team on Qmova. Your role: <strong>${roleName}</strong>.</p>
      <p style="color: #4b5563; line-height: 1.6;">Use the button below to create your account and join the team:</p>
      ${generateButtonHtml('Join the team', inviteUrl)}
      <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 16px; margin-top: 24px;">
        <p style="margin: 0; font-size: 13px; color: #64748b;">Your invitation code, if you are asked for it: <strong style="color: #0f172a; font-family: monospace; font-size: 14px; letter-spacing: 1px;">${code}</strong></p>
      </div>
      <p style="color: #4b5563; line-height: 1.6; font-size: 14px; margin-top: 24px;">The link works for <strong>3 days</strong>. If you were not expecting this, you can ignore it.</p>`;

      const htmlContent = createBrandEmailLayout({
        title,
        preheader: `You've been invited to join ${workspaceName} as ${roleName}`,
        content,
      });

      const res = await this.sendViaSes({
        to: email,
        subject: `Invitation to join ${workspaceName} on Qmova`,
        htmlContent,
        textContent: `You have been invited to join ${workspaceName} as ${roleName}. Accept your invitation at: ${inviteUrl} (Code: ${code})`,
        senderName: `${this.senderName} Team`,
      });

      if (!res.success && !res.mocked) {
        return { success: false, error: res.error };
      }

      this.logger.log(`Sent staff invitation email via AWS SES to ${email}`);
      return { success: true };
    } catch (error: any) {
      this.logger.error(`Failed to send staff invitation to ${email}`, error);
      return { success: false, error: error?.message };
    }
  }

  async sendInvitationExpiredNotification(
    adminEmail: string,
    staffEmail: string,
    workspaceName: string,
  ) {
    try {
      const content = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Staff Invitation Expired</h2>
      <p style="color: #4b5563; line-height: 1.6;">The workspace invitation sent to <strong>${escapeHtml(staffEmail)}</strong> to join <strong>${escapeHtml(workspaceName)}</strong> has remained unaccepted for over 3 days and has expired.</p>
      <p style="color: #4b5563; line-height: 1.6;">For organizational security, the joining code has been automatically disabled. You can easily reissue a fresh 3-day invitation anytime directly from your Staff Directory settings in the dashboard.</p>
      ${generateButtonHtml('Manage Staff & Resend', `${process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com'}/dashboard/settings/staff`)}`;

      const htmlContent = createBrandEmailLayout({
        title: 'Staff Invitation Expired Notice',
        preheader: `Staff invite for ${staffEmail} expired without acceptance`,
        content,
      });

      await this.sendViaSes({
        to: adminEmail,
        subject: `Notice: Invitation for ${staffEmail} has expired`,
        htmlContent,
        textContent: `Notice: The workspace invitation sent to ${staffEmail} to join ${workspaceName} has expired.`,
        senderName: `${this.senderName} Notifications`,
      });

      this.logger.log(
        `Sent invitation expiration notification to admin ${adminEmail}`,
      );
    } catch (error) {
      this.logger.error(
        `Failed to send invitation expiration notification to ${adminEmail}`,
        error,
      );
    }
  }

  async sendRoleUpdatedEmail(
    email: string,
    workspaceName: string,
    newRole: string,
  ) {
    try {
      const content = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Role Updated</h2>
      <p style="color: #4b5563; line-height: 1.6;">Your role in the workspace <strong>${escapeHtml(workspaceName)}</strong> has been updated.</p>
      <p style="color: #4b5563; line-height: 1.6;">You are now assigned the role of <strong>${escapeHtml(newRole)}</strong>.</p>
      <p style="color: #4b5563; line-height: 1.6;">If you believe this was a mistake, please contact your workspace administrator.</p>
      ${generateButtonHtml('Go to Dashboard', `${process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com'}/dashboard`)}`;

      const htmlContent = createBrandEmailLayout({
        title: 'Your Qmova Role was Updated',
        preheader: `Your role in ${workspaceName} was changed to ${newRole}`,
        content,
      });

      await this.sendViaSes({
        to: email,
        subject: `Your Role was updated in ${workspaceName}`,
        htmlContent,
        textContent: `Your role in ${workspaceName} has been updated to ${newRole}.`,
        senderName: `${this.senderName} Notifications`,
      });

      this.logger.log(`Sent role update notification to ${email}`);
    } catch (error) {
      this.logger.error(`Failed to send role update email to ${email}`, error);
    }
  }

  async sendAdminTransferEmail(
    oldAdminEmail: string,
    newAdminEmail: string,
    workspaceName: string,
  ) {
    try {
      const content = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Admin Privileges Granted</h2>
      <p style="color: #4b5563; line-height: 1.6;">You have been granted full <strong>Admin</strong> privileges in the workspace <strong>${escapeHtml(workspaceName)}</strong> by ${escapeHtml(oldAdminEmail)}.</p>
      <p style="color: #4b5563; line-height: 1.6;">You now have full control over the workspace settings, billing, and staff management.</p>
      ${generateButtonHtml('Access Workspace', `${process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com'}/dashboard`)}`;

      const htmlContent = createBrandEmailLayout({
        title: 'You are now an Admin',
        preheader: `You have been granted Admin privileges in ${workspaceName}`,
        content,
      });

      await this.sendViaSes({
        to: newAdminEmail,
        subject: `You are now an Admin in ${workspaceName}`,
        htmlContent,
        textContent: `You have been granted full Admin privileges in ${workspaceName} by ${oldAdminEmail}.`,
        senderName: `${this.senderName} Notifications`,
      });

      this.logger.log(`Sent admin transfer notification to ${newAdminEmail}`);
    } catch (error) {
      this.logger.error(
        `Failed to send admin transfer email to ${newAdminEmail}`,
        error,
      );
    }
  }

  private async sendEmail(
    to: string,
    subject: string,
    title: string,
    preheader: string,
    content: string,
  ) {
    try {
      const htmlContent = createBrandEmailLayout({
        title,
        preheader,
        content,
        logoUrl: `${process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com'}/qmova-light-logo.png`,
      });

      await this.sendViaSes({
        to,
        subject,
        htmlContent,
        senderName: this.senderName,
        senderEmail: this.senderEmail,
      });
    } catch (e) {
      this.logger.error(`Failed to send email to ${to}`, e);
    }
  }

  async sendTeamInviteEmail(
    email: string,
    inviteCode: string,
    inviterName: string,
    workspaceName: string,
    role: string,
  ) {
    const subject = `You've been invited to join ${workspaceName} on Qmova`;
    const frontendUrl =
      process.env.FRONTEND_URL ||
      `${process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com'}`;
    const inviteLink = `${frontendUrl}/register?inviteCode=${inviteCode}`;
    const roleName = TEAM_ROLE_LABELS[role] ?? 'Team member';

    const content = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Join ${escapeHtml(workspaceName)}</h2>
    <p style="color: #4b5563; line-height: 1.6;">${escapeHtml(inviterName)} has invited you to join <strong>${escapeHtml(workspaceName)}</strong> as a <strong>${roleName}</strong>.</p>
    <p style="color: #4b5563; line-height: 1.6;">Click the button below to accept the invitation and set up your account. If you already have an account, this link will connect you to the new workspace.</p>
    ${generateButtonHtml('Accept Invitation', inviteLink)}`;

    await this.sendEmail(
      email,
      subject,
      'Team Invitation',
      `You've been invited to join ${workspaceName}`,
      content,
    );
  }

  async sendWelcomeEmail(email: string, name: string) {
    const subject = 'Welcome to Qmova!';
    const content = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Welcome aboard, ${escapeHtml(name || 'there')}!</h2>
    <p style="color: #4b5563; line-height: 1.6;">Your Qmova account has been successfully created. We're thrilled to have you join us.</p>
    <p style="color: #4b5563; line-height: 1.6;">You can now log in and start configuring your workspace to manage queues and services effortlessly.</p>
    ${generateButtonHtml('Go to Dashboard', `${process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com'}/dashboard`)}`;
    await this.sendEmail(
      email,
      subject,
      'Welcome to Qmova',
      'Your account is ready!',
      content,
    );
  }

  async sendPolicyUpdateEmail(
    email: string,
    policyName: string,
    version: string,
  ) {
    this.logger.log(`Placeholder: Sent Policy Update email to ${email}`);
  }

  async sendAccountDeletedEmail(email: string) {
    this.logger.log(`Placeholder: Sent Account Deleted email to ${email}`);
  }

  async sendSubscriptionActivatedEmail(email: string, planName: string) {
    const subject = 'Subscription Activated';
    const content = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Thank You for Your Purchase!</h2>
    <p style="color: #4b5563; line-height: 1.6;">Your payment was successful and your subscription to the <strong>${planName}</strong> plan is now active.</p>
    <p style="color: #4b5563; line-height: 1.6;">Enjoy the premium features of Qmova. You can review your billing details in the dashboard settings.</p>
    ${generateButtonHtml('View Billing', `${process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com'}/dashboard/settings/billing`)}`;
    await this.sendEmail(
      email,
      subject,
      'Subscription Activated',
      `Your ${planName} plan is now active`,
      content,
    );
  }

  async sendSubscriptionAssignedEmail(
    email: string,
    planName: string,
    isFree: boolean,
  ) {
    const subject = 'Your Qmova Plan Has Been Assigned';
    const content = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Plan Assigned Successfully</h2>
    <p style="color: #4b5563; line-height: 1.6;">An administrator has assigned the <strong>${planName}</strong> plan to your workspace.</p>
    ${isFree ? `<p style="color: #4b5563; line-height: 1.6;">This subscription has been granted to you for free, and you will not be billed.</p>` : ''}
    <p style="color: #4b5563; line-height: 1.6;">Enjoy the premium features of Qmova. You can review your billing details in the dashboard settings.</p>
    ${generateButtonHtml('View Billing', `${process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com'}/dashboard/settings/billing`)}
    <p style="color: #4b5563; line-height: 1.6; font-size: 14px; margin-top: 20px;">If you have any questions, please reach out to our support team.</p>`;
    await this.sendEmail(
      email,
      subject,
      'Subscription Assigned',
      `You have been granted access to the ${planName} plan`,
      content,
    );
  }

  async sendSubscriptionCancelledEmail(
    email: string,
    planName: string,
    cancelledByAdmin: boolean = false,
  ) {
    const subject = 'Subscription Cancelled';
    const content = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Subscription Cancelled</h2>
    <p style="color: #4b5563; line-height: 1.6;">${cancelledByAdmin ? `An administrator has cancelled your subscription to the <strong>${planName}</strong> plan.` : `Your subscription to the <strong>${planName}</strong> plan has been cancelled.`}</p>
    <p style="color: #4b5563; line-height: 1.6;">You will continue to have access until the end of your current billing period. If this was a mistake, you can always renew your plan from the billing settings.</p>
    ${generateButtonHtml('Manage Billing', `${process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com'}/dashboard/settings/billing`)}`;
    await this.sendEmail(
      email,
      subject,
      'Subscription Cancelled',
      `Your ${planName} plan has been cancelled`,
      content,
    );
  }

  async sendPlanExpiringEmail(
    email: string,
    planName: string,
    daysRemaining: number,
  ) {
    const subject = 'Action Required: Plan Renewing Soon';
    const content = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Plan Renewal Reminder</h2>
    <p style="color: #4b5563; line-height: 1.6;">Your subscription to the <strong>${planName}</strong> plan is renewing in <strong>${daysRemaining}</strong> days.</p>
    <p style="color: #4b5563; line-height: 1.6;">Please ensure your payment method is up to date to avoid any service interruptions.</p>
    ${generateButtonHtml('Manage Billing', `${process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com'}/dashboard/settings/billing`)}`;
    await this.sendEmail(
      email,
      subject,
      'Plan Renewing Soon',
      `Your ${planName} plan renews in ${daysRemaining} days`,
      content,
    );
  }

  async sendPlanExpiredEmail(email: string, planName: string) {
    const subject = 'Subscription Expired';
    const content = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Subscription Expired</h2>
    <p style="color: #4b5563; line-height: 1.6;">Your subscription to the <strong>${planName}</strong> plan has officially expired.</p>
    <p style="color: #4b5563; line-height: 1.6;">To regain access to premium features, please renew your plan through your billing dashboard.</p>
    ${generateButtonHtml('Renew Plan', `${process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com'}/dashboard/settings/billing`)}`;
    await this.sendEmail(
      email,
      subject,
      'Subscription Expired',
      `Your ${planName} plan has expired`,
      content,
    );
  }

  async sendDemoRequestReceivedEmail(email: string) {
    this.logger.log(
      `Placeholder: Sent Demo Request Received email to ${email}`,
    );
  }

  async sendTrialStartedEmail(
    email: string,
    planName: string,
    trialDays: number,
  ) {
    const subject = 'Your Qmova Trial Has Started';
    const content = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Welcome to Qmova!</h2>
    <p style="color: #4b5563; line-height: 1.6;">Your ${trialDays}-day free trial for the <strong>${planName}</strong> plan has officially started.</p>
    <p style="color: #4b5563; line-height: 1.6;">We are excited for you to explore all the premium features. If you have any questions, our support team is here to help.</p>
    ${generateButtonHtml('Go to Dashboard', `${process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com'}/dashboard`)}`;
    await this.sendEmail(
      email,
      subject,
      'Trial Started',
      `Enjoy your ${trialDays}-day free trial of Qmova.`,
      content,
    );
  }

  async sendTrialExpiringEmail(email: string, daysLeft: number) {
    const subject = 'Your Qmova Trial is Expiring Soon';
    const content = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Trial Expiring Soon</h2>
    <p style="color: #4b5563; line-height: 1.6;">Your free trial is coming to an end in <strong>${daysLeft} days</strong>.</p>
    <p style="color: #4b5563; line-height: 1.6;">To continue using Qmova without interruption, please add a payment method to your billing settings.</p>
    ${generateButtonHtml('Update Billing', `${process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com'}/dashboard/settings/billing`)}`;
    await this.sendEmail(
      email,
      subject,
      'Trial Expiring Soon',
      `You have ${daysLeft} days left on your free trial.`,
      content,
    );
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

  async sendPlanUpgradedEmail(email: string, fromPlan: string, toPlan: string) {
    const subject = 'Your Qmova Plan Has Been Upgraded';
    const content = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Upgrade Successful</h2>
    <p style="color: #4b5563; line-height: 1.6;">You have successfully upgraded your subscription from <strong>${fromPlan}</strong> to the <strong>${toPlan}</strong> plan.</p>
    <p style="color: #4b5563; line-height: 1.6;">Any resources that were previously frozen due to quota limits have been automatically restored. Enjoy your new premium features!</p>
    ${generateButtonHtml('Go to Dashboard', `${process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com'}/dashboard`)}`;
    await this.sendEmail(
      email,
      subject,
      'Plan Upgraded',
      `Your subscription was upgraded to ${toPlan}.`,
      content,
    );
  }

  async sendPlanDowngradedEmail(
    email: string,
    fromPlan: string,
    toPlan: string,
    frozenSummary?: string,
  ) {
    const subject = 'Your Qmova Plan Has Been Downgraded';
    const content = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Plan Downgraded</h2>
    <p style="color: #4b5563; line-height: 1.6;">Your subscription has been changed from <strong>${fromPlan}</strong> to the <strong>${toPlan}</strong> plan.</p>
    ${frozenSummary ? `<p style="color: #b91c1c; font-weight: 600; line-height: 1.6;">Important: ${frozenSummary}</p>` : ''}
    <p style="color: #4b5563; line-height: 1.6;">Frozen resources are not deleted, but they are inaccessible to your customers. Your oldest resources remain active. You can restore frozen resources at any time by upgrading your plan or deleting excess resources.</p>
    ${generateButtonHtml('Review Resources', `${process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com'}/dashboard/settings/billing`)}`;
    await this.sendEmail(
      email,
      subject,
      'Plan Downgraded',
      `Your subscription was changed to ${toPlan}.`,
      content,
    );
  }

  async sendQuotaExceededEmail(
    email: string,
    resourceType: string,
    current: number,
    limit: number,
  ) {
    const subject = 'Qmova Quota Limit Reached';
    const content = `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Action Required: Quota Exceeded</h2>
    <p style="color: #4b5563; line-height: 1.6;">You have reached the maximum limit for <strong>${resourceType}</strong> on your current plan.</p>
    <p style="color: #4b5563; line-height: 1.6;">Current usage: ${current} / Limit: ${limit}</p>
    <p style="color: #4b5563; line-height: 1.6;">To add more ${resourceType}, please upgrade your subscription or archive existing ones.</p>
    ${generateButtonHtml('Upgrade Plan', `${process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com'}/dashboard/settings/billing`)}`;
    await this.sendEmail(
      email,
      subject,
      'Quota Limit Reached',
      `You reached the limit for ${resourceType}.`,
      content,
    );
  }
}
