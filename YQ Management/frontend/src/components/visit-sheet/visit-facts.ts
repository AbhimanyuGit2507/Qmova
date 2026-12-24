import { formatBranchDate, formatZoneShort, isDifferentFromBrowserZone, isLaterBranchDay, onWallDay, toBranchWall } from '../../lib/branch-time.ts';
import { earlyTurn } from '../../lib/ticket-moment.ts';
import {
  BOOKED_STATES,
  formatAppointmentTime,
  formatDuration,
  formatMinutesShort,
  getLateInfo,
  getSlotTimeRange,
  getStepProgression,
  isClosedState,
  isEffectivelyInService,
} from './helpers.ts';

export interface VisitFact {
  label: string;
  value: string;
  /** Smaller words after the value. */
  note?: string;
  tone?: 'warning' | 'danger';
  /** Across both columns. */
  wide?: boolean;
}

const MINUTE = 60_000;
const ms = (at?: string | null) => (at ? new Date(at).getTime() : null);

const CAME_BY: Record<string, string> = {
  KIOSK: 'Kiosk',
  WHATSAPP: 'WhatsApp',
  WEBSITE: 'Online',
  PHONE: 'Phone',
};

/** Booked, and the customer has not shown up yet. */
export const isNotHereYet = (visit: AnyFixMe): boolean => BOOKED_STATES.includes(visit?.currentState);

/** Booked for another day: nobody can be checked in or called yet. */
export const isForLater = (visit: AnyFixMe, tz?: string): boolean =>
  isNotHereYet(visit) && Boolean(visit.scheduledTime) && isLaterBranchDay(visit.scheduledTime, tz);

const dayOf = (at: number, tz?: string) => toBranchWall(at, tz).setHours(12, 0, 0, 0);

const untilText = (start: number, now: number, tz?: string) => {
  const minutes = Math.ceil((start - now) / MINUTE);
  if (minutes < 24 * 60) return formatMinutesShort(minutes);
  // Days as on the calendar: Thursday night to Tuesday morning is 5 days.
  const days = Math.round((dayOf(start, tz) - dayOf(now, tz)) / (24 * 60 * MINUTE));
  return `${days} ${days === 1 ? 'day' : 'days'}`;
};

/** What staff need to know about a visit at a glance, in the order they ask it. */
export function visitFacts(visit: AnyFixMe, tz: string | undefined, now: number): VisitFact[] {
  const facts: VisitFact[] = [];
  const add = (label: string, value: string | null | undefined, more: Partial<VisitFact> = {}) => {
    if (value) facts.push({ label, value, ...more });
  };
  const clock = (at: number) => formatAppointmentTime(new Date(at), tz) ?? '';
  const today = (at: number) => onWallDay(new Date(at), toBranchWall(now, tz), tz);
  const when = (at: number) => (today(at) ? clock(at) : `${formatBranchDate(at, tz)}, ${clock(at)}`);

  const progress = getStepProgression(visit);
  const serving = isEffectivelyInService(visit, getLateInfo(visit, tz), progress);
  const closed = isClosedState(visit.currentState);
  const serviceMinutes = Math.round(visit.service?.emaExpectedDuration || visit.service?.expectedDuration || 15);
  const start = ms(visit.scheduledTime);
  const begun = ms(visit.serviceStart || visit.servedAt);
  const ended = ms(visit.completedAt);

  const slot = getSlotTimeRange(visit, tz);
  if (slot && start) {
    const day = today(start) ? 'Today' : formatBranchDate(start, tz, { weekday: 'short', day: 'numeric', month: 'short' });
    const zone = isDifferentFromBrowserZone(tz, visit.scheduledTime) ? formatZoneShort(tz, visit.scheduledTime) : null;
    add('Booked for', `${day}, ${slot.startStr} to ${slot.endStr}`, { wide: true, note: zone ?? undefined });
  }

  if (isNotHereYet(visit)) {
    if (start && start > now) add('Starts in', untilText(start, now, tz));
  } else {
    const arrived = ms(visit.checkInTime || visit.checkedInAt || visit.actualArrival || visit.arrivalTime || visit.waitingStart || (start ? null : visit.createdAt));
    if (arrived) add('Arrived', when(arrived));
    if (closed) {
      if (arrived && begun) add('Waited', formatMinutesShort(Math.floor((begun - arrived) / MINUTE)));
      if (begun && ended) add('Service took', formatMinutesShort(Math.ceil((ended - begun) / MINUTE)));
      if (ended) add('Finished', when(ended));
    } else if (serving) {
      const from = begun ?? now;
      const finish = from + serviceMinutes * MINUTE;
      add('In service for', formatDuration(Math.max(0, Math.floor((now - from) / 1000))));
      add('Should finish', finish > now ? `About ${clock(finish)}` : 'Any minute now');
    } else {
      if (arrived) add('Waiting for', formatMinutesShort(Math.floor((now - arrived) / MINUTE)), { tone: 'warning' });
      if (visit.line) {
        const turn = earlyTurn(visit.scheduledTime, visit.line.waitMinutes, now);
        if (turn) {
          add('Their turn', `About ${clock(turn.getTime())}`);
        } else {
          add('People ahead', String(visit.line.waitingAhead));
          add('Wait from now', visit.line.waitMinutes > 0 ? `About ${formatMinutesShort(visit.line.waitMinutes)}` : 'None');
        }
      }
    }
  }

  add('Service', visit.service?.name || 'Not chosen', {
    wide: !visit.staff?.name,
    note: visit.service?.expectedDuration ? formatMinutesShort(visit.service.expectedDuration) : undefined,
  });
  add('With', visit.staff?.name);

  if (!closed && progress.totalSteps > 1) {
    const label = serving ? 'Stage now' : isNotHereYet(visit) ? 'First stage' : 'Next stage';
    add(label, progress.current?.name, { note: `${progress.activeIndex + 1} of ${progress.totalSteps}` });
    add('After that', progress.next?.name);
  }
  add('Came by', CAME_BY[String(visit.source)]);
  return facts;
}
