interface Row {
  status?: string | null;
  currentState?: string | null;
  appointmentId?: string | null;
  source?: string | null;
  scheduledTime?: string | null;
}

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
    booked: appointments.length + online.length,
    walkins: direct.length - online.length,
    inProgress:
      appointments.filter((a) => IN_PROGRESS.includes(a.status ?? '')).length +
      direct.filter((v) => IN_PROGRESS.includes(v.currentState ?? '')).length,
    completed: visits.filter((v) => v.currentState === 'COMPLETED').length,
  };
}
