import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Req,
  Query,
} from '@nestjs/common';
import {
  CreateStaffDto,
  StaffServicesDto,
  StaffStatusDto,
} from './dto/create-staff.dto';
import { StaffHoursDto } from './dto/staff-hours.dto';
import { UpdateStaffDto } from './dto/update-staff.dto';
import { StaffService } from './staff.service';
import { AuthGuard } from '@nestjs/passport';
import { Throttle } from '@nestjs/throttler';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { BranchRecord } from '../membership/branch-scope.decorator';

@Controller('staff')
@BranchRecord('staff')
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  /**
   * Public endpoint: get available providers for a service on a given date.
   * Used by the booking page — no auth required.
   */
  @Get('available')
  findAvailable(
    @Query('tenantId') tenantId: string,
    @Query('serviceId') serviceId: string,
    @Query('date') date: string,
  ) {
    return this.staffService.findAvailableForService(tenantId, serviceId, date);
  }

  /**
   * Public endpoint: resolve a desk token to staff + tenant context.
   * Used by the /staff-desk/[token] kiosk page — no auth required.
   */
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Get('desk-token/:token')
  findByDeskToken(@Param('token') token: string) {
    return this.staffService.findByDeskToken(token);
  }

  @RequirePagePermission('settings-team', 'settings-staff-view')
  @Post()
  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  create(@Req() req: AuthenticatedRequest, @Body() body: CreateStaffDto) {
    return this.staffService.create(req.user.tenantId, body, req.user);
  }

  @Get()
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query('locationId') locationId?: string,
  ) {
    return this.staffService.findAll(req.user.tenantId, locationId, req.user);
  }

  @Get(':id')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.staffService.findOne(id, req.user.tenantId);
  }

  @Patch('me/status')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF, Role.SUPER_ADMIN)
  updateMyStatus(
    @Req() req: AuthenticatedRequest,
    @Body() body: StaffStatusDto,
  ) {
    return this.staffService.updateOwnStatus(
      req.user.tenantId,
      {
        staffId: (req.user as { staffId?: string }).staffId,
        userId: (req.user as { isDeskToken?: boolean }).isDeskToken
          ? undefined
          : req.user.userId,
      },
      body,
    );
  }

  @RequirePagePermission('settings-team', 'settings-staff-view')
  @Patch(':id')
  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: UpdateStaffDto,
  ) {
    return this.staffService.update(id, req.user.tenantId, body, req.user);
  }

  @RequirePagePermission('settings-team', 'settings-staff-view')
  @Patch(':id/schedule')
  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  updateSchedule(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: StaffHoursDto,
  ) {
    return this.staffService.updateSchedule(
      id,
      req.user.tenantId,
      body.weeklySchedule,
      body.exceptionDates,
    );
  }

  @RequirePagePermission('settings-team', 'settings-staff-view')
  @Patch(':id/services')
  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  updateServices(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: StaffServicesDto,
  ) {
    return this.staffService.updateServices(
      id,
      req.user.tenantId,
      body.serviceIds ?? [],
    );
  }

  /**
   * Generate (or return existing) desk token for a staff member.
   * The token creates a unique shareable kiosk URL for that staff member.
   */
  @RequirePagePermission('settings-team', 'settings-staff-view')
  @Post(':id/desk-token')
  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  generateDeskToken(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.staffService.generateDeskToken(id, req.user.tenantId, req.user);
  }

  /**
   * Revoke a staff member's desk token (e.g. if the link is compromised).
   */
  @RequirePagePermission('settings-team', 'settings-staff-view')
  @Delete(':id/desk-token')
  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  revokeDeskToken(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.staffService.revokeDeskToken(id, req.user.tenantId);
  }

  @Delete(':id')
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  remove(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.staffService.remove(id, req.user.tenantId, req.user);
  }
}
