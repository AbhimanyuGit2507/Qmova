import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Req,
  Query,
  UseGuards,
} from '@nestjs/common';
import { VisitService } from './visit.service';
import { CreateVisitDto } from './dto/create-visit.dto';
import { UpdateVisitDto } from './dto/update-visit.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import { BranchScopeGuard } from '../membership/branch-scope.guard';
import { BranchScoped } from '../membership/branch-scope.decorator';
import type { AuthenticatedRequest } from '../auth/types/auth.types';

@UseGuards(JwtAuthGuard, RolesGuard, BranchScopeGuard)
@Controller('visits')
export class VisitController {
  constructor(private readonly visitService: VisitService) {}

  @Post()
  @BranchScoped()
  create(
    @Req() req: AuthenticatedRequest,
    @Body() createVisitDto: CreateVisitDto,
  ) {
    // Override tenantId with the authenticated user's tenantId for security
    createVisitDto.tenantId = req.user.tenantId;
    return this.visitService.create(createVisitDto);
  }

  @Get()
  @BranchScoped()
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query('scope') scope?: 'today' | 'history' | 'analytics' | 'records',
    @Query('locationId') locationId?: string,
    @Query('queueId') queueId?: string,
    @Query('tz') tz?: string,
    @Query('timeframe') timeframe?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('serviceId') serviceId?: string,
    @Query('search') search?: string,
    @Query('rating') rating?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: string,
    @Query('staffId') staffId?: string,
  ) {
    return this.visitService.findAll(
      req.user,
      scope,
      locationId,
      queueId,
      tz,
      timeframe,
      startDate,
      endDate,
      serviceId,
      page,
      limit,
      search,
      rating,
      status,
      staffId,
    );
  }

  @Get(':id')
  findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.visitService.findOne(id, req.user.tenantId);
  }

  @Patch(':id')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() updateVisitDto: UpdateVisitDto,
  ) {
    return this.visitService.update(id, req.user.tenantId, updateVisitDto);
  }

  @Delete(':id')
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  remove(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.visitService.remove(id, req.user.tenantId);
  }

  @Post(':id/checkin')
  checkIn(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.visitService.checkIn(id, req.user.tenantId);
  }

  @Post(':id/start')
  startService(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.visitService.startService(
      id,
      req.user.tenantId,
      req.user.userId,
    );
  }

  @Post(':id/announce')
  announceVisit(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.visitService.announceVisit(id, req.user.tenantId);
  }

  @Post(':id/resend-notification')
  resendNotification(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { channel?: 'ALL' | 'EMAIL' | 'WHATSAPP' | 'PUSH' } = {},
  ) {
    return this.visitService.resendVisitNotification(
      id,
      req.user.tenantId,
      body?.channel || 'ALL',
    );
  }

  @Post(':id/complete')
  completeService(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { allowUnpaid?: boolean; forceComplete?: boolean } = {},
  ) {
    return this.visitService.completeService(
      id,
      req.user.tenantId,
      req.user.userId,
      {
        allowUnpaid: !!body?.allowUnpaid,
        forceComplete: body?.forceComplete ?? true,
      },
    );
  }

  @Get(':id/bill')
  getBill(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.visitService.getVisitBill(id, req.user.tenantId);
  }

  @Post(':id/cancel')
  cancelVisit(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body()
    body: {
      cancelledBy?: string;
      cancelReason?: string;
      reasonCategory?: string;
      notes?: string;
      refundApplicable?: boolean;
      customMessage?: string;
    } = {},
  ) {
    return this.visitService.cancelVisit(
      id,
      req.user.tenantId,
      req.user.userId,
      body.cancelledBy || 'MANAGER',
      body.cancelReason || body.notes,
      {
        reasonCategory: body.reasonCategory,
        notes: body.notes,
        refundApplicable: body.refundApplicable,
        customMessage: body.customMessage,
      },
    );
  }

  @Post(':id/no-show')
  markNoShow(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { reason?: string } = {},
  ) {
    return this.visitService.markNoShow(
      id,
      req.user.tenantId,
      req.user.userId,
      body.reason,
    );
  }
  @Post('validate')
  async validateToken(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      tokenId: string;
      locationId?: string;
      allowEarlyCheckIn?: boolean;
    },
  ) {
    return this.visitService.validateToken(
      body.tokenId,
      req.user.tenantId,
      body.locationId,
      { allowEarlyCheckIn: body.allowEarlyCheckIn },
    );
  }

  @Post(':id/transfer')
  async transferVisit(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { nextQueueId: string },
  ) {
    return this.visitService.transferVisit(
      id,
      body.nextQueueId,
      req.user.tenantId,
      req.user.userId,
    );
  }

  /**
   * AUTHENTICATED — operator-only.
   * Saves operator notes on a visit ticket.
   */
  @Patch(':id/notes')
  updateNotes(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { notes: string },
  ) {
    return this.visitService.updateNotes(id, req.user.tenantId, body.notes);
  }

  @Patch(':id/tags')
  updateTags(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { tags: string[] },
  ) {
    return this.visitService.updateTags(id, req.user.tenantId, body.tags);
  }

  /**
   * Staff Walk-in — routes through joinQueue so flow steps are always instantiated.
   * Accepts richer payload (notes, priority, accompanyingGuests, age, email, queueId).
   */
  @Post('staff-walkin')
  async staffWalkIn(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      customerName: string;
      phone?: string;
      email?: string;
      age?: number;
      gender?: string;
      locationId: string;
      serviceId: string;
      queueId?: string;
      accompanyingGuests?: number;
      notes?: string;
      priority?: number;
      metadata?: Record<string, any>;
    },
  ) {
    return this.visitService.staffWalkIn(
      req.user.tenantId,
      req.user.userId,
      body,
    );
  }

  @Get(':id/clinical-note')
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.STAFF)
  getClinicalNote(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.visitService.getClinicalNote(id, req.user.tenantId);
  }

  @Post(':id/clinical-note')
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.STAFF)
  createClinicalNote(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.visitService.saveClinicalNote(
      id,
      req.user.tenantId,
      body,
      req.user.userId,
    );
  }

  @Patch(':id/clinical-note')
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.STAFF)
  updateClinicalNote(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.visitService.saveClinicalNote(
      id,
      req.user.tenantId,
      body,
      req.user.userId,
    );
  }

  @Get(':id/prescription')
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.STAFF)
  getPrescription(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.visitService.getPrescription(id, req.user.tenantId);
  }

  @Post(':id/prescription')
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.STAFF)
  createPrescription(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.visitService.savePrescription(
      id,
      req.user.tenantId,
      body,
      req.user.userId,
    );
  }

  @Patch(':id/prescription')
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.STAFF)
  updatePrescription(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    return this.visitService.savePrescription(
      id,
      req.user.tenantId,
      body,
      req.user.userId,
    );
  }
}
