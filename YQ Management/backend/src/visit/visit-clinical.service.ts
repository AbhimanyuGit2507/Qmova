import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { decryptFields, encryptFields } from '../crypto/field-crypto';
import type { EmailProvider } from '../communication/interfaces/email.provider';
import { WhatsappService } from '../whatsapp/whatsapp.service';

import { VisitQueryService } from './visit-query.service';
import {
  Actor,
  ClinicalNoteInput,
  EMPTY_PROFILE,
  MedicalProfileInput,
  PrescriptionInput,
  VisitRecordInput,
  assertUnchanged,
  cleanProfile,
  isClinicalTemplate,
  isHealthcareBusiness,
  lockRecord,
  readProfile,
} from './clinical-record.util';

const escapeHtml = (str: string) =>
  str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Clinical notes and prescriptions attached to a visit.
 *
 * Free-text clinical fields (symptoms, diagnosis, plan, prescription notes
 * and medications) are encrypted at rest with the field cipher. They are
 * never filtered or searched on, so encrypting them does not affect queries.
 * Callers always receive decrypted records.
 */
@Injectable()
export class VisitClinicalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly queryService: VisitQueryService,
    @Optional()
    @Inject('EmailProvider')
    private readonly emailProvider?: EmailProvider,
    @Optional()
    @Inject(forwardRef(() => WhatsappService))
    private readonly whatsappService?: WhatsappService,
  ) {}

  async getClinicalNote(visitId: string, tenantId: string, actor?: Actor) {
    const note = await this.prisma.clinicalNote.findFirst({
      where: { visitId, tenantId },
      orderBy: { createdAt: 'desc' },
    });
    if (note) await this.logAccess('VIEW', 'CLINICAL_NOTE', note, actor);
    return decryptFields('ClinicalNote', note);
  }

  async saveClinicalNote(
    visitId: string,
    tenantId: string,
    data: ClinicalNoteInput,
    actor?: Actor,
  ) {
    const visit = await this.queryService.findOne(visitId, tenantId);
    // Only the fields that were sent: a partial save must not blank the rest.
    const fields = encryptFields('ClinicalNote', {
      symptoms: data.symptoms,
      vitals: data.vitals as Prisma.InputJsonValue | undefined,
      diagnosis: data.diagnosis,
      plan: data.plan,
    });

    const note = await this.prisma.$transaction(async (tx) => {
      await lockRecord(tx, `note:${visitId}`);
      const existing = await tx.clinicalNote.findFirst({
        where: { visitId, tenantId },
        orderBy: { createdAt: 'desc' },
      });
      if (!existing) {
        return tx.clinicalNote.create({
          data: {
            ...fields,
            tenantId,
            visitId,
            customerId: visit.customerId,
            authorId: actor?.userId,
          },
        });
      }
      const current = decryptFields('ClinicalNote', existing);
      assertUnchanged(existing.updatedAt, data.expectedUpdatedAt, current);
      const { symptoms, vitals, diagnosis, plan } = current;
      await this.keepVersion(tx, 'CLINICAL_NOTE', existing, actor, {
        symptoms,
        vitals,
        diagnosis,
        plan,
      });
      return tx.clinicalNote.update({
        where: { id: existing.id },
        data: fields,
      });
    });
    await this.logAccess('SAVE', 'CLINICAL_NOTE', note, actor);
    return decryptFields('ClinicalNote', note);
  }

  async getPrescription(visitId: string, tenantId: string, actor?: Actor) {
    const rx = await this.prisma.prescription.findFirst({
      where: { visitId, tenantId },
      orderBy: { createdAt: 'desc' },
    });
    if (rx) await this.logAccess('VIEW', 'PRESCRIPTION', rx, actor);
    return decryptFields('Prescription', rx);
  }

  async savePrescription(
    visitId: string,
    tenantId: string,
    data: PrescriptionInput,
    actor?: Actor,
  ) {
    const visit = await this.queryService.findOne(visitId, tenantId);
    const medications = data.medications as Prisma.InputJsonValue | undefined;

    const rx = await this.prisma.$transaction(async (tx) => {
      await lockRecord(tx, `rx:${visitId}`);
      const existing = await tx.prescription.findFirst({
        where: { visitId, tenantId },
        orderBy: { createdAt: 'desc' },
      });
      if (!existing) {
        return tx.prescription.create({
          data: {
            ...encryptFields('Prescription', {
              medications: medications ?? [],
              notes: data.notes,
            }),
            tenantId,
            visitId,
            customerId: visit.customerId,
            authorId: actor?.userId,
          },
        });
      }
      const current = decryptFields('Prescription', existing);
      assertUnchanged(existing.updatedAt, data.expectedUpdatedAt, current);
      await this.keepVersion(tx, 'PRESCRIPTION', existing, actor, {
        medications: current.medications,
        notes: current.notes,
      });
      return tx.prescription.update({
        where: { id: existing.id },
        data: encryptFields('Prescription', { medications, notes: data.notes }),
      });
    });
    await this.logAccess('SAVE', 'PRESCRIPTION', rx, actor);
    return decryptFields('Prescription', rx);
  }

  /** `clinical` says whether this caller may see clinical templates. */
  async getVisitRecords(
    visitId: string,
    tenantId: string,
    clinical: boolean,
    actor?: Actor,
  ) {
    await this.queryService.findOne(visitId, tenantId);
    const healthcare = await this.isHealthcare(tenantId);
    const rows = await this.prisma.visitRecord.findMany({
      where: { visitId, tenantId },
      orderBy: { updatedAt: 'desc' },
    });
    const visible = rows.filter(
      (r) => clinical || !isClinicalTemplate(r.templateKey, healthcare),
    );
    const opened = visible.find((r) =>
      isClinicalTemplate(r.templateKey, healthcare),
    );
    if (opened) await this.logAccess('VIEW', 'VISIT_RECORD', opened, actor);
    return visible.map((r) => decryptFields('VisitRecord', r));
  }

  async upsertVisitRecord(
    visitId: string,
    tenantId: string,
    templateKey: string,
    payload: VisitRecordInput,
    clinical: boolean,
    actor: Actor,
  ) {
    const visit = await this.queryService.findOne(visitId, tenantId);
    const key = String(templateKey || 'general_note').slice(0, 64);
    const isClinical = isClinicalTemplate(
      key,
      await this.isHealthcare(tenantId),
    );
    if (isClinical && !clinical) {
      throw new ForbiddenException('Clinical write access required');
    }
    const fields = {
      ...encryptFields('VisitRecord', {
        data: (payload?.data && typeof payload.data === 'object'
          ? payload.data
          : {}) as Prisma.InputJsonValue,
        rows: Array.isArray(payload?.rows)
          ? payload.rows.map((r) => String(r))
          : undefined,
      }),
      isDraft: Boolean(payload?.isDraft),
      authorUserId: actor.userId ?? null,
      authorStaffId: actor.staffId ?? null,
    };

    const saved = await this.prisma.$transaction(async (tx) => {
      await lockRecord(tx, `record:${visitId}:${key}`);
      const existing = await tx.visitRecord.findFirst({
        where: { visitId, tenantId, templateKey: key },
      });
      if (!existing) {
        return tx.visitRecord.create({
          data: {
            ...fields,
            tenantId,
            visitId: visit.id,
            customerId: visit.customerId,
            templateKey: key,
          },
        });
      }
      const current = decryptFields('VisitRecord', existing);
      assertUnchanged(existing.updatedAt, payload.expectedUpdatedAt, current);
      // Autosaved drafts would bury the history; the finished states stay.
      if (!existing.isDraft) {
        await this.keepVersion(tx, `VISIT_RECORD:${key}`, existing, actor, {
          data: current.data,
          rows: current.rows,
        });
      }
      return tx.visitRecord.update({
        where: { id: existing.id },
        data: fields,
      });
    });
    if (isClinical) await this.logAccess('SAVE', 'VISIT_RECORD', saved, actor);
    return decryptFields('VisitRecord', saved);
  }

  /** Earlier versions of everything clinical on a visit, newest first. */
  async getHistory(visitId: string, tenantId: string, actor?: Actor) {
    const visit = await this.queryService.findOne(visitId, tenantId);
    const rows = await this.prisma.clinicalRecordVersion.findMany({
      where: { visitId, tenantId },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    await this.logAccess(
      'VIEW',
      'HISTORY',
      { tenantId, visitId, customerId: visit.customerId },
      actor,
    );
    return rows.map((r) => decryptFields('ClinicalRecordVersion', r));
  }

  async getMedicalProfile(customerId: string, tenantId: string, actor?: Actor) {
    const profile = await this.prisma.patientMedicalProfile.findFirst({
      where: { customerId, tenantId },
    });
    if (!profile) return null;
    await this.logAccess('VIEW', 'MEDICAL_PROFILE', profile, actor);
    return {
      ...readProfile(profile),
      updatedAt: profile.updatedAt,
    };
  }

  async saveMedicalProfile(
    customerId: string,
    tenantId: string,
    input: MedicalProfileInput,
    actor?: Actor,
  ) {
    const customer = await this.prisma.customer.findFirst({
      where: { id: customerId, tenantId, erasedAt: null },
      select: { id: true },
    });
    if (!customer) throw new NotFoundException('Customer not found');
    const profile = await this.prisma.$transaction(async (tx) => {
      await lockRecord(tx, `profile:${customerId}`);
      const existing = await tx.patientMedicalProfile.findFirst({
        where: { customerId, tenantId },
      });
      const current = existing ? readProfile(existing) : EMPTY_PROFILE;
      if (existing) {
        assertUnchanged(existing.updatedAt, input.expectedUpdatedAt, current);
        await this.keepVersion(
          tx,
          'MEDICAL_PROFILE',
          { ...existing, visitId: null },
          actor,
          { ...current },
        );
      }
      const details = cleanProfile(input, current);
      const data = {
        ...encryptFields('PatientMedicalProfile', {
          details: { ...details } as Prisma.InputJsonObject,
        }),
        // Older plain-text columns are emptied as each profile is re-saved.
        knownAllergies: [],
        chronicConditions: [],
        updatedByUserId: actor?.userId ?? null,
      };
      return tx.patientMedicalProfile.upsert({
        where: { customerId },
        create: { ...data, customerId, tenantId },
        update: data,
      });
    });
    await this.logAccess('SAVE', 'MEDICAL_PROFILE', profile, actor);
    return { ...readProfile(profile), updatedAt: profile.updatedAt };
  }

  /** Who opened or changed this patient's information. Never the content. */
  async getAccessLog(customerId: string, tenantId: string) {
    return this.prisma.clinicalAccessLog.findMany({
      where: { customerId, tenantId },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  private async isHealthcare(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { businessType: true },
    });
    return isHealthcareBusiness(tenant?.businessType);
  }

  /** Runs in the same transaction as the change, so neither exists alone. */
  private async keepVersion(
    tx: Prisma.TransactionClient,
    recordType: string,
    record: {
      id: string;
      tenantId: string;
      customerId: string;
      visitId: string | null;
    },
    actor: Actor | undefined,
    snapshot: Record<string, unknown>,
  ) {
    await tx.clinicalRecordVersion.create({
      data: {
        ...encryptFields('ClinicalRecordVersion', {
          snapshot: snapshot as Prisma.InputJsonObject,
        }),
        tenantId: record.tenantId,
        customerId: record.customerId,
        visitId: record.visitId,
        recordType,
        recordId: record.id,
        authorUserId: actor?.userId ?? null,
        authorStaffId: actor?.staffId ?? null,
      },
    });
  }

  /**
   * Awaited on purpose: a read that cannot be recorded is not served. Knowing
   * who looked is part of the promise to the patient.
   */
  private async logAccess(
    action: 'VIEW' | 'SAVE' | 'SEND',
    resource: string,
    record: {
      tenantId: string;
      customerId?: string | null;
      visitId?: string | null;
    },
    actor?: Actor,
  ) {
    await this.prisma.clinicalAccessLog.create({
      data: {
        tenantId: record.tenantId,
        customerId: record.customerId ?? null,
        visitId: record.visitId ?? null,
        action,
        resource,
        userId: actor?.userId ?? null,
        staffId: actor?.staffId ?? null,
      },
    });
  }

  /**
   * Formats the saved e-Prescription and delivers it to the patient over
   * whichever verified channels exist (WhatsApp and/or Email).
   */
  async sendPrescription(
    visitId: string,
    tenantId: string,
    consentConfirmed: boolean,
    actor?: Actor,
  ) {
    if (!consentConfirmed) {
      throw new BadRequestException(
        'Confirm that the patient agreed to receive this by WhatsApp or email.',
      );
    }
    const visit = await this.queryService.findOne(visitId, tenantId);
    const rx = await this.getPrescription(visitId, tenantId);
    if (!rx) {
      throw new NotFoundException(
        'Save the prescription before sending it to the patient.',
      );
    }

    const medications: Array<{
      name?: string;
      dosage?: string;
      frequency?: string;
      duration?: string;
      instructions?: string;
    }> = Array.isArray(rx.medications)
      ? (rx.medications as Array<Record<string, string>>)
      : [];

    if (medications.length === 0 && !rx.notes) {
      throw new BadRequestException(
        'Add at least one medication or pharmacy note before sending.',
      );
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        name: true,
        supportEmail: true,
        whatsappConnected: true,
        whatsappInstanceId: true,
        whatsappProvider: true,
        metaCloudPhoneNumberId: true,
      },
    });

    const businessName = tenant?.name || 'Clinic';
    const patientName = visit.customer?.name || 'Patient';
    const patientPhone = visit.customer?.phone || null;
    const patientEmail = visit.customer?.email || null;

    const textLines = [
      `e-Prescription from ${businessName}`,
      `Patient: ${patientName}`,
      ...(visit.displayId ? [`Ticket: ${visit.displayId}`] : []),
      '',
      ...medications.map((m, idx) => {
        const parts = [
          m.name || 'Medication',
          m.dosage,
          m.frequency,
          m.duration,
        ].filter(Boolean);
        return `${idx + 1}. ${parts.join(' • ')}${m.instructions ? ` (${m.instructions})` : ''}`;
      }),
      ...(rx.notes ? ['', `Pharmacy Notes: ${rx.notes}`] : []),
    ];
    const textBody = textLines.join('\n');

    const sentChannels: string[] = [];
    const errors: string[] = [];

    const waChannel =
      tenant?.whatsappProvider === 'META_CLOUD'
        ? 'WHATSAPP_META'
        : 'WHATSAPP_EVO';
    const canSendWa = Boolean(
      patientPhone &&
      this.whatsappService &&
      ((tenant?.whatsappProvider === 'META_CLOUD' &&
        tenant?.metaCloudPhoneNumberId) ||
        (tenant?.whatsappConnected && tenant?.whatsappInstanceId)),
    );
    const channelResults: Array<{
      channel: string;
      status: 'SENT' | 'FAILED';
      messageId?: string;
      errorCode?: string;
    }> = [];

    if (canSendWa && patientPhone && this.whatsappService) {
      const waResult: any = await this.whatsappService
        .sendToTenant(tenantId, patientPhone, textBody)
        .catch((err) => ({
          success: false,
          error: err instanceof Error ? err.message : 'WhatsApp failed',
        }));
      if (waResult?.success !== false && !waResult?.error) {
        sentChannels.push('WhatsApp');
        channelResults.push({
          channel: waChannel,
          status: 'SENT',
          messageId: waResult?.providerId || waResult?.messageId,
        });
      } else {
        const msg = waResult?.error || 'WhatsApp delivery failed';
        errors.push(`WhatsApp: ${msg}`);
        channelResults.push({
          channel: waChannel,
          status: 'FAILED',
          errorCode: String(msg).slice(0, 64),
        });
      }
    }

    if (patientEmail && this.emailProvider) {
      const medRowsHtml = medications
        .map(
          (m) => `
          <tr>
            <td style="padding:8px;border-bottom:1px solid #e5e7eb;font-weight:600;">${escapeHtml(m.name || 'Medication')}</td>
            <td style="padding:8px;border-bottom:1px solid #e5e7eb;">${escapeHtml(m.dosage || '-')}</td>
            <td style="padding:8px;border-bottom:1px solid #e5e7eb;">${escapeHtml(m.frequency || '-')}</td>
            <td style="padding:8px;border-bottom:1px solid #e5e7eb;">${escapeHtml(m.duration || '-')}</td>
            <td style="padding:8px;border-bottom:1px solid #e5e7eb;">${escapeHtml(m.instructions || '-')}</td>
          </tr>`,
        )
        .join('');

      const htmlContent = `
        <div style="font-family:sans-serif;max-width:600px;margin:0 auto;color:#111827;">
          <h2 style="margin-bottom:4px;">e-Prescription — ${escapeHtml(businessName)}</h2>
          <p style="color:#6b7280;margin-top:0;">Patient: <strong>${escapeHtml(patientName)}</strong>${
            visit.displayId ? ` · Ticket: ${escapeHtml(visit.displayId)}` : ''
          }</p>
          ${
            medRowsHtml
              ? `<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
                  <thead>
                    <tr style="background:#f3f4f6;text-align:left;">
                      <th style="padding:8px;">Medication</th>
                      <th style="padding:8px;">Dosage</th>
                      <th style="padding:8px;">Frequency</th>
                      <th style="padding:8px;">Duration</th>
                      <th style="padding:8px;">Instructions</th>
                    </tr>
                  </thead>
                  <tbody>${medRowsHtml}</tbody>
                </table>`
              : ''
          }
          ${
            rx.notes
              ? `<p style="background:#f9fafb;padding:12px;border-radius:8px;font-size:14px;"><strong>Pharmacy Notes:</strong> ${escapeHtml(rx.notes)}</p>`
              : ''
          }
        </div>
      `;

      const emailRes = await this.emailProvider
        .send({
          to: patientEmail,
          subject: `Your e-Prescription from ${businessName}`,
          htmlContent,
          textContent: textBody,
          replyTo: tenant?.supportEmail || undefined,
        })
        .catch((err) => ({
          success: false,
          error: err instanceof Error ? err.message : 'Email failed',
        }));

      if (emailRes?.success) {
        sentChannels.push('Email');
        channelResults.push({
          channel: 'EMAIL',
          status: 'SENT',
          messageId: (emailRes as { messageId?: string }).messageId,
        });
      } else if (emailRes?.error) {
        errors.push(`Email: ${emailRes.error}`);
        channelResults.push({
          channel: 'EMAIL',
          status: 'FAILED',
          errorCode: String(emailRes.error).slice(0, 64),
        });
      }
    }

    await Promise.all(
      channelResults.map((r) =>
        this.prisma.notificationLog
          .create({
            data: {
              tenantId,
              ticketId: visit.id,
              channel: r.channel,
              eventType: 'PRESCRIPTION_SENT',
              status: r.status,
              providerMessageId: r.messageId ?? null,
              errorCode: r.errorCode ?? null,
            },
          })
          .catch(() => undefined),
      ),
    );

    if (sentChannels.length === 0) {
      throw new BadRequestException(
        errors[0] ||
          'No patient email or connected WhatsApp channel available to deliver this prescription.',
      );
    }

    await this.logAccess('SEND', 'PRESCRIPTION', rx, actor);

    return {
      success: true,
      rxId: rx.id,
      sentChannels,
      errors: errors.length > 0 ? errors : undefined,
    };
  }
}
