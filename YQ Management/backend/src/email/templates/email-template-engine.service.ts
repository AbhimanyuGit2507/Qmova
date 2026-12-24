import { supportEmail } from '../../config/public-identity';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import * as QRCode from 'qrcode';
import {
  AppointmentEmailData,
  AppointmentReminderEmailData,
  CompiledEmailOutput,
  ScheduleDelayEmailData,
  TenantBrandConfig,
  TicketIntakeEmailData,
  VisitFeedbackEmailData,
} from './template-types';
import { renderAppointmentConfirmationTemplate } from './appointment-confirmation.template';
import { renderTicketIntakeTemplate } from './ticket-intake.template';
import { renderAppointmentReminderTemplate } from './appointment-reminder.template';
import { renderVisitFeedbackTemplate } from './visit-feedback.template';
import { renderScheduleDelayAlertTemplate } from './schedule-delay-alert.template';

@Injectable()
export class EmailTemplateEngineService {
  private readonly logger = new Logger(EmailTemplateEngineService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolves tenant brand styling and template overrides
   */
  async getTenantBrandConfig(tenantId: string): Promise<{
    brand: TenantBrandConfig;
    templateOverrides: Record<string, any>;
  }> {
    const [settings, tenant] = await Promise.all([
      this.prisma.tenantEmailSettings.findUnique({
        where: { tenantId },
      }),
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
          name: true,
          subdomain: true,
          branding: true,
          supportEmail: true,
          customPortalDomain: true,
          customPortalDomainStatus: true,
          subscriptions: {
            select: {
              metadata: true,
              plan: { select: { features: true } },
            },
          },
        },
      }),
    ]);

    const overrides =
      (settings?.templateOverrides as Record<string, any>) || {};
    const tenantBranding = (tenant?.branding as Record<string, any>) || {};
    const subMeta =
      (tenant?.subscriptions?.metadata as Record<string, any>) || {};
    const customFeatures =
      (subMeta.customFeatures as Record<string, any>) || {};
    const planFeatures =
      (tenant?.subscriptions?.plan?.features as Record<string, any>) || {};
    const effectiveFeatures = { ...planFeatures, ...customFeatures };
    const isWhiteLabel = Boolean(
      effectiveFeatures.whiteLabeling === true ||
      tenant?.customPortalDomainStatus === 'VERIFIED',
    );

    const domainBase =
      process.env.DOMAIN_BASE ||
      process.env.NEXT_PUBLIC_DOMAIN_BASE ||
      'qmova.yqbuddy.com';
    const portalUrl =
      tenant?.customPortalDomainStatus === 'VERIFIED' &&
      tenant?.customPortalDomain
        ? `https://${tenant.customPortalDomain}`
        : tenant?.subdomain
          ? `https://${tenant.subdomain}.${domainBase}`
          : undefined;

    const brand: TenantBrandConfig = {
      displayName:
        settings?.displayName ||
        tenant?.name ||
        (isWhiteLabel ? 'Appointments' : 'Qmova Service'),
      brandColor:
        settings?.brandColor || tenantBranding.primaryColor || '#4E8C3E',
      accentColor:
        settings?.accentColor || tenantBranding.accentColor || '#D16838',
      logoUrl: settings?.logoUrl || tenantBranding.logoUrl || undefined,
      replyToEmail:
        settings?.replyToEmail ||
        tenant?.supportEmail ||
        settings?.customFromEmail ||
        (isWhiteLabel ? undefined : supportEmail()),
      footerAddress:
        settings?.footerAddress || tenantBranding.address || undefined,
      googleReviewUrl: settings?.googleReviewUrl || undefined,
      portalUrl,
      whiteLabel: isWhiteLabel,
    };

    return { brand, templateOverrides: overrides };
  }

  /**
   * Generates a QR Code as a base64 Data URI string
   */
  async generateQrCodeDataUrl(text: string): Promise<string> {
    try {
      return await QRCode.toDataURL(text, {
        width: 140,
        margin: 1,
        color: {
          dark: '#0f172a',
          light: '#ffffff',
        },
      });
    } catch (err: any) {
      this.logger.warn(`Failed to generate QR code data URL: ${err.message}`);
      return '';
    }
  }

  /**
   * Compile APPOINTMENT_BOOKED email
   */
  async compileAppointmentConfirmation(
    tenantId: string,
    data: AppointmentEmailData,
  ): Promise<CompiledEmailOutput> {
    const { brand, templateOverrides } =
      await this.getTenantBrandConfig(tenantId);
    const overrides =
      templateOverrides['APPOINTMENT_BOOKED'] ||
      templateOverrides['APPOINTMENT_CONFIRMED'] ||
      {};
    return renderAppointmentConfirmationTemplate(data, brand, overrides);
  }

  /**
   * Compile TICKET_INTAKE / WALK_IN_CHECKIN email
   */
  async compileTicketIntake(
    tenantId: string,
    data: TicketIntakeEmailData,
  ): Promise<CompiledEmailOutput> {
    const { brand, templateOverrides } =
      await this.getTenantBrandConfig(tenantId);
    const overrides =
      templateOverrides['TICKET_INTAKE'] ||
      templateOverrides['WALK_IN_CHECKIN'] ||
      {};

    if (!data.qrCodeDataUrl && data.trackingUrl) {
      data.qrCodeDataUrl = await this.generateQrCodeDataUrl(data.trackingUrl);
    }

    return renderTicketIntakeTemplate(data, brand, overrides);
  }

  /**
   * Compile APPOINTMENT_REMINDER_24H email
   */
  async compileAppointmentReminder(
    tenantId: string,
    data: AppointmentReminderEmailData,
  ): Promise<CompiledEmailOutput> {
    const { brand, templateOverrides } =
      await this.getTenantBrandConfig(tenantId);
    const overrides = templateOverrides['APPOINTMENT_REMINDER_24H'] || {};
    return renderAppointmentReminderTemplate(data, brand, overrides);
  }

  /**
   * Compile VISIT_COMPLETED_REVIEW email
   */
  async compileVisitFeedback(
    tenantId: string,
    data: VisitFeedbackEmailData,
  ): Promise<CompiledEmailOutput> {
    const { brand, templateOverrides } =
      await this.getTenantBrandConfig(tenantId);
    const overrides = templateOverrides['VISIT_COMPLETED_REVIEW'] || {};
    return renderVisitFeedbackTemplate(data, brand, overrides);
  }

  /**
   * Compile DOCTOR_DELAY_CASCADE / SCHEDULE_DELAY email
   */
  async compileScheduleDelay(
    tenantId: string,
    data: ScheduleDelayEmailData,
  ): Promise<CompiledEmailOutput> {
    const { brand, templateOverrides } =
      await this.getTenantBrandConfig(tenantId);
    const overrides =
      templateOverrides['SCHEDULE_DELAY'] ||
      templateOverrides['DOCTOR_DELAY_CASCADE'] ||
      {};
    return renderScheduleDelayAlertTemplate(data, brand, overrides);
  }
}
