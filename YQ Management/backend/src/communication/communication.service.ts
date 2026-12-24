import { Injectable, Logger, Inject } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { CommunicationEvent } from './events/communication-events.enum';
import type { EmailProvider } from './interfaces/email.provider';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { TemplateService } from './templates/template.service';
import * as QRCode from 'qrcode';
import {
  CommunicationLogService,
  CommunicationChannel,
  CommunicationStatus,
} from './logging/communication-log.service';

interface CommunicationPayload {
  [key: string]: any;
}

@Injectable()
export class CommunicationService {
  private readonly logger = new Logger(CommunicationService.name);

  constructor(
    @InjectQueue('communication') private readonly communicationQueue: Queue,
    @Inject('EmailProvider') private readonly emailProvider: EmailProvider,
    private readonly whatsappService: WhatsappService,
    private readonly templateService: TemplateService,
    private readonly communicationLogService: CommunicationLogService,
  ) {}

  private async resolveTenantId(tenantId: string): Promise<string | null> {
    if (!tenantId) return null;
    try {
      const workspace = await this.whatsappService['prisma'].tenant.findUnique({
        where: { id: tenantId },
        select: { id: true },
      });
      return workspace?.id || null;
    } catch (e) {
      this.logger.warn(
        `Failed to resolve tenant for workspace ${tenantId}: ${e instanceof Error ? e.message : e}`,
      );
      return null;
    }
  }

  async publish(event: CommunicationEvent, payload: CommunicationPayload) {
    this.logger.log(`Publishing communication event: ${event}`);

    const jobData = { event, payload, timestamp: new Date().toISOString() };
    await this.communicationQueue.add('process', jobData, {
      attempts: 3,
      backoff: { type: 'exponential', delay: 2000 },
    });
  }

  async processEvent(event: CommunicationEvent, payload: CommunicationPayload) {
    switch (event) {
      case CommunicationEvent.USER_REGISTERED:
        await this.handleUserRegistered(payload);
        break;
      case CommunicationEvent.LOGIN_OTP_REQUESTED:
        await this.handleLoginOtpRequested(payload);
        break;
      case CommunicationEvent.SIGNUP_OTP_REQUESTED:
        await this.handleSignupOtpRequested(payload);
        break;
      case CommunicationEvent.PASSWORD_RESET_REQUESTED:
        await this.handlePasswordResetRequested(payload);
        break;
      case CommunicationEvent.WORKSPACE_INVITED:
        await this.handleWorkspaceInvited(payload);
        break;
      case CommunicationEvent.CUSTOMER_VERIFIED:
        await this.handleCustomerVerified(payload);
        break;
        //      case CommunicationEvent.QUEUE_JOINED:
        //        await this.handleQueueJoined(payload);
        //        break;
        //      case CommunicationEvent.POSITION_CHANGED:
        //        await this.handlePositionChanged(payload);
        //        break;
        //      case CommunicationEvent.NOW_SERVING:
        //        await this.handleNowServing(payload);
        //        break;
        //      case CommunicationEvent.QUEUE_DELAYED:
        //        await this.handleQueueDelayed(payload);
        //        break;
        //      case CommunicationEvent.QUEUE_COMPLETED:
        //        await this.handleQueueCompleted(payload);
        //        break;
        //      case CommunicationEvent.QUEUE_CANCELLED:
        //        await this.handleQueueCancelled(payload);
        //        break;
        //      case CommunicationEvent.FEEDBACK_REQUESTED:
        //        await this.handleFeedbackRequested(payload);
        //        break;
        //      case CommunicationEvent.CHECK_IN:
        //        await this.handleCheckIn(payload);
        break;
      case CommunicationEvent.TOKEN_TRANSFERRED:
        await this.handleTokenTransferred(payload);
        break;
      case CommunicationEvent.BILLING_PAYMENT_SUCCESS:
        await this.handleBillingPaymentSuccess(payload);
        break;
      case CommunicationEvent.BILLING_PAYMENT_FAILED:
        await this.handleBillingPaymentFailed(payload);
        break;
      case CommunicationEvent.BILLING_TRIAL_ENDING:
        await this.handleBillingTrialEnding(payload);
        break;
      case CommunicationEvent.BILLING_SUBSCRIPTION_RENEWED:
        await this.handleBillingSubscriptionRenewed(payload);
        break;
      case CommunicationEvent.BILLING_SUBSCRIPTION_CANCELLED:
        await this.handleBillingSubscriptionCancelled(payload);
        break;
      case CommunicationEvent.BILLING_SUBSCRIPTION_EXPIRED:
        await this.handleBillingSubscriptionExpired(payload);
        break;
      case CommunicationEvent.BILLING_PAYMENT_REMINDER:
        await this.handleBillingPaymentReminder(payload);
        break;
      case CommunicationEvent.MARKETING_WELCOME:
        await this.handleMarketingWelcome(payload);
        break;
      default:
        this.logger.warn(`Unknown communication event: ${event}`);
    }
  }

  private async handleUserRegistered(payload: any) {
    const { email, name } = payload;
    if (!email) return;

    const template = this.templateService.renderEmail('welcome', {
      name: name || 'there',
      dashboard_url: `${process.env.APP_URL ? (process.env.APP_URL.startsWith('http') ? process.env.APP_URL : 'https://' + process.env.APP_URL) : 'http://localhost:3001'}/dashboard`,
    });

    const result = await this.emailProvider.send({
      to: email,
      subject: template.subject || 'Qmova Notification',
      htmlContent: template.html,
      textContent: template.text,
      tags: [{ name: 'type', value: 'marketing' }],
    });

    await this.communicationLogService.log({
      channel: CommunicationChannel.EMAIL,
      type: 'welcome',
      recipient: email,
      subject: template.subject || 'Qmova Notification',
      body: template.text || '',
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: 'aws-ses',
      providerId: (result as any).providerId,
      errorMessage: result.error,
      tenantId: payload.tenantId,
    });
  }

  private async handleLoginOtpRequested(payload: any) {
    const { email, otp } = payload;
    if (!email) return;

    const template = this.templateService.renderEmail('login_otp', { otp });
    const result = await this.emailProvider.send({
      to: email,
      subject: template.subject || 'Qmova Notification',
      htmlContent: template.html,
      textContent: template.text,
      tags: [{ name: 'type', value: 'auth' }],
    });

    await this.communicationLogService.log({
      channel: CommunicationChannel.EMAIL,
      type: 'login_otp',
      recipient: email,
      subject: template.subject || 'Qmova Notification',
      body: template.text || '',
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: 'aws-ses',
      providerId: (result as any).providerId,
      errorMessage: result.error,
      tenantId: payload.tenantId,
    });
  }

  private async handleSignupOtpRequested(payload: any) {
    const { email, otp } = payload;
    if (!email) return;

    const template = this.templateService.renderEmail('signup_otp', { otp });
    const result = await this.emailProvider.send({
      to: email,
      subject: template.subject || 'Qmova Notification',
      htmlContent: template.html,
      textContent: template.text,
      tags: [{ name: 'type', value: 'auth' }],
    });

    await this.communicationLogService.log({
      channel: CommunicationChannel.EMAIL,
      type: 'signup_otp',
      recipient: email,
      subject: template.subject || 'Qmova Notification',
      body: template.text || '',
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: 'aws-ses',
      providerId: (result as any).providerId,
      errorMessage: result.error,
      tenantId: payload.tenantId,
    });
  }

  private async handlePasswordResetRequested(payload: any) {
    const { email, resetLink } = payload;
    if (!email) return;

    const template = this.templateService.renderEmail('password_reset', {
      name: 'User',
      reset_link: resetLink || '#',
    });
    const result = await this.emailProvider.send({
      to: email,
      subject: template.subject || 'Qmova Notification',
      htmlContent: template.html,
      textContent: template.text,
      tags: [{ name: 'type', value: 'auth' }],
    });

    await this.communicationLogService.log({
      channel: CommunicationChannel.EMAIL,
      type: 'password_reset',
      recipient: email,
      subject: template.subject || 'Qmova Notification',
      body: template.text || '',
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: 'aws-ses',
      providerId: (result as any).providerId,
      errorMessage: result.error,
      tenantId: payload.tenantId,
    });
  }

  private async handleWorkspaceInvited(payload: any) {
    const { email, code, inviterName } = payload;
    if (!email) return;

    const template = this.templateService.renderEmail('workspace_invite', {
      name: 'Team Member',
      inviter_name: inviterName || 'A team member',
      code: code || '',
    });
    const result = await this.emailProvider.send({
      to: email,
      subject: template.subject || 'Qmova Notification',
      htmlContent: template.html,
      textContent: template.text,
      tags: [{ name: 'type', value: 'invitation' }],
    });

    await this.communicationLogService.log({
      channel: CommunicationChannel.EMAIL,
      type: 'workspace_invite',
      recipient: email,
      subject: template.subject || 'Qmova Notification',
      body: template.text || '',
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: 'aws-ses',
      providerId: (result as any).providerId,
      errorMessage: result.error,
      tenantId: payload.tenantId,
    });
  }

  /** Sends through the gateway and records the outcome on the message log. */
  private async sendWhatsApp(
    tenantId: string | undefined,
    phone: string,
    type: string,
    body: string,
    options: Parameters<WhatsappService['sendToTenant']>[3] = {},
  ): Promise<boolean> {
    if (!tenantId) {
      this.logger.warn(`WhatsApp "${type}" skipped: no workspace given`);
      return false;
    }
    const result = await this.whatsappService.sendToTenant(
      tenantId,
      phone,
      body,
      options,
    );
    await this.communicationLogService.log({
      channel: CommunicationChannel.WHATSAPP,
      type,
      recipient: phone,
      body: type === 'otp' ? '[verification code]' : body,
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: result.provider.toLowerCase(),
      providerId: result.providerId,
      errorMessage: result.reason || result.error,
      tenantId,
    });
    return result.success;
  }

  private async handleCustomerVerified(payload: any) {
    const { phone, otp } = payload;
    if (!phone) return;

    const body = await this.templateService.renderWhatsAppForWorkspace(
      payload.tenantId,
      'otp',
      { otp },
    );
    await this.sendWhatsApp(payload.tenantId, phone, 'otp', body, {
      eventType: 'VERIFICATION_CODE',
      templateParameters: { code: otp },
    });
  }

  private async handleQueueJoined(payload: any) {
    const { phone, name, queueName, position, tokenId, queueId, tenantId } =
      payload;
    if (!phone) return;

    const link = `${process.env.APP_URL ? (process.env.APP_URL.startsWith('http') ? process.env.APP_URL : 'https://' + process.env.APP_URL) : 'http://localhost:3001'}/customer/status/${tokenId}`;
    const body = await this.templateService.renderWhatsAppForWorkspace(
      payload.tenantId,
      'queue_joined',
      {
        name: name || 'Customer',
        queue_name: queueName || 'the queue',
        position: position || '1',
        link,
      },
    );

    const sent = await this.sendWhatsApp(
      tenantId,
      phone,
      'queue_joined',
      body,
      {
        eventType: 'WALK_IN_CHECKIN',
        templateParameters: {
          customer_name: name,
          ticket: payload.displayId,
          link,
        },
      },
    );
    if (!sent) return;

    try {
      const qrImage = await QRCode.toDataURL(link, { width: 400, margin: 2 });
      await this.whatsappService.sendMediaToTenant(
        tenantId,
        phone,
        qrImage,
        'image',
        'Your Boarding Pass',
      );
    } catch (err) {
      this.logger.error('Failed to send the ticket QR code', err);
    }
  }

  private async handlePositionChanged(payload: any) {
    const { phone, name, queueName, position, waitTime } = payload;
    if (!phone) return;

    const body = await this.templateService.renderWhatsAppForWorkspace(
      payload.tenantId,
      'position_update',
      {
        name: name || 'Customer',
        queue_name: queueName || 'the queue',
        position: String(position || '1'),
        wait_time: String(waitTime || '5'),
      },
    );
    await this.sendWhatsApp(payload.tenantId, phone, 'position_update', body);
  }

  private async handleNowServing(payload: any) {
    const { phone, name, queueName } = payload;
    if (!phone) return;

    const body = await this.templateService.renderWhatsAppForWorkspace(
      payload.tenantId,
      'now_serving',
      {
        name: name || 'Customer',
        queue_name: queueName || 'the queue',
      },
    );
    await this.sendWhatsApp(payload.tenantId, phone, 'now_serving', body, {
      eventType: 'TICKET_CALLED',
      templateParameters: { customer_name: name },
    });
  }

  private async handleQueueDelayed(payload: any) {
    const { phone, name, queueName, waitTime } = payload;
    if (!phone) return;

    const body = await this.templateService.renderWhatsAppForWorkspace(
      payload.tenantId,
      'delay',
      {
        name: name || 'Customer',
        queue_name: queueName || 'the queue',
        wait_time: String(waitTime || '10'),
      },
    );
    await this.sendWhatsApp(payload.tenantId, phone, 'delay', body);
  }

  private async handleQueueCompleted(payload: any) {
    const { phone, name, queueName } = payload;
    if (!phone) return;

    const body = await this.templateService.renderWhatsAppForWorkspace(
      payload.tenantId,
      'queue_closed',
      {
        name: name || 'Customer',
        queue_name: queueName || 'the queue',
      },
    );
    await this.sendWhatsApp(payload.tenantId, phone, 'queue_completed', body);
  }

  private async handleQueueCancelled(payload: any) {
    const { phone, name, queueName, customerPhone, customerName } = payload;
    const finalPhone = phone || customerPhone;
    const finalName = name || customerName;

    if (!finalPhone) return;

    const body = await this.templateService.renderWhatsAppForWorkspace(
      payload.tenantId,
      'queue_cancelled',
      {
        name: finalName || 'Customer',
        queue_name: queueName || 'the queue',
      },
    );
    await this.sendWhatsApp(
      payload.tenantId,
      finalPhone,
      'queue_cancelled',
      body,
      {
        eventType: 'VISIT_CANCELLED',
        templateParameters: { customer_name: finalName },
      },
    );
  }

  private async handleFeedbackRequested(payload: any) {
    const { phone, name, queueName } = payload;
    if (!phone) return;

    const body = await this.templateService.renderWhatsAppForWorkspace(
      payload.tenantId,
      'feedback',
      {
        name: name || 'Customer',
        queue_name: queueName || 'the queue',
      },
    );
    await this.sendWhatsApp(payload.tenantId, phone, 'feedback', body, {
      eventType: 'VISIT_COMPLETED_REVIEW',
      templateParameters: { customer_name: name },
    });
  }

  private async handleCheckIn(payload: any) {
    const { phone, name, queueName } = payload;
    if (!phone) return;

    const body = await this.templateService.renderWhatsAppForWorkspace(
      payload.tenantId,
      'queue_joined',
      {
        name: name || 'Customer',
        queue_name: queueName || 'the queue',
        position: '1',
        link: `${process.env.APP_URL ? (process.env.APP_URL.startsWith('http') ? process.env.APP_URL : 'https://' + process.env.APP_URL) : 'http://localhost:3001'}/customer/status/${payload.tokenId || ''}`,
      },
    );
    await this.sendWhatsApp(payload.tenantId, phone, 'check_in', body, {
      eventType: 'WALK_IN_CHECKIN',
      templateParameters: { customer_name: name },
    });
  }

  private async handleTokenTransferred(payload: any) {
    const { phone, newQueueName } = payload;
    if (!phone) return;

    const body = await this.templateService.renderWhatsAppForWorkspace(
      payload.tenantId,
      'queue_cancelled',
      {
        name: 'Customer',
        queue_name: newQueueName || 'a new queue',
      },
    );
    await this.sendWhatsApp(payload.tenantId, phone, 'token_transferred', body);
  }

  private async handleBillingPaymentSuccess(payload: any) {
    const { email, workspaceName, amount, currency } = payload;
    if (!email) return;

    const template = this.templateService.renderEmail('payment_success', {
      workspace: workspaceName,
      amount: amount?.toFixed(2),
      currency: currency || 'ZAR',
    });
    const result = await this.emailProvider.send({
      to: email,
      subject: template.subject || 'Qmova Notification',
      htmlContent: template.html,
      textContent: template.text,
      tags: [{ name: 'type', value: 'billing' }],
    });

    await this.communicationLogService.log({
      channel: CommunicationChannel.EMAIL,
      type: 'payment_success',
      recipient: email,
      subject: template.subject || 'Qmova Notification',
      body: template.text || '',
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: 'aws-ses',
      providerId: result.providerId,
      errorMessage: result.error,
      tenantId: payload.tenantId,
    });
  }

  private async handleBillingPaymentFailed(payload: any) {
    const { email, workspaceName } = payload;
    if (!email) return;

    const template = this.templateService.renderEmail('payment_failed', {
      workspace: workspaceName,
    });
    const result = await this.emailProvider.send({
      to: email,
      subject: template.subject || 'Qmova Notification',
      htmlContent: template.html,
      textContent: template.text,
      tags: [{ name: 'type', value: 'billing' }],
    });

    await this.communicationLogService.log({
      channel: CommunicationChannel.EMAIL,
      type: 'payment_failed',
      recipient: email,
      subject: template.subject || 'Qmova Notification',
      body: template.text || '',
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: 'aws-ses',
      providerId: result.providerId,
      errorMessage: result.error,
      tenantId: payload.tenantId,
    });
  }

  private async handleBillingTrialEnding(payload: any) {
    const { email, workspaceName, daysRemaining } = payload;
    if (!email) return;

    const template = this.templateService.renderEmail('trial_ending', {
      workspace: workspaceName,
      days: String(daysRemaining || 7),
    });
    const result = await this.emailProvider.send({
      to: email,
      subject: template.subject || 'Qmova Notification',
      htmlContent: template.html,
      textContent: template.text,
      tags: [{ name: 'type', value: 'billing' }],
    });

    await this.communicationLogService.log({
      channel: CommunicationChannel.EMAIL,
      type: 'trial_ending',
      recipient: email,
      subject: template.subject || 'Qmova Notification',
      body: template.text || '',
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: 'aws-ses',
      providerId: result.providerId,
      errorMessage: result.error,
      tenantId: payload.tenantId,
    });
  }

  private async handleBillingSubscriptionRenewed(payload: any) {
    const { email, workspaceName, nextBillingDate } = payload;
    if (!email) return;

    const template = this.templateService.renderEmail('subscription_renewed', {
      workspace: workspaceName,
      next_billing_date: nextBillingDate
        ? new Date(nextBillingDate).toLocaleDateString()
        : 'soon',
    });
    const result = await this.emailProvider.send({
      to: email,
      subject: template.subject || 'Qmova Notification',
      htmlContent: template.html,
      textContent: template.text,
      tags: [{ name: 'type', value: 'billing' }],
    });

    await this.communicationLogService.log({
      channel: CommunicationChannel.EMAIL,
      type: 'subscription_renewed',
      recipient: email,
      subject: template.subject || 'Qmova Notification',
      body: template.text || '',
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: 'aws-ses',
      providerId: result.providerId,
      errorMessage: result.error,
      tenantId: payload.tenantId,
    });
  }

  private async handleBillingSubscriptionCancelled(payload: any) {
    const { email, workspaceName } = payload;
    if (!email) return;

    const template = this.templateService.renderEmail(
      'subscription_cancelled',
      {
        workspace: workspaceName,
      },
    );
    const result = await this.emailProvider.send({
      to: email,
      subject: template.subject || 'Qmova Notification',
      htmlContent: template.html,
      textContent: template.text,
      tags: [{ name: 'type', value: 'billing' }],
    });

    await this.communicationLogService.log({
      channel: CommunicationChannel.EMAIL,
      type: 'subscription_cancelled',
      recipient: email,
      subject: template.subject || 'Qmova Notification',
      body: template.text || '',
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: 'aws-ses',
      providerId: result.providerId,
      errorMessage: result.error,
      tenantId: payload.tenantId,
    });
  }

  private async handleBillingSubscriptionExpired(payload: any) {
    const { email, workspaceName } = payload;
    if (!email) return;

    const template = this.templateService.renderEmail('subscription_expired', {
      workspace: workspaceName,
    });
    const result = await this.emailProvider.send({
      to: email,
      subject: template.subject || 'Qmova Notification',
      htmlContent: template.html,
      textContent: template.text,
      tags: [{ name: 'type', value: 'billing' }],
    });

    await this.communicationLogService.log({
      channel: CommunicationChannel.EMAIL,
      type: 'subscription_expired',
      recipient: email,
      subject: template.subject || 'Qmova Notification',
      body: template.text || '',
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: 'aws-ses',
      providerId: result.providerId,
      errorMessage: result.error,
      tenantId: payload.tenantId,
    });
  }

  private async handleBillingPaymentReminder(payload: any) {
    const { email, workspaceName, amount, currency } = payload;
    if (!email) return;

    const template = this.templateService.renderEmail('payment_reminder', {
      workspace: workspaceName,
      amount: amount?.toFixed(2),
      currency: currency || 'ZAR',
    });
    const result = await this.emailProvider.send({
      to: email,
      subject: template.subject || 'Qmova Notification',
      htmlContent: template.html,
      textContent: template.text,
      tags: [{ name: 'type', value: 'billing' }],
    });

    await this.communicationLogService.log({
      channel: CommunicationChannel.EMAIL,
      type: 'payment_reminder',
      recipient: email,
      subject: template.subject || 'Qmova Notification',
      body: template.text || '',
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: 'aws-ses',
      providerId: result.providerId,
      errorMessage: result.error,
      tenantId: payload.tenantId,
    });
  }

  private async handleMarketingWelcome(payload: any) {
    const { email, name } = payload;
    if (!email) return;

    const template = this.templateService.renderEmail('welcome', {
      name: name || 'there',
      dashboard_url: `${process.env.APP_URL ? (process.env.APP_URL.startsWith('http') ? process.env.APP_URL : 'https://' + process.env.APP_URL) : 'http://localhost:3001'}/dashboard`,
    });
    const result = await this.emailProvider.send({
      to: email,
      subject: template.subject || 'Qmova Notification',
      htmlContent: template.html,
      textContent: template.text,
      tags: [{ name: 'type', value: 'marketing' }],
    });

    await this.communicationLogService.log({
      channel: CommunicationChannel.EMAIL,
      type: 'marketing_welcome',
      recipient: email,
      subject: template.subject || 'Qmova Notification',
      body: template.text || '',
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: 'aws-ses',
      providerId: result.providerId,
      errorMessage: result.error,
      tenantId: payload.tenantId,
    });
  }
}
