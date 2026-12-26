import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Req,
  UseGuards,
  Query,
} from '@nestjs/common';
import { AppointmentService } from './appointment.service';
import { CreateAppointmentDto } from './dto/create-appointment.dto';
import { UpdateAppointmentDto } from './dto/update-appointment.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Role } from '@prisma/client';
import { BranchScopeGuard } from '../membership/branch-scope.guard';
import {
  BranchRecord,
  BranchScoped,
} from '../membership/branch-scope.decorator';
import type { AuthenticatedRequest } from '../auth/types/auth.types';

@UseGuards(JwtAuthGuard, BranchScopeGuard, RolesGuard, PermissionsGuard)
@Controller('appointments')
@BranchRecord('appointment')
export class AppointmentController {
  constructor(private readonly appointmentService: AppointmentService) {}

  @RequirePagePermission('appointments', 'service-desk')
  @Post()
  @BranchScoped()
  create(
    @Req() req: AuthenticatedRequest,
    @Body() createAppointmentDto: CreateAppointmentDto,
  ) {
    createAppointmentDto.tenantId = req.user.tenantId;
    return this.appointmentService.create(createAppointmentDto);
  }

  @Get('schedule-view')
  @BranchScoped()
  getScheduleView(
    @Req() req: AuthenticatedRequest,
    @Query('date') date?: string,
    @Query('start') start?: string,
    @Query('end') end?: string,
    @Query('locationId') locationId?: string,
  ) {
    const targetDate = date || new Date().toISOString().split('T')[0];
    return this.appointmentService.getScheduleView(
      req.user,
      targetDate,
      start,
      end,
      locationId,
    );
  }

  @Get()
  @BranchScoped()
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query('status') status?: string,
    @Query('locationId') locationId?: string,
    @Query('staffId') staffId?: string,
  ) {
    return this.appointmentService.findAll(
      req.user,
      status,
      locationId,
      staffId,
    );
  }

  @Get(':id')
  findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.appointmentService.findOne(id, req.user.tenantId);
  }

  @RequirePagePermission('appointments', 'service-desk')
  @Patch(':id')
  @BranchScoped()
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() updateAppointmentDto: UpdateAppointmentDto,
  ) {
    return this.appointmentService.update(
      id,
      req.user.tenantId,
      updateAppointmentDto,
    );
  }

  @Delete(':id')
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  remove(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.appointmentService.remove(id, req.user.tenantId);
  }

  /** The desk may clear time it blocked itself; never a booking. */
  @RequirePagePermission('appointments', 'service-desk')
  @Delete(':id/blocked-time')
  removeBlockedTime(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.appointmentService.removeBlockedTime(id, req.user);
  }
}
