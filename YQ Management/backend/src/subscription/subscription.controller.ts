import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  UseGuards,
  Query,
  Req,
} from '@nestjs/common';
import { SubscriptionService } from './subscription.service';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import {
  CancelSubscriptionDto,
  DowngradeSubscriptionDto,
  StartTrialDto,
} from './dto/subscription.dto';
import { WorkspaceGuard } from '../auth/workspace.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';

@Controller('billing/subscriptions')
@UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
@Roles(Role.OWNER)
export class SubscriptionController {
  constructor(private readonly subscriptionService: SubscriptionService) {}

  @Get('current')
  @Roles(Role.OWNER, Role.ADMIN, Role.SUPER_ADMIN, Role.MANAGER, Role.STAFF)
  async getCurrent(@Req() req: AuthenticatedRequest) {
    return this.subscriptionService.getSubscription(req.user.tenantId);
  }

  @Post('trial')
  @Roles(Role.OWNER)
  async startTrial(
    @Req() req: AuthenticatedRequest,
    @Body() body: StartTrialDto,
  ) {
    return this.subscriptionService.startOwnerTrial(
      req.user.tenantId,
      body.planId,
    );
  }

  /** Books a cheaper plan for the end of the period already paid for. */
  @Put('downgrade')
  @Roles(Role.OWNER)
  async downgradeSubscription(
    @Req() req: AuthenticatedRequest,
    @Body() dto: DowngradeSubscriptionDto,
  ) {
    return this.subscriptionService.downgradeSubscription(
      req.user.tenantId,
      dto,
    );
  }

  @Post('keep-plan')
  @Roles(Role.OWNER)
  async keepCurrentPlan(@Req() req: AuthenticatedRequest) {
    return this.subscriptionService.keepCurrentPlan(req.user.tenantId);
  }

  @Post('cancel')
  @Roles(Role.OWNER)
  async cancelSubscription(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CancelSubscriptionDto,
  ) {
    return this.subscriptionService.cancelSubscription(req.user.tenantId, dto);
  }

  @Post('resume')
  @Roles(Role.OWNER)
  async resumeSubscription(@Req() req: AuthenticatedRequest) {
    return this.subscriptionService.resumeSubscription(req.user.tenantId);
  }

  @Get('history')
  async getHistory(
    @Req() req: AuthenticatedRequest,
    @Query('offset') offset?: number,
    @Query('limit') limit?: number,
  ) {
    return this.subscriptionService.getSubscriptionHistory(
      req.user.tenantId,
      offset ?? 0,
      limit ?? 50,
    );
  }

  @Post('expire-trial')
  @Roles(Role.OWNER)
  async expireTrial(@Req() req: AuthenticatedRequest) {
    return this.subscriptionService.expireTrial(req.user.tenantId);
  }
}
