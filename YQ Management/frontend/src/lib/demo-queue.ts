/** The sample queue behind /demo. It lives in the visitor's browser and is never sent anywhere. */

export type TicketStatus = 'waiting' | 'called' | 'serving' | 'done';

export interface DemoTicket {
  number: string;
  name: string;
  service: string;
  status: TicketStatus;
  /** The visitor's own ticket. */
  mine?: boolean;
}

export interface DemoState {
  tickets: DemoTicket[];
  rating: number | null;
}

export type DemoAction =
  | { type: 'join'; name: string; service: string }
  | { type: 'walkIn' }
  | { type: 'callNext' }
  | { type: 'start' }
  | { type: 'finish' }
  | { type: 'rate'; rating: number }
  | { type: 'reset' };

export const DEMO_ROOM = 'Room 2';
export const DEMO_SERVICES = ['Consultation', 'Follow-up', 'Vaccination'];
export const MINUTES_PER_VISIT = 8;
const WALK_INS = ['Sipho Dlamini', 'Anele Botha', 'Fatima Jacobs', 'Johan Smit', 'Zanele Nkosi'];

export const initialDemo: DemoState = {
  rating: null,
  tickets: [
    { number: 'A-101', name: 'Nomsa Zulu', service: 'Consultation', status: 'serving' },
    { number: 'A-102', name: 'Peter Adams', service: 'Follow-up', status: 'waiting' },
    { number: 'A-103', name: 'Lindiwe Mokoena', service: 'Consultation', status: 'waiting' },
  ],
};

export const myTicket = (s: DemoState) => s.tickets.find((t) => t.mine);
export const waiting = (s: DemoState) => s.tickets.filter((t) => t.status === 'waiting');
/** The person called to the room or already in it. */
export const inRoom = (s: DemoState) => s.tickets.find((t) => t.status === 'called' || t.status === 'serving');

export function aheadOfMe(s: DemoState): number {
  return waiting(s).findIndex((t) => t.mine);
}

const setStatus = (s: DemoState, from: TicketStatus[], to: TicketStatus): DemoState => ({
  ...s,
  tickets: s.tickets.map((t) => (from.includes(t.status) ? { ...t, status: to } : t)),
});

function add(s: DemoState, ticket: Omit<DemoTicket, 'number' | 'status'>): DemoState {
  return { ...s, tickets: [...s.tickets, { ...ticket, number: `A-${101 + s.tickets.length}`, status: 'waiting' }] };
}

export function demoReducer(state: DemoState, action: DemoAction): DemoState {
  switch (action.type) {
    case 'join':
      if (myTicket(state)) return state;
      return add(state, { name: action.name.trim().slice(0, 40) || 'You', service: action.service, mine: true });
    case 'walkIn':
      return add(state, { name: WALK_INS[state.tickets.length % WALK_INS.length], service: 'Consultation' });
    case 'callNext': {
      const next = waiting(state)[0];
      if (!next) return state;
      const cleared = setStatus(state, ['called', 'serving'], 'done');
      return { ...cleared, tickets: cleared.tickets.map((t) => (t.number === next.number ? { ...t, status: 'called' } : t)) };
    }
    case 'start':
      return setStatus(state, ['called'], 'serving');
    case 'finish':
      return setStatus(state, ['serving'], 'done');
    case 'rate':
      return myTicket(state)?.status === 'done' ? { ...state, rating: action.rating } : state;
    case 'reset':
      return initialDemo;
  }
}

/** The one thing to do next, and which screen to do it on. */
export function nextStep(s: DemoState): { screen: 'phone' | 'desk' | 'tv'; text: string } {
  const me = myTicket(s);
  if (!me) return { screen: 'phone', text: 'You are the patient. Take a ticket on the phone.' };
  if (me.status === 'waiting') {
    const ahead = aheadOfMe(s);
    return {
      screen: 'desk',
      text:
        ahead > 0
          ? `Now you are the front desk. Call the next patient until you reach ${me.number}.`
          : `${me.number} is next. Call them from the desk and watch the TV.`,
    };
  }
  if (me.status === 'called') return { screen: 'desk', text: `${me.number} is on the TV and on the phone. Start the visit at the desk.` };
  if (me.status === 'serving') return { screen: 'desk', text: 'The visit is under way. Finish it at the desk.' };
  if (s.rating === null) return { screen: 'phone', text: 'The visit is done. Rate it on the phone.' };
  return { screen: 'phone', text: 'That is a whole visit, start to finish.' };
}
