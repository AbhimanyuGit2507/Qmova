import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { decryptFields, encryptFields } from '../crypto/field-crypto';

import { VisitQueryService } from './visit-query.service';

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
}
