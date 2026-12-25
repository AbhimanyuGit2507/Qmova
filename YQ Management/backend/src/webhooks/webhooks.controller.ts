import {
  Controller,
  Patch,
  Post,
  Get,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
  Optional,
} from '@nestjs/common';
import {
  CreateWebhookEndpointDto,
  UpdateWebhookEndpointDto,
} from './dto/webhook-endpoint.dto';
import { WebhooksService } from './webhooks.service';
import { SubscriptionService } from '../subscription/subscription.service';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import { WorkspaceGuard } from '../auth/workspace.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';

@Controller('webhooks')
@UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
@Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
export class WebhooksController {
  constructor(
    private readonly webhooksService: WebhooksService,
    @Optional() private readonly subscriptionService?: SubscriptionService,
  ) {}

  @Post()
  async createWebhook(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateWebhookEndpointDto,
  ) {
    if (this.subscriptionService) {
      await this.subscriptionService.requireFeature(
        req.user.tenantId,
        'crmWebhooks',
        'Sending updates to other software',
      );
    }
    return this.webhooksService.createWebhook(req.user.tenantId, body);
  }

  @Get()
  async getWebhooks(@Req() req: AuthenticatedRequest) {
    return this.webhooksService.getWebhooks(req.user.tenantId);
  }

  /** Log of the last calls to this address: answers and errors, no content. */
  @Get(':id/deliveries')
  async listDeliveries(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('limit') limit?: string,
  ) {
    return this.webhooksService.listDeliveries(
      id,
      req.user.tenantId,
      Number(limit),
    );
  }

  @Patch(':id')
  async setActive(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: UpdateWebhookEndpointDto,
  ) {
    return this.webhooksService.setActive(id, req.user.tenantId, body.active);
  }

  @Post(':id/rotate-secret')
  async rotateSecret(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.webhooksService.rotateSecret(id, req.user.tenantId);
  }

  @Delete(':id')
  async deleteWebhook(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.webhooksService.deleteWebhook(id, req.user.tenantId);
  }
}
