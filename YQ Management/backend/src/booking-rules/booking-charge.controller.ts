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
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { Role } from '@prisma/client';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { TenantGuard } from '../auth/tenant.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { BookingChargeService } from './booking-charge.service';
import {
  ChargeNoteDto,
  ChargeReasonDto,
  CollectChargeDto,
  CreateChargeDto,
  ListChargesQueryDto,
} from './dto/booking-rules.dto';
import { BranchRecord } from '../membership/branch-scope.decorator';

const actor = (req: AuthenticatedRequest) =>
  req.user.userId ?? req.user.sub ?? null;

/**
 * Ledger of deposits, late-cancel and no-show fees. Recording or collecting
 * a charge here only updates the ledger; it never charges a card.
 */
@Controller('booking-charges')
@UseGuards(AuthGuard('jwt'), RolesGuard, TenantGuard, PermissionsGuard)
@RequirePagePermission(
  'payments:record',
  'appointments',
  'service-desk',
  'people',
)
@BranchRecord('bookingCharge')
export class BookingChargeController {
  constructor(private readonly charges: BookingChargeService) {}

  @Get()
  list(
    @Request() req: AuthenticatedRequest,
    @Query() query: ListChargesQueryDto,
  ) {
    return this.charges.list(req.user, query);
  }

  @Get(':id')
  get(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.charges.get(req.user.tenantId, id);
  }

  @Post()
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  create(@Request() req: AuthenticatedRequest, @Body() dto: CreateChargeDto) {
    return this.charges.create(req.user.tenantId, actor(req), dto);
  }

  /** Ask for the deposit configured for the appointment's service. */
  @Post('appointments/:appointmentId/deposit')
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  requestDeposit(
    @Request() req: AuthenticatedRequest,
    @Param('appointmentId', ParseUUIDPipe) appointmentId: string,
  ) {
    return this.charges.requestDeposit(
      req.user.tenantId,
      actor(req),
      appointmentId,
    );
  }

  @RequirePagePermission('payments:record')
  @Post(':id/collect')
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  collect(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CollectChargeDto,
  ) {
    return this.charges.collect(req.user.tenantId, id, actor(req), dto);
  }

  @RequirePagePermission('payments:record')
  @Post(':id/waive')
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  waive(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChargeReasonDto,
  ) {
    return this.charges.waive(req.user.tenantId, id, actor(req), dto.reason);
  }

  @RequirePagePermission('payments:record')
  @Post(':id/refund')
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  refund(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChargeReasonDto,
  ) {
    return this.charges.refund(req.user.tenantId, id, actor(req), dto.reason);
  }

  @RequirePagePermission('payments:record')
  @Post(':id/fail')
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  fail(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChargeNoteDto,
  ) {
    return this.charges.markFailed(req.user.tenantId, id, actor(req), dto.note);
  }

  @RequirePagePermission('payments:record')
  @Post(':id/reopen')
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  reopen(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChargeNoteDto,
  ) {
    return this.charges.reopen(req.user.tenantId, id, actor(req), dto.note);
  }
}
