import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { IsEnum, IsOptional } from 'class-validator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TenantGuard } from '../auth/tenant.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { AppointmentSeriesService } from './appointment-series.service';
import {
  CancelOneDto,
  CancelSeriesRestDto,
  CreateSeriesDto,
  PreviewSeriesDto,
} from './dto/booking-rules.dto';
import { BranchRecord } from '../membership/branch-scope.decorator';

class ListSeriesQueryDto {
  @IsOptional()
  @IsEnum(['ACTIVE', 'CANCELLED'])
  status?: 'ACTIVE' | 'CANCELLED';
}

const actor = (req: AuthenticatedRequest) =>
  req.user.userId ?? req.user.sub ?? null;

/** Recurring appointments (daily / weekly / monthly) booked through the normal slot checks. */
@Controller('appointment-series')
@UseGuards(AuthGuard('jwt'), RolesGuard, TenantGuard, PermissionsGuard)
@RequirePagePermission('appointments', 'service-desk')
@BranchRecord('series')
export class AppointmentSeriesController {
  constructor(private readonly series: AppointmentSeriesService) {}

  /** Dates a series would produce and which of them look taken. Writes nothing. */
  @Post('preview')
  preview(@Request() req: AuthenticatedRequest, @Body() dto: PreviewSeriesDto) {
    return this.series.preview(req.user.tenantId, dto);
  }

  @Post()
  create(@Request() req: AuthenticatedRequest, @Body() dto: CreateSeriesDto) {
    return this.series.create(req.user.tenantId, actor(req), dto);
  }

  @Get()
  list(
    @Request() req: AuthenticatedRequest,
    @Query() query: ListSeriesQueryDto,
  ) {
    return this.series.list(req.user, query.status);
  }

  @Get(':id')
  get(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.series.get(req.user.tenantId, id);
  }

  /** Cancel this and every upcoming appointment in the series. */
  @Post(':id/cancel')
  cancelRest(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelSeriesRestDto,
  ) {
    return this.series.cancelRest(req.user.tenantId, id, dto);
  }

  /** Cancel one appointment of the series; the others stay. */
  @Post(':id/appointments/:appointmentId/cancel')
  cancelOne(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('appointmentId', ParseUUIDPipe) appointmentId: string,
    @Body() dto: CancelOneDto,
  ) {
    return this.series.cancelOne(
      req.user.tenantId,
      id,
      appointmentId,
      dto.reason,
    );
  }
}
