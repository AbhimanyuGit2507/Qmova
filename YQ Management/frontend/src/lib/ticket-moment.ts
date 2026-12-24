export type TicketMoment = 'called' | 'pay' | 'order' | 'serving' | 'paused' | 'next' | 'waiting' | 'booked';

/** What a customer's ticket is about right now. The first that applies wins. */
export function ticketMoment(visit: {
  currentState: string;
  payAtDesk?: boolean;
  called?: boolean;
  ordering?: boolean;
  paused?: boolean;
  position?: number;
}): TicketMoment {
  const booked = ['SCHEDULED', 'CREATED'].includes(visit.currentState);
  if (visit.payAtDesk) return 'pay';
  if (visit.called) return 'called';
  if (visit.ordering) return 'order';
  if (visit.currentState === 'IN_SERVICE') return 'serving';
  if (booked) return 'booked';
  if (visit.paused) return 'paused';
  return visit.position === 1 ? 'next' : 'waiting';
}
