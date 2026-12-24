import { URGENT_PRIORITY } from './urgency';

/** The parts of a visit that decide who is seen next. */
export interface WaitingTicket {
  priority?: number | null;
  createdAt?: Date | string | null;
  waitingStart?: Date | string | null;
  scheduledTime?: Date | string | null;
}

const time = (value: Date | string | null | undefined) => (value ? new Date(value).getTime() || 0 : 0);

/**
 * When a customer's place in the line starts. Someone early for a booking
 * holds the booked time; someone late holds the time they arrived.
 */
export function placeStartsAt(v: WaitingTicket): number {
  return Math.max(time(v.scheduledTime), time(v.waitingStart) || (v.scheduledTime ? 0 : time(v.createdAt)));
}

const SOON_MS = 5 * 60 * 1000;

/** The moment a booking starts to go ahead of walk-ins. */
export const bookingStartsAt = (v: WaitingTicket): number => time(v.scheduledTime) - SOON_MS;

/** Here already, but the booked time is still to come. */
export const isEarly = (v: WaitingTicket, now = Date.now()): boolean => bookingStartsAt(v) > now;

/**
 * A booking goes ahead of walk-ins (its priority is below `URGENT_PRIORITY`),
 * but only once its time has come: arriving hours early jumps nobody.
 */
function rank(v: WaitingTicket, now: number): number {
  const priority = v.priority || 0;
  const notYet = priority < URGENT_PRIORITY && isEarly(v, now);
  return notYet ? 0 : priority;
}

/**
 * The order customers are seen in: urgent first, then whose turn came first.
 * "Call next", the board, the TV and "people ahead of you" all use this.
 */
export function compareWaiting(a: WaitingTicket, b: WaitingTicket): number {
  return compareWaitingAt(Date.now())(a, b);
}

/** The order as it will be at that moment, when more bookings have started. */
export const compareWaitingAt = (now: number) => (a: WaitingTicket, b: WaitingTicket): number => {
  return rank(b, now) - rank(a, now) || placeStartsAt(a) - placeStartsAt(b) || time(a.createdAt) - time(b.createdAt);
};
