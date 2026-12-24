import { ConflictException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';

/**
 * Clinical notes and prescriptions are medical records: they must never be
 * removed as a side effect of deleting a service or location. The database
 * enforces this too (foreign key, ON DELETE NO ACTION); this check gives a clear message
 * before the delete is attempted.
 */
export async function assertNoClinicalRecords(
  prisma: PrismaService,
  where: { tenantId: string; serviceId?: string; locationId?: string },
): Promise<void> {
  const visit = {
    tenantId: where.tenantId,
    serviceId: where.serviceId,
    locationId: where.locationId,
  };
  const [notes, prescriptions, records] = await Promise.all([
    prisma.clinicalNote.count({ where: { visit } }),
    prisma.prescription.count({ where: { visit } }),
    prisma.visitRecord.count({ where: { visit } }),
  ]);
  if (notes + prescriptions + records > 0) {
    throw new ConflictException(
      `This would delete ${notes} clinical note(s), ${prescriptions} prescription(s) and ${records} visit record(s). ` +
        'These records cannot be deleted this way. Archive instead (keep history).',
    );
  }
}
