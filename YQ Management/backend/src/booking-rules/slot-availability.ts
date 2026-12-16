import type { PrismaService } from '../prisma/prisma.service';
import {
  APPOINTMENT_STATUSES_FREEING_SLOT,
  slotAppointmentWhere,
  slotVisitWhere,
} from '../booking/slot-capacity';

type ServiceForCapacity = {
  id: string;
  expectedDuration?: number | null;
  appointmentGranularityMins?: number | null;
  bufferDuration?: number | null;
  concurrentSlots?: number | null;
};

/**
 * Read-only version of the capacity rule used by claimSlot. It takes no
 * lock, so it is only a hint (used to avoid offering or previewing a slot
 * that is plainly taken). Creating the booking still goes through
 * claimSlot, which is what actually prevents double-booking.
 */
export async function slotHasCapacity(
  prisma: Pick<PrismaService, 'appointment' | 'visit'>,
  service: ServiceForCapacity,
  start: Date,
  end: Date,
  opts: { staffId?: string | null; excludeAppointmentId?: string } = {},
): Promise<boolean> {
  const durationMins =
    service.expectedDuration || service.appointmentGranularityMins || 15;
  const bufferMs = (service.bufferDuration || 0) * 60_000;
  const totalMs = durationMins * 60_000 + bufferMs;
  const bufferedEnd = new Date(end.getTime() + bufferMs);
  const capacity = service.concurrentSlots || 1;

  const [visits, appointments, staffBusy] = await Promise.all([
    prisma.visit.count({
      where: slotVisitWhere(
        service.id,
        {
          gt: new Date(start.getTime() - totalMs),
          lt: bufferedEnd,
        },
        opts.excludeAppointmentId,
      ),
    }),
    prisma.appointment.count({
      where: slotAppointmentWhere(
        service.id,
        { start: new Date(start.getTime() - bufferMs), end: bufferedEnd },
        opts.excludeAppointmentId,
      ),
    }),
    opts.staffId
      ? prisma.appointment.count({
          where: {
            staffId: opts.staffId,
            status: { notIn: [...APPOINTMENT_STATUSES_FREEING_SLOT] },
            scheduledStart: { lt: end },
            scheduledEnd: { gt: start },
            ...(opts.excludeAppointmentId
              ? { id: { not: opts.excludeAppointmentId } }
              : {}),
          },
        })
      : Promise.resolve(0),
  ]);

  return visits + appointments < capacity && staffBusy === 0;
}
