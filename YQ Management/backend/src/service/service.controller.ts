import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Req,
  Res,
  UseGuards,
  Query,
  BadRequestException,
} from '@nestjs/common';
import { ServiceService } from './service.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { CreateServiceDto, UpdateServiceDto } from './dto/service.dto';
import { Role } from '@prisma/client';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { BranchRecord } from '../membership/branch-scope.decorator';
import { branchToSave } from '../membership/branch-scope.util';

@Controller('service')
@BranchRecord('service')
export class ServiceController {
  constructor(private readonly serviceService: ServiceService) {}

  // Public endpoint for customer portal - no auth required
  @Get('public/tenant/:tenantId')
  async getPublicServicesForTenant(@Param('tenantId') tenantId: string) {
    return this.serviceService.findAllPublic(tenantId);
  }

  // Public endpoint to get available slots for appointments
  @Get(':id/slots')
  async getAvailableSlots(
    @Param('id') id: string,
    @Query('date') date: string,
    @Query('staffId') staffId?: string,
    @Query('providerId') providerId?: string,
  ) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) {
      throw new BadRequestException('Choose a date.');
    }
    return this.serviceService.getAvailableSlots(
      id,
      date,
      staffId || providerId || undefined,
    );
  }

  // Public endpoint to get available dates for a month
  @Get(':id/available-dates')
  async getAvailableDates(
    @Param('id') id: string,
    @Query('month') month: string,
    @Query('year') year: string,
    @Query('staffId') staffId?: string,
    @Query('providerId') providerId?: string,
  ) {
    if (!(+month >= 1 && +month <= 12) || !(+year > 2000 && +year < 3000)) {
      throw new BadRequestException('Choose a month.');
    }
    return this.serviceService.getAvailableDates(
      id,
      parseInt(month),
      parseInt(year),
      staffId || providerId || undefined,
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Post()
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  create(@Req() req: AuthenticatedRequest, @Body() body: CreateServiceDto) {
    return this.serviceService.create(req.user.tenantId, body);
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Get()
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query('locationId') locationId?: string,
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.serviceService.findAll(
      req.user.tenantId,
      locationId,
      req.user,
      includeArchived === 'true',
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Get(':id/deletion-impact')
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  getDeletionImpact(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.serviceService.getDeletionImpact(id, req.user.tenantId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Get(':id/export')
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  async exportServiceData(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Res() res: any,
  ) {
    const { filename, buffer } = await this.serviceService.exportServiceDataZip(
      id,
      req.user.tenantId,
    );

    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    });
    return res.end(buffer);
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Get(':id')
  findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.serviceService.findOne(id, req.user.tenantId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Patch(':id')
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePagePermission('settings-operations')
  async update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: UpdateServiceDto,
  ) {
    await this.serviceService.assertMayChange(req.user, id);
    if (body.locationId !== undefined)
      body.locationId = branchToSave(req.user, body.locationId);
    return this.serviceService.update(id, req.user.tenantId, body);
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Delete(':id')
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  remove(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('strategy') strategy?: string,
    @Query('reassignToId') reassignToId?: string,
    @Query('keepHistory') keepHistory?: string,
  ) {
    return this.serviceService.remove(
      id,
      req.user.tenantId,
      strategy,
      reassignToId,
      keepHistory === 'true',
    );
  }
}
