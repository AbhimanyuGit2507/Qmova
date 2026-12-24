import {
  Body,
  Controller,
  Delete,
  Get,
  Optional,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { SubscriptionService } from '../subscription/subscription.service';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@prisma/client';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TenantGuard } from '../auth/tenant.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { API_KEY_SCOPES } from './api-key-scopes';
import { ApiKeyService } from './api-key.service';
import { CreateApiKeyDto } from './dto/public-api.dto';

/** Where owners and admins manage the keys their integrations use. */
@Controller('developer/api-keys')
@UseGuards(AuthGuard('jwt'), RolesGuard, TenantGuard)
@Roles(Role.OWNER, Role.ADMIN)
export class DeveloperController {
  constructor(
    private readonly apiKeys: ApiKeyService,
    @Optional() private readonly subscriptionService?: SubscriptionService,
  ) {}

  @Get()
  async list(@Req() req: AuthenticatedRequest) {
    return {
      keys: await this.apiKeys.list(req.user.tenantId),
      scopes: API_KEY_SCOPES,
    };
  }

  @Post()
  async create(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateApiKeyDto,
  ) {
    if (this.subscriptionService) {
      await this.subscriptionService.requireFeature(
        req.user.tenantId,
        'apiAccess',
        'Developer API Access',
      );
    }
    return this.apiKeys.create(
      req.user.tenantId,
      req.user.userId ?? req.user.sub,
      body,
    );
  }

  @Delete(':id')
  revoke(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.apiKeys.revoke(req.user.tenantId, id);
  }
}
