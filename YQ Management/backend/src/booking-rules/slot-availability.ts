import type { PrismaService } from '../prisma/prisma.service';
import { takenTimes } from '../booking/slot-capacity';

type ServiceForCapacity = {
  id: string;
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
  const range = {
    start,
    end: new Date(end.getTime() + (service.bufferDuration || 0) * 60_000),
  };
  const { staffId, excludeAppointmentId } = opts;
  const [taken, busy] = await Promise.all([
    takenTimes(prisma, { serviceId: service.id }, range, excludeAppointmentId),
    staffId
      ? takenTimes(prisma, { staffId }, range, excludeAppointmentId)
      : Promise.resolve([]),
  ]);
  return taken.length < (service.concurrentSlots || 1) && busy.length === 0;
}
