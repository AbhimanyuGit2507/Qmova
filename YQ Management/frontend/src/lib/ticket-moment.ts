import { isEarly } from '@yq/shared';

export type TicketMoment = 'called' | 'pay' | 'order' | 'serving' | 'paused' | 'early' | 'next' | 'waiting' | 'booked';

/** When someone who came early for a booking is helped. Null once the booked time is there. */
export function earlyTurn(scheduledTime: string | null | undefined, waitMinutes: number, now: number): Date | null {
  if (!scheduledTime || !isEarly({ scheduledTime }, now)) return null;
  return new Date(Math.max(new Date(scheduledTime).getTime(), now + (waitMinutes - 1) * 60_000));
}

/** What a customer's ticket is about right now. The first that applies wins. */
export function ticketMoment(visit: {
  currentState: string;
  payAtDesk?: boolean;
  called?: boolean;
  ordering?: boolean;
  paused?: boolean;
  early?: boolean;
  position?: number;
}): TicketMoment {
  const booked = ['SCHEDULED', 'CREATED'].includes(visit.currentState);
  if (visit.payAtDesk) return 'pay';
  if (visit.called) return 'called';
  if (visit.ordering) return 'order';
  if (visit.currentState === 'IN_SERVICE') return 'serving';
  if (booked) return 'booked';
  if (visit.paused) return 'paused';
  if (visit.early) return 'early';
  return visit.position === 1 ? 'next' : 'waiting';
}
