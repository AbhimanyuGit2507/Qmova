import { randomInt } from 'node:crypto';
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Param,
  Body,
  UseGuards,
  UnauthorizedException,
  Req,
  Query,
} from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { SuperAdminService } from './super-admin.service';
import { SuperAdminAnalyticsService } from './super-admin-analytics.service';
import type { EmailProvider } from '../communication/interfaces/email.provider';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import {
  CommunicationLogService,
  CommunicationChannel,
  CommunicationStatus,
} from '../communication/logging/communication-log.service';
import { TemplateService } from '../communication/templates/template.service';
import { PaymentsService } from '../payments/payments.service';
import { createBrandEmailLayout } from '../email/email-layout';

@Controller('super-admin')
@UseGuards(AuthGuard('jwt'))
export class SuperAdminController {
  constructor(
    private readonly superAdminService: SuperAdminService,
    private readonly superAdminAnalyticsService: SuperAdminAnalyticsService,
    @Inject('EmailProvider') private readonly emailProvider: EmailProvider,
    private readonly whatsappService: WhatsappService,
    private readonly communicationLogService: CommunicationLogService,
    private readonly templateService: TemplateService,
    private readonly paymentsService: PaymentsService,
  ) {}

  private checkSuperAdmin(req: any) {
    if (req.user?.role !== 'SUPER_ADMIN') {
      throw new UnauthorizedException('Access denied. Super Admin only.');
    }
  }

  @Get('metrics')
  async getMetrics(@Req() req: any) {
    this.checkSuperAdmin(req);
    return this.superAdminService.getGlobalMetrics();
  }

  @Get('tenants')
  async getTenants(
    @Req() req: any,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('industry') industry?: string,
    @Query('country') country?: string,
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.getAllTenants({
      search,
      status,
      industry,
      country,
    });
  }

  @Get('tenants/:id')
  async getTenantById(@Req() req: any, @Param('id') id: string) {
    this.checkSuperAdmin(req);
    return this.superAdminService.getTenantById(id);
  }

  @Get('whatsapp-instances')
  async getWhatsappInstances(@Req() req: any) {
    this.checkSuperAdmin(req);
    return this.superAdminService.getWhatsappInstances();
  }

  @Delete('tenants/:id')
  async deleteTenant(@Req() req: any, @Param('id') id: string) {
    this.checkSuperAdmin(req);
    return this.superAdminService.deleteTenant(id);
  }

  @Put('tenants/:id')
  async updateTenant(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.updateTenant(id, body);
  }

  @Get('users')
  async getUsers(
    @Req() req: any,
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('isDemo') isDemo?: string,
    @Query('tenantId') tenantId?: string,
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.getAllUsers({
      search,
      role,
      isDemo,
      tenantId,
    });
  }

  @Post('users')
  async createUser(
    @Req() req: any,
    @Body()
    body: {
      email: string;
      password?: string;
      name?: string;
      phone?: string;
      role: string;
      tenantId: string;
      isDemo?: boolean;
      demoDays?: number;
    },
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.createUser(body);
  }

  @Patch('users/:id')
  async updateUser(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.updateUser(id, body);
  }

  @Patch('users/:id/toggle-demo')
  async toggleDemo(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { isDemo: boolean; demoDays?: number },
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.toggleDemoUser(
      id,
      body.isDemo,
      body.demoDays,
    );
  }

  @Post('users/:id/reset-password')
  async resetPassword(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { password: string },
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.updateUser(id, { password: body.password });
  }

  @Delete('users/:id')
  async deleteUser(@Req() req: any, @Param('id') id: string) {
    this.checkSuperAdmin(req);
    return this.superAdminService.deleteUser(id);
  }

  @Get('subscriptions')
  async getSubscriptions(@Req() req: any) {
    this.checkSuperAdmin(req);
    const subs = await this.superAdminService.getAllSubscriptions();
    return { subscriptions: subs };
  }

  @Get('analytics')
  async getAnalytics(@Req() req: any) {
    this.checkSuperAdmin(req);
    return this.superAdminService.getPlatformAnalytics();
  }

  @Get('analytics/deep')
  async getDeepAnalytics(
    @Req() req: any,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('granularity') granularity?: 'day' | 'week' | 'month',
    @Query('industry') industry?: string,
    @Query('subIndustry') subIndustry?: string,
    @Query('country') country?: string,
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminAnalyticsService.getDeepAnalytics({
      startDate,
      endDate,
      granularity,
      industry,
      subIndustry,
      country,
    });
  }

  @Get('transactions')
  async getTransactions(@Req() req: any) {
    this.checkSuperAdmin(req);
    return this.superAdminService.getRecentTransactions();
  }

  @Get('plans')
  async listPlans(
    @Req() req: any,
    @Query('status') statusFilter?: string,
    @Query('offset') offset?: number,
    @Query('limit') limit?: number,
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.listPlans(
      statusFilter,
      offset ?? 0,
      limit ?? 50,
    );
  }

  @Post('plans')
  async createPlan(@Req() req: any, @Body() dto: any) {
    this.checkSuperAdmin(req);
    return this.superAdminService.createPlan(dto);
  }

  @Put('plans/:id')
  async updatePlan(@Req() req: any, @Param('id') id: string, @Body() dto: any) {
    this.checkSuperAdmin(req);
    return this.superAdminService.updatePlan(id, dto);
  }

  @Get('plans/:id/prices')
  async getPlanPrices(@Req() req: any, @Param('id') id: string) {
    this.checkSuperAdmin(req);
    return this.superAdminService.getPlanPrices(id);
  }

  @Put('plans/:id/prices')
  async setPlanPrices(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { prices: unknown },
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.setPlanPrices(id, body?.prices);
  }

  @Delete('plans/:id')
  async archivePlan(@Req() req: any, @Param('id') id: string) {
    this.checkSuperAdmin(req);
    return this.superAdminService.archivePlan(id);
  }

  @Patch('plans/:id/status')
  async changePlanStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: { status: string },
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.changePlanStatus(id, dto.status);
  }

  @Post('tenants/:id/assign-plan')
  async assignPlan(
    @Req() req: any,
    @Param('id') tenantId: string,
    @Body()
    body: {
      planId: string;
      durationMonths?: number;
      billingInterval?: string;
      isFree?: boolean;
      isComplimentary?: boolean;
      reason?: string;
    },
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.assignPlanToTenant(tenantId, body.planId, {
      durationMonths: body.durationMonths,
      billingInterval: body.billingInterval,
      isFree: body.isFree,
      isComplimentary: body.isComplimentary,
      reason: body.reason,
    });
  }

  @Post('tenants/:id/cancel-plan')
  async cancelPlan(@Req() req: any, @Param('id') tenantId: string) {
    this.checkSuperAdmin(req);
    return this.superAdminService.cancelTenantPlan(tenantId);
  }

  @Post('tenants/:id/extend-subscription')
  async extendSubscription(
    @Req() req: any,
    @Param('id') tenantId: string,
    @Body() body: { months?: number; days?: number },
  ) {
    this.checkSuperAdmin(req);
    if (body?.months !== undefined) {
      return this.superAdminService.extendSubscription(tenantId, {
        months: Number(body.months),
      });
    }
    const days = Number(body?.days) || 30;
    return this.superAdminService.extendSubscription(tenantId, { days });
  }

  @Post('tenants/:id/sync-limits')
  async syncLimits(@Req() req: any, @Param('id') tenantId: string) {
    this.checkSuperAdmin(req);
    return this.superAdminService.syncTenantLimits(tenantId);
  }

  @Post('plans/:id/duplicate')
  async duplicatePlan(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: { name: string },
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.duplicatePlan(id, dto.name);
  }

  @Get('communication/email/connection')
  async testEmailConnection(@Req() req: any) {
    this.checkSuperAdmin(req);
    const connected = await this.emailProvider.testConnection();
    const isConfigured = Boolean(
      process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY &&
      process.env.AWS_ACCESS_KEY_ID !== 'mock',
    );
    return {
      connected,
      configured: isConfigured,
      provider: 'AWS SES',
      region: process.env.AWS_REGION || 'af-south-1',
    };
  }

  @Get('communication/status')
  async getSystemStatus(@Req() req: any) {
    this.checkSuperAdmin(req);
    const emailConnected = await this.emailProvider.testConnection();
    const isSesConfigured = Boolean(
      process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY &&
      process.env.AWS_ACCESS_KEY_ID !== 'mock',
    );
    return {
      email: {
        provider: 'AWS SES (Simple Email Service v2)',
        connected: emailConnected,
        configured: isSesConfigured,
        sender:
          process.env.SES_DEFAULT_FROM_EMAIL ||
          'notifications@mail.qmova.yqbuddy.com',
        region: process.env.AWS_REGION || 'af-south-1',
      },
      whatsapp: {
        provider: 'Evolution API',
        configured:
          !!process.env.EVOLUTION_API_KEY && !!process.env.EVOLUTION_API_URL,
        url: process.env.EVOLUTION_API_URL || 'Not set',
        backendPublicUrl:
          process.env.BACKEND_PUBLIC_URL || process.env.APP_URL || 'Not set',
        webhookSecret: process.env.WEBHOOK_SECRET ? 'Configured' : 'Not set',
        model: 'Per-tenant instances (tenant_{id})',
      },
      payments: {
        provider: 'Multi-Provider (Ozow ZA + Stripe Global Recurring)',
        configured:
          !!process.env.OZOW_SITE_CODE || !!process.env.STRIPE_SECRET_KEY,
        ozowConfigured:
          !!process.env.OZOW_SITE_CODE && !!process.env.OZOW_PRIVATE_KEY,
        stripeConfigured: !!process.env.STRIPE_SECRET_KEY,
        siteCode: process.env.OZOW_SITE_CODE || 'Not set',
        mode: 'Dynamic Geolocation-based Routing',
      },
      otp: {
        engine: 'Redis OTP Storage (5 min expiry)',
        status: 'Active',
      },
    };
  }

  @Post('communication/test-email')
  async testEmail(
    @Req() req: any,
    @Body() body: { to: string; subject?: string; type?: 'standard' | 'otp' },
  ) {
    this.checkSuperAdmin(req);
    let subject = body.subject || 'Qmova Platform Service Verification';
    let htmlContent = createBrandEmailLayout({
      title: 'Platform Communication Verification',
      preheader: 'Verification of mail delivery infrastructure.',
      content: `<h2 style="color: #111827; margin-top: 0; font-size: 22px; font-weight: 700;">Communication Service Verification</h2>
      <p style="color: #4b5563; line-height: 1.6;">This notification confirms that the Qmova email communication channel is operational and correctly configured with your email service provider.</p>
      <p style="color: #4b5563; line-height: 1.6; font-size: 14px;">No further action is required from system administrators.</p>`,
    });
    let textContent =
      'Qmova Communication Service Verification: Your email channel is operational.';
    let logType = 'diagnostic';
    let otpCode = '';

    if (body.type === 'otp') {
      otpCode = randomInt(100000, 1000000).toString();
      const template = this.templateService.renderEmail('login_otp', {
        otp: otpCode,
      });
      subject = body.subject || 'Your Qmova Authentication Code';
      htmlContent = template.html;
      textContent = template.text || '';
      logType = 'login_otp';
    }

    const result = await this.emailProvider.send({
      to: body.to,
      subject,
      htmlContent,
      textContent,
    });
    await this.communicationLogService.log({
      channel: CommunicationChannel.EMAIL,
      type: logType,
      recipient: body.to,
      subject,
      body: textContent,
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: 'aws-ses',
      providerId: result.providerId,
      errorMessage: result.error,
    });
    return {
      success: result.success,
      error: result.error,
      otp: otpCode || undefined,
    };
  }

  @Post('communication/test-whatsapp')
  async testWhatsApp(
    @Req() req: any,
    @Body()
    body: { phone: string; message?: string; type?: 'standard' | 'otp' },
  ) {
    this.checkSuperAdmin(req);
    let content = body.message || 'Test message from Qmova system.';
    let logType = 'test';
    let otpCode = '';

    if (body.type === 'otp') {
      otpCode = randomInt(100000, 1000000).toString();
      content = this.templateService.renderWhatsApp('otp', { otp: otpCode });
      logType = 'otp';
    }

    const tenant = await this.superAdminService['prisma'].tenant.findFirst({
      where: {
        OR: [
          { whatsappConnected: true, whatsappInstanceId: { not: null } },
          {
            whatsappProvider: 'META_CLOUD',
            metaCloudPhoneNumberId: { not: null },
          },
        ],
      },
      select: { id: true, name: true },
    });

    if (!tenant) {
      return {
        success: false,
        error:
          'No tenant has WhatsApp connected. Connect WhatsApp for a tenant first.',
      };
    }

    const result = await this.whatsappService.sendToTenant(
      tenant.id,
      body.phone,
      content,
    );
    await this.communicationLogService.log({
      channel: CommunicationChannel.WHATSAPP,
      type: logType,
      recipient: body.phone,
      body: content,
      status: result.success
        ? CommunicationStatus.SENT
        : CommunicationStatus.FAILED,
      provider: 'evolution',
      providerId: (result as any).providerId,
      errorMessage: result.error,
      tenantId: tenant.id,
    });
    return {
      success: result.success,
      error: result.error,
      otp: otpCode || undefined,
      tenant: tenant.name,
    };
  }

  @Get('communication/templates/email')
  getEmailTemplates(@Req() req: any) {
    this.checkSuperAdmin(req);
    return this.templateService.getEmailTemplateKeys().map((key: string) => ({
      key,
      name: key
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (l: string) => l.toUpperCase()),
    }));
  }

  @Get('communication/templates/whatsapp')
  getWhatsAppTemplates(@Req() req: any) {
    this.checkSuperAdmin(req);
    const defaultKeys = this.templateService.getWhatsAppTemplateKeys();
    return defaultKeys.map((key: string) => ({
      key,
      name: key
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (l: string) => l.toUpperCase()),
    }));
  }

  @Get('communication/logs')
  async getCommunicationLogs(
    @Req() req: any,
    @Query('offset') offset?: number,
    @Query('limit') limit?: number,
  ) {
    this.checkSuperAdmin(req);
    return this.communicationLogService.getFailedLogs();
  }

  @Get('system-toggles')
  getSystemToggles(@Req() req: any) {
    this.checkSuperAdmin(req);
    return this.superAdminService.getSystemToggles();
  }

  @Post('system-toggles')
  updateSystemToggle(
    @Req() req: any,
    @Body() body: { service: string; enabled: boolean },
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.updateSystemToggle(
      body.service,
      body.enabled,
    );
  }

  @Post('payments/test-redirect')
  async testPaymentRedirect(
    @Req() req: any,
    @Body() body: { amount?: number; isTestMode?: boolean },
  ) {
    this.checkSuperAdmin(req);
    return this.paymentsService.generateTestPaymentLink(
      body.amount || 10.0,
      body.isTestMode || false,
    );
  }

  @Get('inquiries')
  async getInquiries(@Req() req: any) {
    this.checkSuperAdmin(req);
    return this.superAdminService.getEnterpriseInquiries();
  }

  @Patch('inquiries/:id/status')
  async updateInquiryStatus(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: { status: string },
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.updateEnterpriseInquiryStatus(
      id,
      body.status,
    );
  }

  // ── Enterprise Blueprint Management ─────────────────────────────────────

  /** List all global blueprints and any tenant-specific ones */
  @Get('blueprints')
  async listBlueprints(@Req() req: any, @Query('tenantId') tenantId?: string) {
    this.checkSuperAdmin(req);
    return this.superAdminService.listBlueprints(tenantId);
  }

  /** Create a new global OR tenant-specific blueprint */
  @Post('blueprints')
  async createBlueprint(@Req() req: any, @Body() dto: any) {
    this.checkSuperAdmin(req);
    return this.superAdminService.createBlueprint(dto);
  }

  /** Update an existing blueprint (name, description, businessTypes) */
  @Put('blueprints/:id')
  async updateBlueprint(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: any,
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.updateBlueprint(id, dto);
  }

  /** Delete a blueprint (only custom ones, not global seeds) */
  @Delete('blueprints/:id')
  async deleteBlueprint(@Req() req: any, @Param('id') id: string) {
    this.checkSuperAdmin(req);
    return this.superAdminService.deleteBlueprint(id);
  }

  /** Add a step to a blueprint */
  @Post('blueprints/:id/steps')
  async addBlueprintStep(
    @Req() req: any,
    @Param('id') blueprintId: string,
    @Body() dto: any,
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.addBlueprintStep(blueprintId, dto);
  }

  /** Update a specific blueprint step */
  @Put('blueprints/:id/steps/:stepId')
  async updateBlueprintStep(
    @Req() req: any,
    @Param('stepId') stepId: string,
    @Body() dto: any,
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.updateBlueprintStep(stepId, dto);
  }

  /** Delete a blueprint step */
  @Delete('blueprints/:id/steps/:stepId')
  async deleteBlueprintStep(@Req() req: any, @Param('stepId') stepId: string) {
    this.checkSuperAdmin(req);
    return this.superAdminService.deleteBlueprintStep(stepId);
  }

  /**
   * Push a global blueprint to a specific tenant as a private copy.
   * Useful for white-glove enterprise onboarding.
   */
  @Post('blueprints/:id/push-to-tenant')
  async pushBlueprintToTenant(
    @Req() req: any,
    @Param('id') blueprintId: string,
    @Body() dto: { tenantId: string; name?: string; description?: string },
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.pushBlueprintToTenant(
      blueprintId,
      dto.tenantId,
      dto.name,
      dto.description,
    );
  }

  /**
   * Apply a blueprint directly to a tenant's service from the admin panel.
   * This is the "white-glove" setup action.
   */
  @Post('tenants/:tenantId/apply-blueprint')
  async applyBlueprintToService(
    @Req() req: any,
    @Param('tenantId') tenantId: string,
    @Body() dto: { blueprintId: string; serviceId: string },
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.applyBlueprintToTenantService(
      tenantId,
      dto.blueprintId,
      dto.serviceId,
    );
  }

  /**
   * Set custom plan limits override for a specific tenant subscription.
   * Enterprise-grade: overrides any plan-level limits with per-tenant values.
   */
  @Patch('tenants/:tenantId/custom-limits')
  async setCustomLimits(
    @Req() req: any,
    @Param('tenantId') tenantId: string,
    @Body()
    dto: {
      maxVisits?: number;
      maxServices?: number;
      maxLocations?: number;
      maxStaff?: number;
      customFeatures?: Record<string, boolean | string | number>;
      note?: string;
    },
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.setTenantCustomLimits(tenantId, dto);
  }

  /** View effective limits for a tenant (plan + overrides combined) */
  @Get('tenants/:tenantId/effective-limits')
  async getEffectiveLimits(
    @Req() req: any,
    @Param('tenantId') tenantId: string,
  ) {
    this.checkSuperAdmin(req);
    return this.superAdminService.getTenantEffectiveLimits(tenantId);
  }
}
