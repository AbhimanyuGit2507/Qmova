import { format } from 'date-fns';
import { toBranchWall } from './branch-time.ts';

/**
 * Bookings made in this window. The person who made one is told by the form,
 * so the live "New booking" note, which everyone gets, is left out for them.
 */
const booked = new Set<string>();

export const markBookedHere = (id?: string | null) => void (id && booked.add(id));
export const wasBookedHere = (id?: string | null) => Boolean(id && booked.has(id));
export const bookingToastId = (id?: string | null) => (id ? `booking-${id}` : undefined);

/** The Schedule page, open on the day of this booking with the booking pointed out. */
export const bookingHref = (
  b: { appointmentId?: string | null; scheduledStart: string | Date; locationId?: string | null },
  zone?: string | null,
) =>
  `/dashboard/appointments?date=${format(toBranchWall(b.scheduledStart, zone), 'yyyy-MM-dd')}` +
  (b.appointmentId ? `&booking=${encodeURIComponent(b.appointmentId)}` : '') +
  (b.locationId ? `&location=${encodeURIComponent(b.locationId)}` : '');
