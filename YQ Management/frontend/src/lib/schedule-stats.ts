interface Row {
  status?: string | null;
  currentState?: string | null;
  appointmentId?: string | null;
  source?: string | null;
  scheduledTime?: string | null;
}

const CALLED_OFF = ['CANCELLED', 'REJECTED'];
const NO_SHOW = ['NO_SHOW', 'MISSED', 'ABANDONED'];

/** A booking someone is, or was, coming for. Blocked time is not one. */
export const isBooking = (status?: string | null) => status !== 'BLOCKED' && !CALLED_OFF.includes(status ?? '');

const IN_PROGRESS = ['IN_PROGRESS', 'IN_SERVICE', 'SERVING', 'CHECKED_IN'];

/**
 * A visit linked to an appointment is the same booking, so it is counted through
 * the appointment. Older online bookings are visits with a booked time and no
 * appointment row: they count as booked, not as walk-ins.
 */
export function scheduleDayStats({ appointments, visits }: { appointments: Row[]; visits: Row[] }) {
  const direct = visits.filter((v) => !v.appointmentId);
  const online = direct.filter((v) => v.source === 'APPOINTMENT' || !!v.scheduledTime);
  return {
    booked: appointments.filter((a) => isBooking(a.status)).length + online.length,
    walkins: direct.length - online.length,
    inProgress:
      appointments.filter((a) => IN_PROGRESS.includes(a.status ?? '')).length +
      direct.filter((v) => IN_PROGRESS.includes(v.currentState ?? '')).length,
    completed: visits.filter((v) => v.currentState === 'COMPLETED').length,
  };
}

/** How many of a day's places are taken: blocked time takes one, a no-show gives it back. */
export const capacityUsed = (appointments: Row[]) =>
  appointments.filter((a) => ![...CALLED_OFF, ...NO_SHOW].includes(a.status ?? '')).length;

/** Status filter choices. Each covers every stored status that means the same to staff. */
export const STATUS_FILTERS: { id: string; label: string; statuses: string[] }[] = [
  { id: 'BOOKED', label: 'Booked', statuses: ['CREATED', 'SCHEDULED', 'CONFIRMED', 'RESCHEDULED'] },
  { id: 'PENDING_APPROVAL', label: 'Needs approval', statuses: ['PENDING_APPROVAL'] },
  { id: 'PENDING_VERIFICATION', label: 'Unverified', statuses: ['PENDING_VERIFICATION', 'PENDING_PAYMENT'] },
  { id: 'ARRIVED', label: 'Arrived', statuses: ['CHECKED_IN', 'WAITING', 'ASSIGNED', 'TRANSFERRED', 'ON_HOLD', 'CALLED'] },
  { id: 'IN_PROGRESS', label: 'In service', statuses: ['IN_PROGRESS', 'IN_SERVICE', 'SERVING'] },
  { id: 'COMPLETED', label: 'Done', statuses: ['COMPLETED'] },
  { id: 'NO_SHOW', label: 'No-show', statuses: NO_SHOW },
  { id: 'CANCELLED', label: 'Cancelled', statuses: CALLED_OFF },
];

export const matchesStatus = (filter: string, status?: string | null) =>
  filter === 'ALL' || Boolean(STATUS_FILTERS.find((f) => f.id === filter)?.statuses.includes(status ?? ''));

/** One cell of an exported file. A spreadsheet must not run a name as a formula. */
export function csvCell(value: unknown): string {
  const text = String(value ?? '');
  const safe = /^[=@\t\r]|^[+-](?![\d\s().-]*$)/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}
