import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  UseGuards,
  Request,
  Query,
  BadRequestException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import { WorkspaceGuard } from '../auth/workspace.guard';
import { SubscriptionService } from '../subscription/subscription.service';
import { PaymentsService } from '../payments/payments.service';
import { UsageService } from '../usage/usage.service';
import {
  CancelSubscriptionDto,
  DowngradeSubscriptionDto,
  StartTrialDto,
} from '../subscription/dto/subscription.dto';
import type { AuthenticatedRequest } from '../auth/types/auth.types';

@Controller('billing')
@UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard, PermissionsGuard)
@Roles(Role.OWNER, Role.MANAGER, Role.SUPER_ADMIN, Role.ADMIN)
export class BillingController {
  constructor(
    private readonly subscriptionService: SubscriptionService,
    private readonly paymentsService: PaymentsService,
    private readonly usageService: UsageService,
  ) {}

  private async resolveTenantId(
    req: AuthenticatedRequest,
  ): Promise<string | null> {
    return req.user.tenantId || null;
  }

  @RequirePagePermission('settings-billing')
  @Get('workspace')
  async getWorkspaceBilling(@Request() req: AuthenticatedRequest) {
    const tenantId = await this.resolveTenantId(req);
    if (!tenantId) return null;
    const [subscription, transactions, usage] = await Promise.all([
      this.subscriptionService.getSubscription(tenantId),
      this.paymentsService.getTransactionHistory(tenantId, 0, 20),
      this.usageService.getUsage(tenantId),
    ]);

    return {
      subscription,
      transactions,
      usage,
      billingSettings: null,
    };
  }

  @RequirePagePermission('settings-billing')
  @Get('workspace/usage')
  async getUsage(
    @Request() req: AuthenticatedRequest,
    @Query('periodStart') periodStart?: string,
    @Query('periodEnd') periodEnd?: string,
  ) {
    const ps = periodStart ? new Date(periodStart) : undefined;
    const pe = periodEnd ? new Date(periodEnd) : undefined;
    const tenantId = await this.resolveTenantId(req);
    if (!tenantId) return null;
    return this.usageService.getUsage(tenantId, ps, pe);
  }

  @Get(['workspace/subscription', 'subscriptions/current'])
  async getCurrentSubscription(@Request() req: AuthenticatedRequest) {
    const targetId = await this.resolveTenantId(req);
    if (!targetId) return null;
    return this.subscriptionService.getSubscription(targetId);
  }

  @Post('workspace/subscription/trial')
  @Roles(Role.OWNER)
  async startTrial(
    @Request() req: AuthenticatedRequest,
    @Body() body: StartTrialDto,
  ) {
    return this.subscriptionService.startOwnerTrial(
      req.user.tenantId,
      body.planId,
    );
  }

  @Put('workspace/subscription/downgrade')
  @Roles(Role.OWNER)
  async downgradeSubscription(
    @Request() req: AuthenticatedRequest,
    @Body() dto: DowngradeSubscriptionDto,
  ) {
    return this.subscriptionService.downgradeSubscription(
      req.user.tenantId,
      dto,
    );
  }

  @Get('workspace/subscription/downgrade-preview')
  @Roles(Role.OWNER, Role.ADMIN)
  async getDowngradePreview(
    @Request() req: AuthenticatedRequest,
    @Query('planId') planId: string,
  ) {
    if (!planId) {
      throw new BadRequestException('planId is required');
    }
    return this.subscriptionService.getDowngradePreview(
      req.user.tenantId,
      planId,
    );
  }

  @Post('workspace/subscription/cancel')
  @Roles(Role.OWNER)
  async cancelSubscription(
    @Request() req: AuthenticatedRequest,
    @Body() dto: CancelSubscriptionDto,
  ) {
    return this.subscriptionService.cancelSubscription(req.user.tenantId, dto);
  }

  @Post('workspace/subscription/resume')
  @Roles(Role.OWNER)
  async resumeSubscription(@Request() req: AuthenticatedRequest) {
    return this.subscriptionService.resumeSubscription(req.user.tenantId);
  }

  @RequirePagePermission('settings-billing')
  @Get('workspace/subscription/history')
  async getSubscriptionHistory(
    @Request() req: AuthenticatedRequest,
    @Query('offset') offset?: number,
    @Query('limit') limit?: number,
  ) {
    return this.subscriptionService.getSubscriptionHistory(
      req.user.tenantId,
      offset ?? 0,
      limit ?? 50,
    );
  }

  @Post('workspace/subscription/expire-trial')
  @Roles(Role.OWNER)
  async expireTrial(@Request() req: AuthenticatedRequest) {
    return this.subscriptionService.expireTrial(req.user.tenantId);
  }
}
