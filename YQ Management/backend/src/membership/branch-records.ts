import type { PrismaService } from '../prisma/prisma.service';

/** The branch a record belongs to. Null: shared by every branch. */
type Branch = string | null | undefined;
type Find = (
  db: PrismaService,
  where: { id: { in: string[] }; tenantId: string },
) => Promise<Branch[]>;

const own = { locationId: true } as const;
const branchOf = (rows: { locationId: string | null }[]) =>
  rows.map((r) => r.locationId);

/** How to find the branch of each kind of record a request can name. */
const FIND_ONE = {
  location: (_db, where) => Promise.resolve(where.id.in),
  queue: async (db, where) =>
    branchOf(await db.queue.findMany({ where, select: own })),
  service: async (db, where) =>
    branchOf(await db.service.findMany({ where, select: own })),
  staff: async (db, where) =>
    branchOf(await db.staff.findMany({ where, select: own })),
  resource: async (db, where) =>
    branchOf(await db.resource.findMany({ where, select: own })),
  appointment: async (db, where) =>
    branchOf(await db.appointment.findMany({ where, select: own })),
  visit: async (db, where) =>
    branchOf(await db.visit.findMany({ where, select: own })),
  visitStep: async (db, { id, tenantId }) =>
    (
      await db.visitStep.findMany({
        where: { id, visit: { tenantId } },
        select: { visit: { select: own } },
      })
    ).map((s) => s.visit?.locationId),
  series: async (db, where) =>
    branchOf(await db.appointmentSeries.findMany({ where, select: own })),
  waitlistEntry: async (db, where) =>
    branchOf(await db.waitlistEntry.findMany({ where, select: own })),
  waitlistOffer: async (db, where) =>
    branchOf(await db.waitlistOffer.findMany({ where, select: own })),
  blockOff: async (db, where) =>
    (
      await db.blockOff.findMany({
        where,
        select: { locationId: true, queue: { select: own } },
      })
    ).map((b) => b.locationId ?? b.queue?.locationId),
  serviceFlow: async (db, where) =>
    (
      await db.serviceFlow.findMany({
        where,
        select: { service: { select: own } },
      })
    ).map((f) => f.service?.locationId),
  catalog: async (db, where) =>
    (
      await db.serviceCatalog.findMany({
        where,
        select: { service: { select: own } },
      })
    ).map((c) => c.service?.locationId),
  payment: async (db, where) =>
    (
      await db.bookingPayment.findMany({
        where,
        select: {
          visit: { select: own },
          appointment: { select: own },
        },
      })
    ).map((p) => p.visit?.locationId ?? p.appointment?.locationId),
  paymentRequest: async (db, where) =>
    (
      await db.paymentRequest.findMany({
        where,
        select: { visit: { select: own } },
      })
    ).map((r) => r.visit.locationId),
} satisfies Record<string, Find>;

/** A charge says which booking or visit it is for, without a link to follow. */
const bookingCharge: Find = async (db, where) => {
  const charges = await db.bookingCharge.findMany({
    where,
    select: { appointmentId: true, visitId: true },
  });
  const branches = (kind: 'appointment' | 'visit') => {
    const ids = charges
      .map((c) => c[`${kind}Id`])
      .filter((id): id is string => !!id);
    return FIND_ONE[kind](db, { id: { in: ids }, tenantId: where.tenantId });
  };
  return [...(await branches('appointment')), ...(await branches('visit'))];
};

const FIND = { ...FIND_ONE, bookingCharge };

export type BranchRecordKind = keyof typeof FIND;

/**
 * Names that mean the same record wherever a request uses them: in the
 * address, the query or the body.
 */
export const BRANCH_FIELDS: Record<string, BranchRecordKind> = {
  locationId: 'location',
  locationIds: 'location',
  queueId: 'queue',
  nextQueueId: 'queue',
  serviceId: 'service',
  serviceIds: 'service',
  staffId: 'staff',
  providerId: 'staff',
  assignedStaffId: 'staff',
  resourceId: 'resource',
  assignedResourceId: 'resource',
  appointmentId: 'appointment',
  fromAppointmentId: 'appointment',
  visitId: 'visit',
  visitStepId: 'visitStep',
  flowId: 'serviceFlow',
};

/** Whether every named record is shared or at one of these branches. */
export async function allAtBranches(
  db: PrismaService,
  tenantId: string,
  branches: string[],
  named: Map<BranchRecordKind, Set<string>>,
): Promise<boolean> {
  for (const [kind, ids] of named) {
    if (!ids.size) continue;
    const found = await FIND[kind](db, { id: { in: [...ids] }, tenantId });
    if (found.some((branch) => branch && !branches.includes(branch)))
      return false;
  }
  return true;
}
