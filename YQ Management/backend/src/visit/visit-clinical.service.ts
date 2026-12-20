import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { decryptFields, encryptFields } from '../crypto/field-crypto';
import type { EmailProvider } from '../communication/interfaces/email.provider';
import { WhatsappService } from '../whatsapp/whatsapp.service';

import { VisitQueryService } from './visit-query.service';

const escapeHtml = (str: string) =>
  str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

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

  async getClinicalNote(visitId: string, tenantId: string) {
    const note = await this.prisma.extendedClient.clinicalNote.findFirst({
      where: { visitId, tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return decryptFields('ClinicalNote', note);
  }

  async saveClinicalNote(
    visitId: string,
    tenantId: string,
    data: any,
    authorId?: string,
  ) {
    const visit = await this.queryService.findOne(visitId, tenantId);
    let note = await this.prisma.extendedClient.clinicalNote.findFirst({
      where: { visitId, tenantId },
    });

    if (note) {
      note = await this.prisma.extendedClient.clinicalNote.update({
        where: { id: note.id },
        data: encryptFields('ClinicalNote', {
          symptoms: data.symptoms,
          vitals: data.vitals,
          diagnosis: data.diagnosis,
          plan: data.plan,
        }),
      });
    } else {
      note = await this.prisma.extendedClient.clinicalNote.create({
        data: encryptFields('ClinicalNote', {
          tenantId,
          visitId,
          customerId: visit.customerId,
          authorId,
          symptoms: data.symptoms,
          vitals: data.vitals,
          diagnosis: data.diagnosis,
          plan: data.plan,
        }),
      });
    }
    return decryptFields('ClinicalNote', note);
  }

  async getPrescription(visitId: string, tenantId: string) {
    const rx = await this.prisma.extendedClient.prescription.findFirst({
      where: { visitId, tenantId },
      orderBy: { createdAt: 'desc' },
    });
    return decryptFields('Prescription', rx);
  }

  async savePrescription(
    visitId: string,
    tenantId: string,
    data: any,
    authorId?: string,
  ) {
    const visit = await this.queryService.findOne(visitId, tenantId);
    let rx = await this.prisma.extendedClient.prescription.findFirst({
      where: { visitId, tenantId },
    });

    if (rx) {
      rx = await this.prisma.extendedClient.prescription.update({
        where: { id: rx.id },
        data: encryptFields('Prescription', {
          medications: data.medications,
          notes: data.notes,
        }),
      });
    } else {
      rx = await this.prisma.extendedClient.prescription.create({
        data: encryptFields('Prescription', {
          tenantId,
          visitId,
          customerId: visit.customerId,
          authorId,
          medications: data.medications,
          notes: data.notes,
        }),
      });
    }
    return decryptFields('Prescription', rx);
  }

  /**
   * Formats the saved e-Prescription and delivers it to the patient over
   * whichever verified channels exist (WhatsApp and/or Email).
   */
  async sendPrescription(visitId: string, tenantId: string) {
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
    }> = Array.isArray(rx.medications) ? rx.medications : [];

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

    if (
      patientPhone &&
      tenant?.whatsappConnected &&
      tenant?.whatsappInstanceId &&
      this.whatsappService
    ) {
      const waResult: any = await this.whatsappService
        .sendMessage(tenant.whatsappInstanceId, patientPhone, textBody)
        .catch((err) => ({
          success: false,
          error: err instanceof Error ? err.message : 'WhatsApp failed',
        }));
      if (waResult?.success !== false && !waResult?.error) {
        sentChannels.push('WhatsApp');
      } else if (waResult?.error) {
        errors.push(`WhatsApp: ${waResult.error}`);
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
      } else if (emailRes?.error) {
        errors.push(`Email: ${emailRes.error}`);
      }
    }

    if (sentChannels.length === 0) {
      throw new BadRequestException(
        errors[0] ||
          'No patient email or connected WhatsApp channel available to deliver this prescription.',
      );
    }

    await Promise.all(
      sentChannels.map((ch) =>
        this.prisma.notificationLog
          .create({
            data: {
              tenantId,
              ticketId: visit.id,
              channel: ch === 'Email' ? 'EMAIL' : 'WHATSAPP_EVO',
              eventType: 'PRESCRIPTION_SENT',
              status: 'SENT',
            },
          })
          .catch(() => undefined),
      ),
    );

    return {
      success: true,
      rxId: rx.id,
      sentChannels,
      errors: errors.length > 0 ? errors : undefined,
    };
  }
}
