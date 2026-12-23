import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma, VisitState } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

/** Shown on each visit. Staff can type this tag too, so it proves nothing. */
export const SAMPLE_TAG = 'Sample';

/**
 * What removal goes by: a marker nobody can type, on a visit whose customer
 * still has no way to be contacted. A real visit never matches.
 */
export const sampleVisits = (tenantId: string): Prisma.VisitWhereInput => ({
  tenantId,
  metadata: { path: ['sample'], equals: true },
  displayId: { startsWith: 'S-' },
  customer: { phone: null, email: null },
});

const MINUTE = 60_000;

/** `ago`: minutes since the person joined the line. */
const PEOPLE: { name: string; state: VisitState; ago: number }[] = [
  { name: 'Thandi', state: 'IN_SERVICE', ago: 24 },
  { name: 'Pieter', state: 'WAITING', ago: 18 },
  { name: 'Priya', state: 'WAITING', ago: 13 },
  { name: 'Sipho', state: 'WAITING', ago: 7 },
  { name: 'Aisha', state: 'WAITING', ago: 2 },
  { name: 'Johan', state: 'COMPLETED', ago: 65 },
];

/**
 * Lets an owner see a working queue before the first real customer. Sample
 * people have no phone or email, so no message can ever reach a stranger.
 */
@Injectable()
export class SampleDataService {
  constructor(private readonly prisma: PrismaService) {}

  async status(tenantId: string) {
    const samples = await this.prisma.visit.count({
      where: sampleVisits(tenantId),
    });
    return { samples };
  }

  async add(tenantId: string) {
    const location = await this.prisma.location.findFirst({
      where: { tenantId, frozenAt: null },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    const service = await this.prisma.service.findFirst({
      where: {
        tenantId,
        isArchived: false,
        frozenAt: null,
        OR: [{ locationId: location?.id }, { locationId: null }],
      },
      orderBy: { createdAt: 'asc' },
      select: { id: true, queues: { select: { id: true }, take: 1 } },
    });
    if (!location || !service) {
      throw new BadRequestException(
        'Add a branch and a service first, then try the sample customers.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      // Two quick clicks must not fill the queue twice.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`sample:${tenantId}`}))`;
      const existing = await tx.visit.count({
        where: sampleVisits(tenantId),
      });
      if (existing) {
        throw new ConflictException('Sample customers are already there.');
      }
      const now = Date.now();
      for (const [i, person] of PEOPLE.entries()) {
        const joined = new Date(now - person.ago * MINUTE);
        const started =
          person.state === 'WAITING' ? null : new Date(+joined + 12 * MINUTE);
        const done =
          person.state === 'COMPLETED' ? new Date(+joined + 30 * MINUTE) : null;
        await tx.visit.create({
          data: {
            tenant: { connect: { id: tenantId } },
            location: { connect: { id: location.id } },
            service: { connect: { id: service.id } },
            ...(service.queues[0]
              ? { queue: { connect: { id: service.queues[0].id } } }
              : {}),
            customer: {
              create: { tenantId, name: `${person.name} (sample)` },
            },
            displayId: `S-${String(i + 1).padStart(2, '0')}`,
            tags: [SAMPLE_TAG],
            metadata: { sample: true },
            currentState: person.state,
            createdAt: joined,
            actualArrival: joined,
            checkInTime: joined,
            waitingStart: joined,
            serviceStart: started,
            serviceEnd: done,
            completedAt: done,
            // No survey after a made-up visit.
            surveySent: true,
          },
        });
      }
    });
    return this.status(tenantId);
  }

  async remove(tenantId: string) {
    const visits = await this.prisma.visit.findMany({
      where: sampleVisits(tenantId),
      select: { id: true, customerId: true },
    });
    const visitId = { in: visits.map((v) => v.id) };
    const customers = { in: visits.map((v) => v.customerId) };
    try {
      await this.prisma.$transaction(async (tx) => {
        // Notes typed while trying things out belong to nobody.
        await tx.clinicalNote.deleteMany({ where: { tenantId, visitId } });
        await tx.prescription.deleteMany({ where: { tenantId, visitId } });
        await tx.visitRecord.deleteMany({ where: { tenantId, visitId } });
        await tx.clinicalRecordVersion.deleteMany({
          where: { tenantId, visitId },
        });
        await tx.visit.deleteMany({ where: { tenantId, id: visitId } });
        // Someone may have used a sample person for a real visit: keep those.
        await tx.customer.deleteMany({
          where: {
            tenantId,
            id: customers,
            phone: null,
            email: null,
            visits: { none: {} },
            appointments: { none: {} },
          },
        });
      });
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2003'
      ) {
        throw new ConflictException(
          'A payment was recorded on a sample visit, so it cannot be removed.',
        );
      }
      throw e;
    }
    return { samples: 0, removed: visits.length };
  }
}
