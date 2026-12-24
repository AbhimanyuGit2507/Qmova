import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Put,
  UseGuards,
  Request,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { Role } from '@prisma/client';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { TenantGuard } from '../auth/tenant.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { CancellationPolicyService } from './cancellation-policy.service';
import { UpsertCancellationPolicyDto } from './dto/booking-rules.dto';

/** Late-cancel / no-show fee and deposit rules: a business default plus per-service overrides. */
@Controller('cancellation-policies')
@UseGuards(AuthGuard('jwt'), RolesGuard, TenantGuard, PermissionsGuard)
export class CancellationPolicyController {
  constructor(private readonly policies: CancellationPolicyService) {}

  @Get()
  list(@Request() req: AuthenticatedRequest) {
    return this.policies.list(req.user.tenantId);
  }

  /** The policy that actually applies to a service (null when no fees apply). */
  @Get('services/:serviceId/effective')
  async effective(
    @Request() req: AuthenticatedRequest,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
  ) {
    return {
      policy: await this.policies.resolve(req.user.tenantId, serviceId),
    };
  }

  @RequirePagePermission('journeys', 'service-flow', 'settings-operations')
  @Put('default')
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  upsertDefault(
    @Request() req: AuthenticatedRequest,
    @Body() dto: UpsertCancellationPolicyDto,
  ) {
    return this.policies.upsert(req.user.tenantId, null, dto);
  }

  @RequirePagePermission('journeys', 'service-flow', 'settings-operations')
  @Put('services/:serviceId')
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  upsertForService(
    @Request() req: AuthenticatedRequest,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
    @Body() dto: UpsertCancellationPolicyDto,
  ) {
    return this.policies.upsert(req.user.tenantId, serviceId, dto);
  }

  @RequirePagePermission('journeys', 'service-flow', 'settings-operations')
  @Delete('services/:serviceId')
  @HttpCode(204)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  async removeForService(
    @Request() req: AuthenticatedRequest,
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
  ) {
    await this.policies.removeOverride(req.user.tenantId, serviceId);
  }
}
