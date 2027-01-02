import { mayWaivePayment } from './payment-gate';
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
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { VisitService } from './visit.service';
import { CreateVisitDto } from './dto/create-visit.dto';
import { UpdateVisitDto } from './dto/update-visit.dto';
import { StaffWalkInDto } from './dto/staff-walkin.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import { BranchScopeGuard } from '../membership/branch-scope.guard';
import {
  BranchRecord,
  BranchScoped,
} from '../membership/branch-scope.decorator';
import { hasClinicalAccess } from '../auth/clinical-access.util';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { actorOf } from './clinical-actor.util';
import { CheckedBody } from '../common/checked-body';
import {
  ClinicalNoteDto,
  PrescriptionDto,
  SendPrescriptionDto,
  VisitRecordDto,
} from './dto/clinical.dto';
import {
  AddAttachmentDto,
  CancelVisitDto,
  CompleteVisitDto,
  NoShowDto,
  ResendNotificationDto,
  TransferVisitDto,
  ValidateTicketDto,
  VisitNotesDto,
  VisitTagsDto,
} from './dto/visit-actions.dto';

/** Desk tokens store staff.id in req.user.userId — never pass that into User.id FK columns. */
const realUserId = (user: AuthenticatedRequest['user']): string | undefined =>
  user && !(user as { isDeskToken?: boolean }).isDeskToken
    ? user.userId
    : undefined;

@UseGuards(JwtAuthGuard, RolesGuard, BranchScopeGuard)
@Controller('visits')
@BranchRecord('visit')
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
    @Query('department') department?: string,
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
      department,
    );
  }

  @Get(':id')
  async findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.findWithLine(id, req.user.tenantId);
  }

  @Patch(':id')
  async update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() updateVisitDto: UpdateVisitDto,
  ) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.update(id, req.user.tenantId, updateVisitDto);
  }

  @Delete(':id')
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  async remove(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.remove(id, req.user.tenantId);
  }

  @Post(':id/checkin')
  async checkIn(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.checkIn(id, req.user.tenantId);
  }

  @Post('appointments/:appointmentId/checkin')
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  async checkInAppointment(
    @Req() req: AuthenticatedRequest,
    @Param('appointmentId') appointmentId: string,
  ) {
    await this.visitService.assertAppointmentInScope(
      req.user,
      req.user.tenantId,
      appointmentId,
    );
    return this.visitService.checkInAppointment(
      appointmentId,
      req.user.tenantId,
    );
  }

  @Post(':id/start')
  async startService(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.startService(
      id,
      req.user.tenantId,
      realUserId(req.user),
    );
  }

  @Post(':id/skip')
  async skipVisit(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.skipVisit(id, req.user.tenantId);
  }

  @Post(':id/announce')
  async announceVisit(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.announceVisit(
      id,
      req.user.tenantId,
      req.user.userId,
    );
  }

  @Post(':id/resend-notification')
  async resendNotification(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @CheckedBody(ResendNotificationDto) body: ResendNotificationDto,
  ) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.resendVisitNotification(
      id,
      req.user.tenantId,
      body?.channel || 'ALL',
    );
  }

  @Post(':id/complete')
  async completeService(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @CheckedBody(CompleteVisitDto) body: CompleteVisitDto,
  ) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.completeService(
      id,
      req.user.tenantId,
      req.user.userId,
      {
        allowUnpaid: !!body?.allowUnpaid && mayWaivePayment(req.user),
        forceComplete: body?.forceComplete ?? true,
        sendToPay: !!body?.sendToPay,
      },
    );
  }

  @Get(':id/bill')
  async getBill(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.getVisitBill(id, req.user.tenantId);
  }

  @Post(':id/cancel')
  async cancelVisit(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @CheckedBody(CancelVisitDto) body: CancelVisitDto,
  ) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.cancelVisit(
      id,
      req.user.tenantId,
      realUserId(req.user),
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
  async markNoShow(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @CheckedBody(NoShowDto) body: NoShowDto,
  ) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.markNoShow(
      id,
      req.user.tenantId,
      realUserId(req.user),
      body.reason,
    );
  }
  @Post('validate')
  async validateToken(
    @Req() req: AuthenticatedRequest,
    @CheckedBody(ValidateTicketDto) body: ValidateTicketDto,
  ) {
    return this.visitService.validateToken(
      body.tokenId,
      req.user.tenantId,
      body.locationId,
      { allowEarlyCheckIn: body.allowEarlyCheckIn },
      req.user,
    );
  }

  @Post(':id/transfer')
  async transferVisit(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @CheckedBody(TransferVisitDto) body: TransferVisitDto,
  ) {
    if (!body.nextQueueId) throw new BadRequestException('Choose a line.');
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    await this.visitService.assertQueueInScope(
      req.user,
      req.user.tenantId,
      body.nextQueueId,
    );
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
  async updateNotes(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @CheckedBody(VisitNotesDto) body: VisitNotesDto,
  ) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.updateNotes(id, req.user.tenantId, body.notes);
  }

  @Patch(':id/tags')
  async updateTags(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @CheckedBody(VisitTagsDto) body: VisitTagsDto,
  ) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.updateTags(id, req.user.tenantId, body.tags);
  }

  /**
   * Staff Walk-in — routes through joinQueue so flow steps are always instantiated.
   * Accepts richer payload (notes, priority, accompanyingGuests, age, email, queueId).
   */
  @Post('staff-walkin')
  @BranchScoped()
  async staffWalkIn(
    @Req() req: AuthenticatedRequest,
    @Body() body: StaffWalkInDto,
  ) {
    return this.visitService.staffWalkIn(
      req.user.tenantId,
      req.user.userId,
      body,
    );
  }

  @Get(':id/clinical-note')
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  async getClinicalNote(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    if (!hasClinicalAccess(req.user, 'read')) {
      throw new ForbiddenException('Clinical access required');
    }
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.getClinicalNote(
      id,
      req.user.tenantId,
      actorOf(req.user),
    );
  }

  @Post(':id/clinical-note')
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  async createClinicalNote(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @CheckedBody(ClinicalNoteDto) body: ClinicalNoteDto,
  ) {
    if (!hasClinicalAccess(req.user, 'write')) {
      throw new ForbiddenException('Clinical write access required');
    }
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.saveClinicalNote(
      id,
      req.user.tenantId,
      body,
      actorOf(req.user),
    );
  }

  @Patch(':id/clinical-note')
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  async updateClinicalNote(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @CheckedBody(ClinicalNoteDto) body: ClinicalNoteDto,
  ) {
    if (!hasClinicalAccess(req.user, 'write')) {
      throw new ForbiddenException('Clinical write access required');
    }
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.saveClinicalNote(
      id,
      req.user.tenantId,
      body,
      actorOf(req.user),
    );
  }

  @Get(':id/prescription')
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  async getPrescription(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    if (!hasClinicalAccess(req.user, 'read')) {
      throw new ForbiddenException('Clinical access required');
    }
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.getPrescription(
      id,
      req.user.tenantId,
      actorOf(req.user),
    );
  }

  @Post(':id/prescription')
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  async createPrescription(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @CheckedBody(PrescriptionDto) body: PrescriptionDto,
  ) {
    if (!hasClinicalAccess(req.user, 'write')) {
      throw new ForbiddenException('Clinical write access required');
    }
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.savePrescription(
      id,
      req.user.tenantId,
      body,
      actorOf(req.user),
    );
  }

  @Patch(':id/prescription')
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  async updatePrescription(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @CheckedBody(PrescriptionDto) body: PrescriptionDto,
  ) {
    if (!hasClinicalAccess(req.user, 'write')) {
      throw new ForbiddenException('Clinical write access required');
    }
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.savePrescription(
      id,
      req.user.tenantId,
      body,
      actorOf(req.user),
    );
  }

  @Post(':id/prescription/send')
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  async sendPrescription(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @CheckedBody(SendPrescriptionDto) body: SendPrescriptionDto,
  ) {
    if (!hasClinicalAccess(req.user, 'write')) {
      throw new ForbiddenException('Clinical write access required');
    }
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.sendPrescription(
      id,
      req.user.tenantId,
      body?.consentConfirmed === true,
      actorOf(req.user),
    );
  }

  @Get(':id/records')
  async getVisitRecords(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.getVisitRecords(
      id,
      req.user.tenantId,
      hasClinicalAccess(req.user, 'read'),
      actorOf(req.user),
    );
  }

  @Post(':id/records/:templateKey')
  async saveVisitRecord(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('templateKey') templateKey: string,
    @CheckedBody(VisitRecordDto) body: VisitRecordDto,
  ) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.upsertVisitRecord(
      id,
      req.user.tenantId,
      templateKey,
      body,
      hasClinicalAccess(req.user, 'write'),
      actorOf(req.user),
    );
  }

  @Get(':id/attachments')
  async getVisitAttachments(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.getVisitAttachments(
      id,
      req.user.tenantId,
      hasClinicalAccess(req.user, 'read'),
      actorOf(req.user),
    );
  }

  @Post(':id/attachments')
  async addVisitAttachment(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @CheckedBody(AddAttachmentDto) body: AddAttachmentDto,
  ) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.addVisitAttachment(
      id,
      req.user.tenantId,
      body,
      actorOf(req.user),
    );
  }

  @Delete(':id/attachments/:attachmentId')
  async removeVisitAttachment(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
  ) {
    await this.visitService.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.visitService.removeVisitAttachment(
      id,
      attachmentId,
      req.user.tenantId,
      hasClinicalAccess(req.user, 'write'),
      actorOf(req.user),
    );
  }
}
