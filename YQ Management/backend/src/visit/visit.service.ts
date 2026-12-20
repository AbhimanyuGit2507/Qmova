import {
  getBranchScope,
  assertLocationAllowed,
  type BranchScopedUser,
} from '../membership/branch-scope.util';
import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
  Inject,
  forwardRef,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateVisitDto } from './dto/update-visit.dto';
import { RedisService } from '../redis/redis.service';
import { assertTenantOwns } from '../common/tenant-ownership';
import { VisitNotificationService } from '../communication/visit-notification.service';

import { VisitQueryService } from './visit-query.service';
import { VisitPublicService } from './visit-public.service';
import { VisitClinicalService } from './visit-clinical.service';
import { VisitIntakeService } from './visit-intake.service';
import { VisitLifecycleService } from './visit-lifecycle.service';

@Injectable()
export class VisitService {
  private readonly logger = new Logger(VisitService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    private readonly queryService: VisitQueryService,
    private readonly publicService: VisitPublicService,
    private readonly clinicalService: VisitClinicalService,
    private readonly intakeService: VisitIntakeService,
    private readonly lifecycleService: VisitLifecycleService,
    @Optional()
    @Inject(forwardRef(() => VisitNotificationService))
    private readonly visitNotificationService?: VisitNotificationService,
  ) {}

  async resendVisitNotification(
    visitId: string,
    tenantId: string,
    channel: 'ALL' | 'EMAIL' | 'WHATSAPP' | 'PUSH' = 'ALL',
  ) {
    if (!this.visitNotificationService) {
      throw new BadRequestException('Notification dispatcher unavailable');
    }
    return this.visitNotificationService.resendForVisit(
      visitId,
      tenantId,
      channel,
    );
  }

  async update(id: string, tenantId: string, updateVisitDto: UpdateVisitDto) {
    await this.findOne(id, tenantId);
    await assertTenantOwns(this.prisma, tenantId, {
      staffId: updateVisitDto.assignedStaffId,
      resourceId: updateVisitDto.assignedResourceId,
    });
    return this.prisma.visit.update({ where: { id }, data: updateVisitDto });
  }

  async remove(id: string, tenantId: string) {
    await this.findOne(id, tenantId);
    const records =
      (await this.prisma.clinicalNote.count({ where: { visitId: id } })) +
      (await this.prisma.prescription.count({ where: { visitId: id } }));
    if (records > 0) {
      throw new ConflictException(
        'This visit has clinical notes or prescriptions and cannot be deleted. Cancel it instead.',
      );
    }
    return this.prisma.visit.delete({ where: { id } });
  }

  // --- STATE MACHINE METHODS ---

  /**
   * Operator saves a note on a visit ticket (authenticated, tenant-scoped).
   */
  async updateNotes(visitId: string, tenantId: string, notes: string) {
    const visit = await this.prisma.visit.findFirst({
      where: { id: visitId, tenantId },
    });
    if (!visit) throw new NotFoundException('Visit not found');

    const updated = await this.prisma.visit.update({
      where: { id: visitId },
      data: { notes: notes?.trim() || null },
    });
    // Invalidate queue metrics on update
    this.redisService.client
      .del(`queue_metrics:${updated.queueId}`)
      .catch(() => {});
    return updated;
  }

  async updateTags(id: string, tenantId: string, tags: string[]) {
    const visit = await this.findOne(id, tenantId);

    const updated = await this.prisma.visit.update({
      where: { id },
      data: { tags },
    });

    // Fire outbox event so UI updates instantly over socket
    await this.prisma.outboxEvent.create({
      data: {
        type: 'VISIT_UPDATED',
        payload: {
          visitId: id,
          queueId: visit.queueId,
          tenantId,
          updatedFields: ['tags'],
        },
      },
    });

    this.redisService.client
      .publish('outbox_events', 'WAKE_UP')
      .catch(() => {});
    return updated;
  }

  // ---- Delegates -----------------------------------------------------------
  // Reading, customer-facing and clinical methods live in their own services;
  // these keep the existing VisitService API for controllers and other modules.

  findAll(...args: Parameters<VisitQueryService['findAll']>) {
    return this.queryService.findAll(...args);
  }

  findOne(...args: Parameters<VisitQueryService['findOne']>) {
    return this.queryService.findOne(...args);
  }

  getVisitBill(...args: Parameters<VisitQueryService['getVisitBill']>) {
    return this.queryService.getVisitBill(...args);
  }

  assertVisitInScope(
    ...args: Parameters<VisitQueryService['assertVisitInScope']>
  ) {
    return this.queryService.assertVisitInScope(...args);
  }

  assertAppointmentInScope(
    ...args: Parameters<VisitQueryService['assertAppointmentInScope']>
  ) {
    return this.queryService.assertAppointmentInScope(...args);
  }

  async assertQueueInScope(
    user: BranchScopedUser | null | undefined,
    tenantId: string,
    queueId: string,
  ): Promise<void> {
    if (getBranchScope(user).all) return;
    const queue = await this.prisma.queue.findFirst({
      where: { id: queueId, tenantId },
      select: { locationId: true },
    });
    assertLocationAllowed(user, queue?.locationId);
  }

  validateToken(...args: Parameters<VisitQueryService['validateToken']>) {
    return this.queryService.validateToken(...args);
  }

  findVisitsByPhone(
    ...args: Parameters<VisitPublicService['findVisitsByPhone']>
  ) {
    return this.publicService.findVisitsByPhone(...args);
  }

  findVisitsByContact(
    ...args: Parameters<VisitPublicService['findVisitsByContact']>
  ) {
    return this.publicService.findVisitsByContact(...args);
  }

  findOnePublic(...args: Parameters<VisitPublicService['findOnePublic']>) {
    return this.publicService.findOnePublic(...args);
  }

  findMultiplePublic(
    ...args: Parameters<VisitPublicService['findMultiplePublic']>
  ) {
    return this.publicService.findMultiplePublic(...args);
  }

  cancelPublicVisit(
    ...args: Parameters<VisitPublicService['cancelPublicVisit']>
  ) {
    return this.publicService.cancelPublicVisit(...args);
  }

  rateVisit(...args: Parameters<VisitPublicService['rateVisit']>) {
    return this.publicService.rateVisit(...args);
  }

  confirmPublicVisit(
    ...args: Parameters<VisitPublicService['confirmPublicVisit']>
  ) {
    return this.publicService.confirmPublicVisit(...args);
  }

  getRescheduleAvailableDatesPublic(
    ...args: Parameters<VisitPublicService['getRescheduleAvailableDatesPublic']>
  ) {
    return this.publicService.getRescheduleAvailableDatesPublic(...args);
  }

  getRescheduleSlotsPublic(
    ...args: Parameters<VisitPublicService['getRescheduleSlotsPublic']>
  ) {
    return this.publicService.getRescheduleSlotsPublic(...args);
  }

  reschedulePublicVisit(
    ...args: Parameters<VisitPublicService['reschedulePublicVisit']>
  ) {
    return this.publicService.reschedulePublicVisit(...args);
  }

  markRunningLatePublic(
    ...args: Parameters<VisitPublicService['markRunningLatePublic']>
  ) {
    return this.publicService.markRunningLatePublic(...args);
  }

  convertToBookingPublic(
    ...args: Parameters<VisitPublicService['convertToBookingPublic']>
  ) {
    return this.publicService.convertToBookingPublic(...args);
  }

  recordPortalEvent(
    ...args: Parameters<VisitPublicService['recordPortalEvent']>
  ) {
    return this.publicService.recordPortalEvent(...args);
  }

  getClinicalNote(
    ...args: Parameters<VisitClinicalService['getClinicalNote']>
  ) {
    return this.clinicalService.getClinicalNote(...args);
  }

  saveClinicalNote(
    ...args: Parameters<VisitClinicalService['saveClinicalNote']>
  ) {
    return this.clinicalService.saveClinicalNote(...args);
  }

  getPrescription(
    ...args: Parameters<VisitClinicalService['getPrescription']>
  ) {
    return this.clinicalService.getPrescription(...args);
  }

  savePrescription(
    ...args: Parameters<VisitClinicalService['savePrescription']>
  ) {
    return this.clinicalService.savePrescription(...args);
  }

  sendPrescription(
    ...args: Parameters<VisitClinicalService['sendPrescription']>
  ) {
    return this.clinicalService.sendPrescription(...args);
  }

  create(...args: Parameters<VisitIntakeService['create']>) {
    return this.intakeService.create(...args);
  }

  staffWalkIn(...args: Parameters<VisitIntakeService['staffWalkIn']>) {
    return this.intakeService.staffWalkIn(...args);
  }

  joinQueue(...args: Parameters<VisitIntakeService['joinQueue']>) {
    return this.intakeService.joinQueue(...args);
  }

  joinMultiple(...args: Parameters<VisitIntakeService['joinMultiple']>) {
    return this.intakeService.joinMultiple(...args);
  }

  checkInAppointment(
    ...args: Parameters<VisitIntakeService['checkInAppointment']>
  ) {
    return this.intakeService.checkInAppointment(...args);
  }

  checkIn(...args: Parameters<VisitLifecycleService['checkIn']>) {
    return this.lifecycleService.checkIn(...args);
  }

  startService(...args: Parameters<VisitLifecycleService['startService']>) {
    return this.lifecycleService.startService(...args);
  }

  announceVisit(...args: Parameters<VisitLifecycleService['announceVisit']>) {
    return this.lifecycleService.announceVisit(...args);
  }

  completeService(
    ...args: Parameters<VisitLifecycleService['completeService']>
  ) {
    return this.lifecycleService.completeService(...args);
  }

  advanceTurn(...args: Parameters<VisitLifecycleService['advanceTurn']>) {
    return this.lifecycleService.advanceTurn(...args);
  }

  skipVisit(...args: Parameters<VisitLifecycleService['skipVisit']>) {
    return this.lifecycleService.skipVisit(...args);
  }

  cancelVisit(...args: Parameters<VisitLifecycleService['cancelVisit']>) {
    return this.lifecycleService.cancelVisit(...args);
  }

  markNoShow(...args: Parameters<VisitLifecycleService['markNoShow']>) {
    return this.lifecycleService.markNoShow(...args);
  }

  transferVisit(...args: Parameters<VisitLifecycleService['transferVisit']>) {
    return this.lifecycleService.transferVisit(...args);
  }

  async getVisitRecords(visitId: string, tenantId: string) {
    await this.findOne(visitId, tenantId);
    return this.prisma.visitRecord.findMany({
      where: { visitId, tenantId },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async upsertVisitRecord(
    visitId: string,
    tenantId: string,
    templateKey: string,
    payload: {
      data?: Record<string, unknown>;
      rows?: string[];
      isDraft?: boolean;
    },
    actor: { userId?: string; staffId?: string },
  ) {
    const visit = await this.findOne(visitId, tenantId);
    const cleanKey = String(templateKey || 'general_note').slice(0, 64);
    const dataJson = (
      payload?.data && typeof payload.data === 'object' ? payload.data : {}
    ) as any;
    const rowsJson = Array.isArray(payload?.rows)
      ? payload.rows.map((r) => String(r))
      : undefined;
    return this.prisma.visitRecord.upsert({
      where: {
        visitId_templateKey: { visitId: visit.id, templateKey: cleanKey },
      },
      create: {
        tenantId,
        visitId: visit.id,
        customerId: visit.customerId,
        templateKey: cleanKey,
        data: dataJson,
        rows: rowsJson,
        isDraft: Boolean(payload?.isDraft),
        authorUserId: actor.userId ?? null,
        authorStaffId: actor.staffId ?? null,
      },
      update: {
        data: dataJson,
        ...(rowsJson !== undefined ? { rows: rowsJson } : {}),
        isDraft: Boolean(payload?.isDraft),
        authorUserId: actor.userId ?? null,
        authorStaffId: actor.staffId ?? null,
      },
    });
  }

  async getVisitAttachments(visitId: string, tenantId: string) {
    await this.findOne(visitId, tenantId);
    return this.prisma.visitAttachment.findMany({
      where: { visitId, tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async addVisitAttachment(
    visitId: string,
    tenantId: string,
    payload: {
      url: string;
      kind?: string;
      caption?: string;
      visitStepId?: string;
    },
    actor: { userId?: string; staffId?: string },
  ) {
    const visit = await this.findOne(visitId, tenantId);
    const url = String(payload?.url || '').trim();
    if (!url || !/^(https?:\/\/|\/)/i.test(url)) {
      throw new BadRequestException('Invalid attachment URL');
    }
    const allowedKinds = [
      'PHOTO',
      'PDF',
      'WAIVER',
      'LAB',
      'INSPECTION',
      'BEFORE_AFTER',
    ];
    const kind = allowedKinds.includes(
      String(payload?.kind || '').toUpperCase(),
    )
      ? String(payload.kind).toUpperCase()
      : 'PHOTO';
    return this.prisma.visitAttachment.create({
      data: {
        tenantId,
        locationId: visit.locationId,
        visitId: visit.id,
        visitStepId: payload?.visitStepId ?? null,
        kind,
        url,
        caption: payload?.caption
          ? String(payload.caption).slice(0, 200)
          : null,
        uploadedByUserId: actor.userId ?? null,
        uploadedByStaffId: actor.staffId ?? null,
      },
    });
  }

  async removeVisitAttachment(
    visitId: string,
    attachmentId: string,
    tenantId: string,
  ) {
    const row = await this.prisma.visitAttachment.findFirst({
      where: { id: attachmentId, visitId, tenantId },
    });
    if (!row) throw new NotFoundException('Attachment not found');
    await this.prisma.visitAttachment.delete({ where: { id: row.id } });
    return { deleted: true, id: row.id };
  }
}
