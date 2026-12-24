import { URGENT_PRIORITY } from '@yq/shared';
import type { StatusTone } from '@/lib/visit-status';
import { formatMinorCurrency } from '../../lib/currency.ts';
import { formatBranchDate, formatBranchTime, toBranchWall } from '../../lib/branch-time.ts';

/**
 * Pure helpers shared by the Today workbench list and the VisitSheet.
 * Moved out of pages/dashboard/service-desk.tsx so one definition serves both.
 */

export const IN_SERVICE_STATES = ['IN_SERVICE', 'SERVING', 'IN_PROGRESS'];
export const CLOSED_STATES = ['COMPLETED', 'CANCELLED', 'NO_SHOW', 'REJECTED', 'MISSED', 'ABANDONED'];

export const isInServiceState = (state?: string | null) => !!state && IN_SERVICE_STATES.includes(state);
export const isClosedState = (state?: string | null) => !!state && CLOSED_STATES.includes(state);

/** An appointment record that has not been turned into a visit/ticket yet. */
export const isPureAppointment = (v: AnyFixMe) => v?._type === 'Appointment' && !v?.queueId;

/** A booking that has not arrived yet can move, with or without a visit of its own. */
export const canReschedule = (v: AnyFixMe) =>
  isPureAppointment(v) || Boolean(v?.appointmentId && ['SCHEDULED', 'CREATED'].includes(v.currentState));

/** Booked ahead (appointment) as opposed to a walk-in. */
export const isAppointmentVisit = (v: AnyFixMe) =>
  Boolean(
    v &&
      !v.isToken &&
      (v._type === 'Appointment' ||
        v._type === 'Token (Scheduled)' ||
        v.source === 'APPOINTMENT' ||
        v.bookingSource === 'APPOINTMENT' ||
        v.appointmentId ||
        v.scheduledTime ||
        v.scheduledStart),
  );

export const getVisitName = (v: AnyFixMe, fallback = 'Walk-in') =>
  v?.customer?.name || v?.customerName || fallback;

export const getVisitPhone = (v: AnyFixMe): string | null =>
  (v?.customer?.phone || v?.phone || '').trim() || null;

export const getVisitEmail = (v: AnyFixMe): string | null =>
  (v?.customer?.email || v?.email || '').trim() || null;

export const getTicketLabel = (v: AnyFixMe) =>
  v?.displayId || v?.ticketNumber || (v?.id ? `#TKT-${String(v.id).substring(0, 4)}` : '—');

/** Journey steps, whichever name the API used. */
export const getSteps = (v: AnyFixMe): AnyFixMe[] =>
  (Array.isArray(v?.visitSteps) ? v.visitSteps : Array.isArray(v?.steps) ? v.steps : [])
    .slice()
    .sort((a: AnyFixMe, b: AnyFixMe) => (a.stepOrder ?? 0) - (b.stepOrder ?? 0));

// ── Dates ────────────────────────────────────────────────────────────────────

export const formatAppointmentDate = (dateStr?: string | Date | null, tz?: string) => {
  if (!dateStr) return null;
  const d = toBranchWall(dateStr, tz);
  if (isNaN(d.getTime())) return null;
  const now = toBranchWall(Date.now(), tz);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  const dateFormatted = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
  if (diffDays === 0) return `Today (${dateFormatted})`;
  if (diffDays === 1) return `Tomorrow (${dateFormatted})`;
  if (diffDays === -1) return `Yesterday (${dateFormatted})`;
  return d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
};

export const formatAppointmentTime = (dateStr?: string | Date | null, tz?: string) => {
  if (!dateStr) return null;
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return null;
  return formatBranchTime(d, tz, { hour: '2-digit', minute: '2-digit' });
};

export const formatDateTime = (dateStr?: string | Date | null, tz?: string) => {
  if (!dateStr) return 'N/A';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 'N/A';
  return `${formatBranchDate(d, tz)} ${formatBranchTime(d, tz, { hour: '2-digit', minute: '2-digit' })}`;
};

export const formatClock = (dateStr?: string | Date | null, tz?: string) => {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
  return formatBranchTime(d, tz, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
};

export const formatDuration = (secs: number) => {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  if (m === 0) return `${s}s`;
  return `${m}m ${s < 10 ? '0' : ''}${s}s`;
};

export const getSlotTimeRange = (visit: AnyFixMe, tz?: string) => {
  if (!visit) return null;
  const startRaw =
    visit.scheduledTime ||
    visit.scheduledStart ||
    visit.appointment?.scheduledStart ||
    visit.appointment?.scheduledTime;
  if (!startRaw) return null;
  const startDate = new Date(startRaw);
  if (isNaN(startDate.getTime())) return null;

  let endDate: Date | null = null;
  const endRaw = visit.appointment?.scheduledEnd || visit.scheduledEnd;
  if (endRaw) {
    const parsed = new Date(endRaw);
    if (!isNaN(parsed.getTime())) endDate = parsed;
  }

  const durationMins = visit.service?.expectedDuration || visit.service?.durationMins || 30;
  if (!endDate) endDate = new Date(startDate.getTime() + durationMins * 60 * 1000);

  const startStr = formatBranchTime(startDate, tz, { hour: '2-digit', minute: '2-digit' });
  const endStr = formatBranchTime(endDate, tz, { hour: '2-digit', minute: '2-digit' });
  const diffMins = Math.round((endDate.getTime() - startDate.getTime()) / (60 * 1000));

  return {
    startStr,
    endStr,
    rangeStr: `${startStr} – ${endStr}`,
    durationMins: diffMins > 0 ? diffMins : durationMins,
    startDate,
    endDate,
  };
};

// ── Estimates ────────────────────────────────────────────────────────────────

export interface VisitTimeEstimates {
  estWaitMins: number | null;
  estFinishTimeStr: string | null;
  estTotalMins: number | null;
  isReadyNow: boolean;
  isScheduledWait?: boolean;
  awaitingCheckIn?: boolean;
  overdueMins?: number;
}

export const formatMinutesShort = (mins: number): string => {
  const safe = Math.max(0, Math.round(mins));
  if (safe < 60) return `${safe}m`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
};

export const getVisitTimeEstimates = (
  visit: AnyFixMe,
  peopleAheadCount: number,
  activeServingVisit?: AnyFixMe,
  opts?: { tz?: string; nowMs?: number },
): VisitTimeEstimates => {
  if (!visit || isClosedState(visit.currentState)) {
    return { estWaitMins: null, estFinishTimeStr: null, estTotalMins: null, isReadyNow: false };
  }

  const tz = opts?.tz;
  const nowMs = opts?.nowMs ?? Date.now();
  const state = String(visit.currentState || visit.status || '').toUpperCase();
  const isAppt = visit.source === 'APPOINTMENT' || visit.bookingSource === 'APPOINTMENT' || !!visit.scheduledTime;
  const isInService = ['IN_SERVICE', 'SERVING', 'IN_PROGRESS'].includes(state);
  // Prioritize adaptive EMA expected duration learned from actual provider tempo
  const serviceDuration = Math.round(
    visit.service?.emaExpectedDuration || visit.service?.expectedDuration || visit.service?.durationMins || 15,
  );

  if (isInService) {
    const svcStart = visit.serviceStart ? new Date(visit.serviceStart).getTime() : nowMs;
    const finishMs = svcStart + serviceDuration * 60000;
    return {
      estWaitMins: 0,
      estFinishTimeStr: finishMs < nowMs ? 'Finishing soon' : formatAppointmentTime(new Date(finishMs), tz),
      estTotalMins: serviceDuration,
      isReadyNow: false,
    };
  }

  // Remaining time of anyone currently in service at this desk
  let servingRemainingMins = 0;
  if (activeServingVisit && activeServingVisit.serviceStart) {
    const activeSvcDuration = Math.round(
      activeServingVisit.service?.emaExpectedDuration ||
        activeServingVisit.service?.expectedDuration ||
        activeServingVisit.service?.durationMins ||
        15,
    );
    const elapsedMins = (nowMs - new Date(activeServingVisit.serviceStart).getTime()) / 60000;
    servingRemainingMins = Math.max(1, Math.round(activeSvcDuration - elapsedMins));
  }

  const queueWaitMins = servingRemainingMins + peopleAheadCount * serviceDuration;
  const hasCheckedIn = Boolean(
    visit.checkInTime ||
      visit.checkedInAt ||
      visit.actualArrival ||
      visit.arrivalTime ||
      visit.waitingStart ||
      ['CHECKED_IN', 'WAITING', 'QUEUED', 'CALLED'].includes(state),
  );

  // Unarrived appointment: wait and finish anchor to the scheduled booking start slot (plus any queue overrun)
  if (isAppt && !hasCheckedIn && visit.scheduledTime) {
    const schedMs = new Date(visit.scheduledTime).getTime();
    if (!Number.isNaN(schedMs)) {
      const isFutureSlot = schedMs > nowMs;
      if (!isFutureSlot) {
        const overdueMins = Math.max(1, Math.floor((nowMs - schedMs) / 60000));
        return {
          estWaitMins: queueWaitMins,
          estFinishTimeStr: null,
          estTotalMins: serviceDuration,
          isReadyNow: false,
          isScheduledWait: false,
          awaitingCheckIn: true,
          overdueMins,
        };
      }
      const minsToSlot = Math.max(0, Math.round((schedMs - nowMs) / 60000));
      const estWaitMins = Math.max(minsToSlot, queueWaitMins);
      const startMs = Math.max(nowMs + queueWaitMins * 60000, schedMs);
      const finishMs = startMs + serviceDuration * 60000;
      return {
        estWaitMins,
        estFinishTimeStr: formatAppointmentTime(new Date(finishMs), tz),
        estTotalMins: serviceDuration,
        isReadyNow: false,
        isScheduledWait: true,
        awaitingCheckIn: false,
        overdueMins: 0,
      };
    }
  }

  const estWaitMins = queueWaitMins;
  const finishMs = nowMs + (estWaitMins + serviceDuration) * 60000;
  return {
    estWaitMins,
    estFinishTimeStr: formatAppointmentTime(new Date(finishMs), tz),
    estTotalMins: estWaitMins + serviceDuration,
    isReadyNow: estWaitMins === 0,
  };
};

// ── Journey steps ────────────────────────────────────────────────────────────

export interface StepProgression {
  current: AnyFixMe;
  next: AnyFixMe;
  activeIndex: number;
  totalSteps: number;
  /** Stages not finished or skipped yet, the current one included. */
  openSteps: number;
  isCompleted: boolean;
}

export const getStepProgression = (visit: AnyFixMe): StepProgression => {
  if (!visit) return { current: null, next: null, activeIndex: 0, totalSteps: 0, openSteps: 0, isCompleted: false };
  const steps = getSteps(visit);
  if (steps.length === 0) {
    const inService = ['IN_SERVICE', 'SERVING'].includes(visit.currentState);
    const completed = visit.currentState === 'COMPLETED';
    return {
      current: {
        name: visit.service?.name ? `${visit.service.name} Service` : visit.currentState || 'In Service',
        status: completed ? 'DONE' : inService ? 'ACTIVE' : 'PENDING',
      },
      next: null,
      activeIndex: 0,
      totalSteps: 1,
      openSteps: completed ? 0 : 1,
      isCompleted: completed,
    };
  }
  const isPending = (s: AnyFixMe) => s.status === 'PENDING' || s.status === 'QUEUED';
  const openSteps = steps.filter((s: AnyFixMe) => s.status !== 'DONE' && s.status !== 'SKIPPED').length;
  const activeIndex = steps.findIndex((s: AnyFixMe) => s.status === 'ACTIVE' || s.status === 'IN_PROGRESS');
  if (activeIndex !== -1) {
    return {
      current: steps[activeIndex],
      next: steps.slice(activeIndex + 1).find(isPending) || null,
      activeIndex,
      totalSteps: steps.length,
      openSteps,
      isCompleted: false,
    };
  }
  const pendingIndex = steps.findIndex(isPending);
  if (pendingIndex !== -1) {
    return {
      current: steps[pendingIndex],
      next: steps.slice(pendingIndex + 1).find(isPending) || null,
      activeIndex: pendingIndex,
      totalSteps: steps.length,
      openSteps,
      isCompleted: false,
    };
  }
  return {
    current: steps[steps.length - 1],
    next: null,
    activeIndex: steps.length - 1,
    totalSteps: steps.length,
    openSteps,
    isCompleted: true,
  };
};

// ── Payments ─────────────────────────────────────────────────────────────────

export interface PendingPaymentInfo {
  hasPending: boolean;
  amount: number; // in major units (e.g. 350 for R350.00)
  amountCents: number; // in cents (e.g. 35000)
  currency: string;
  reason: string;
  paymentId?: string;
  isCounter: boolean;
}

export function getVisitPendingPayment(v: AnyFixMe): PendingPaymentInfo | null {
  if (!v) return null;

  // 1. Explicit BookingPayment with status PENDING or PENDING_COUNTER
  const payments = Array.isArray(v.bookingPayments) ? v.bookingPayments : [];
  const counterPayment = payments.find((p: AnyFixMe) => p.status === 'PENDING_COUNTER');
  const pendingPayment = payments.find((p: AnyFixMe) => p.status === 'PENDING');
  const targetPayment = counterPayment || pendingPayment;

  if (targetPayment) {
    const currency = targetPayment.currency || v.service?.priceCurrency || 'ZAR';
    const amountCents = targetPayment.amount || 0;
    return {
      hasPending: true,
      amount: amountCents / 100,
      amountCents,
      currency,
      reason: targetPayment.status === 'PENDING_COUNTER' ? 'Counter / Cash Payment Required' : 'Payment Pending',
      paymentId: targetPayment.id,
      isCounter: targetPayment.status === 'PENDING_COUNTER',
    };
  }

  // 2. balanceDue from visit or bill
  if (typeof v.balanceDue === 'number' && v.balanceDue > 0) {
    return {
      hasPending: true,
      amount: v.balanceDue / 100,
      amountCents: v.balanceDue,
      currency: v.service?.priceCurrency || 'ZAR',
      reason: 'Outstanding Balance Due',
      isCounter: false,
    };
  }

  // 3. Service requirements & remaining balance
  const basePrice = v.service?.basePrice || 0;
  const succeededPaymentsList = payments.filter((p: AnyFixMe) => p.status === 'SUCCEEDED');
  const hasSucceededPayment = succeededPaymentsList.length > 0;
  const paidAmount = succeededPaymentsList.reduce((sum: number, p: AnyFixMe) => sum + (p.amount || 0), 0);
  const remainingBalance = Math.max(0, basePrice - paidAmount);
  const requiresPayment = v.service?.requiresPayment || false;
  const hasPaymentTiming =
    v.service?.serviceFlow?.paymentTiming && v.service?.serviceFlow?.paymentTiming !== 'NONE';

  if (
    (requiresPayment || hasPaymentTiming) &&
    remainingBalance > 0 &&
    v.currentState !== 'CANCELLED' &&
    v.currentState !== 'NO_SHOW' &&
    v.currentState !== 'COMPLETED'
  ) {
    const checkinPayMode = v.service?.serviceFlow?.checkinPayMode;
    const isCounter =
      checkinPayMode === 'COUNTER_ONLY' || v.service?.serviceFlow?.paymentTiming === 'CHECKOUT';
    return {
      hasPending: true,
      amount: remainingBalance / 100,
      amountCents: remainingBalance,
      currency: v.service?.priceCurrency || 'ZAR',
      reason: isCounter ? 'Counter / Cash Service Fee Owed' : 'Service Fee Unpaid',
      isCounter,
    };
  }

  // 4. Current active/pending step is PAYMENT
  const steps = Array.isArray(v.visitSteps) ? v.visitSteps : [];
  const paymentStep = steps.find(
    (s: AnyFixMe) => s.type === 'PAYMENT' && s.status !== 'DONE' && s.status !== 'SKIPPED',
  );
  if (paymentStep && !hasSucceededPayment) {
    const amountCents = paymentStep.amountCharged || basePrice || 0;
    if (amountCents > 0) {
      return {
        hasPending: true,
        amount: amountCents / 100,
        amountCents,
        currency: v.service?.priceCurrency || 'ZAR',
        reason: `Stage: ${paymentStep.name || 'Payment'} Required`,
        isCounter: true,
      };
    }
  }

  return null;
}

/** Set once the service is done and the customer still has to pay at the desk. */
export function getAwaitingPayment(v: AnyFixMe): { amount: number; currency: string } | null {
  const note = v?.currentState === 'IN_SERVICE' ? v.metadata?.awaitingPayment : null;
  return note?.at ? { amount: Number(v.balanceDue ?? note.amount) || 0, currency: note.currency || 'ZAR' } : null;
}

/** What the desk still has to do about money, if anything. */
export function getVisitPayChip(v: AnyFixMe): { label: string; tone: StatusTone } | null {
  const awaiting = getAwaitingPayment(v);
  if (awaiting) return { label: `To pay ${formatMinorCurrency(awaiting.amount, awaiting.currency)}`, tone: 'warning' };
  const isPaid = v.bookingPayments?.some((p: AnyFixMe) => p.status === 'SUCCEEDED');
  const isDue =
    v.currentState === 'PENDING_PAYMENT' ||
    v.bookingPayments?.some((p: AnyFixMe) => p.status === 'PENDING' || p.status === 'PENDING_COUNTER');
  if (isPaid) return { label: 'Paid', tone: 'success' };
  if (isDue) return { label: 'Not paid yet', tone: 'warning' };
  return null;
}

// ── Triage ───────────────────────────────────────────────────────────────────

export interface TriageBadge {
  label: string;
  tone: StatusTone;
  variant: 'solid' | 'soft';
}

/** How urgent a visit is, or null when it takes its normal turn. */
export function getTriageBadge(v: AnyFixMe): TriageBadge | null {
  const p = v?.priority ?? 0;
  if (p >= 1000) return { label: 'Emergency', tone: 'danger', variant: 'solid' };
  if (p >= 500) return { label: 'Very urgent', tone: 'danger', variant: 'soft' };
  if (p >= URGENT_PRIORITY) return { label: 'Urgent', tone: 'warning', variant: 'soft' };
  return null;
}

// ── Waiting time alerts ──────────────────────────────────────────────────────

/** Past the limits the business set for this service. The server checks every minute. */
export function getWaitAlert(v: AnyFixMe): { label: string; tone: StatusTone } | null {
  if (!['WAITING', 'CHECKED_IN'].includes(v?.currentState) || v.serviceStart) return null;
  if (v.slaStatus === 'BREACHED') return { label: 'Waiting too long', tone: 'danger' };
  if (v.slaStatus === 'WARNING') return { label: 'Long wait', tone: 'warning' };
  return null;
}

// ── Late / no-show ───────────────────────────────────────────────────────────

export interface LateInfo {
  isLate: true;
  type: 'APPOINTMENT' | 'WALK_IN';
  minsOverdue: number;
  timeStr: string;
}

/** Set when the customer never arrived and the visit is eligible for No-Show. */
export function getLateInfo(visit: AnyFixMe, tz?: string): LateInfo | null {
  if (!visit) return null;
  if (['COMPLETED', 'CANCELLED', 'NO_SHOW', 'IN_SERVICE', 'SERVING'].includes(visit.currentState)) return null;
  const now = Date.now();

  if (visit.scheduledTime) {
    const sched = new Date(visit.scheduledTime).getTime();
    const hasCheckedIn = !!(visit.checkInTime || visit.actualArrival || visit.currentState === 'CHECKED_IN');
    if (!hasCheckedIn && now > sched) {
      return {
        isLate: true,
        type: 'APPOINTMENT',
        minsOverdue: Math.max(1, Math.floor((now - sched) / 60000)),
        timeStr: formatAppointmentTime(visit.scheduledTime, tz) || 'scheduled slot',
      };
    }
  }

  if (!visit.scheduledTime && (visit.currentState === 'CREATED' || visit.currentState === 'SCHEDULED')) {
    const mins = Math.floor((now - new Date(visit.createdAt).getTime()) / 60000);
    if (mins >= 15 && !visit.checkInTime) {
      return { isLate: true, type: 'WALK_IN', minsOverdue: mins, timeStr: 'check-in window' };
    }
  }
  return null;
}

/** Customer is being served, or a journey step is active after arrival. */
export function isEffectivelyInService(visit: AnyFixMe, late: LateInfo | null, prog: StepProgression): boolean {
  const stepActive = Boolean(prog.current && ['ACTIVE', 'IN_PROGRESS'].includes(prog.current.status));
  return (
    !['SCHEDULED', 'CREATED', 'CANCELLED', 'NO_SHOW', 'COMPLETED'].includes(visit.currentState) &&
    !late &&
    (['IN_SERVICE', 'SERVING'].includes(visit.currentState) ||
      (stepActive && !!(visit.checkInTime || visit.actualArrival || visit.serviceStart)))
  );
}

/** Seconds a visit has been waiting since arrival (null when it has not arrived). */
export function getWaitSeconds(v: AnyFixMe): number | null {
  const start =
    v.waitingStart || v.checkInTime || v.checkedInAt || v.actualArrival || v.arrivalTime || v.createdAt;
  if (!start) return null;
  return Math.max(0, Math.floor((Date.now() - new Date(start).getTime()) / 1000));
}

// ── Primary action ───────────────────────────────────────────────────────────

export interface PrimaryAction {
  kind: 'checkin' | 'start' | 'advance' | 'complete' | 'pay' | 'none';
  label: string;
  /** Start needs the QR / override dialog because the stage asks for a scan. */
  needsScan: boolean;
  /** Stage to mark done when `kind` is `advance`. */
  stepId?: string;
}

/** The one next thing staff do for a visit: start, move to the next stage, or complete. */
export function getPrimaryAction(visit: AnyFixMe): PrimaryAction {
  const none: PrimaryAction = { kind: 'none', label: '', needsScan: false };
  if (!visit || visit.isToken || isClosedState(visit.currentState) || isPureAppointment(visit)) return none;
  // Booked ahead and not arrived yet: the first click is Check in (-> waiting), never a jump to service.
  if (visit.currentState === 'SCHEDULED' || visit.currentState === 'CREATED') {
    return { kind: 'checkin', label: 'Check in', needsScan: false };
  }
  if (getAwaitingPayment(visit)) return { kind: 'pay', label: 'Take payment', needsScan: false };
  const prog = getStepProgression(visit);
  const inService = isEffectivelyInService(visit, getLateInfo(visit), prog);
  if (!inService) {
    const stage = prog.activeIndex > 0 && prog.current?.name ? String(prog.current.name) : null;
    return {
      kind: 'start',
      label: stage ? `Start ${stage}` : 'Start',
      needsScan: Boolean(prog.current?.id && prog.current?.templateStep?.requiresQrScan),
    };
  }
  if (prog.next && prog.current?.id) {
    return { kind: 'advance', label: `Next: ${prog.next.name || 'stage'}`, needsScan: false, stepId: prog.current.id };
  }
  return { kind: 'complete', label: 'Complete', needsScan: false };
}

/**
 * A booking that already has a visit opens as that visit, so the drawer loads
 * the real record and its actions reach it. Booking state is dropped: the
 * visit's own state is the live one.
 */
export function openRecord(item: AnyFixMe): AnyFixMe {
  const visitId = appointmentVisit(item?.visits, item?.scheduledStart)?.id;
  if (!visitId) {
    // A raw appointment record has no visit to load: say so, or the drawer
    // asks /visits/:id for an appointment id.
    return item?.scheduledStart && !item._type ? { ...item, _type: 'Appointment' } : item;
  }
  const { visits: _visits, status: _status, currentState: _state, updatedAt: _updated, ...rest } = item;
  return { ...rest, id: visitId, appointmentId: item.id, _type: 'Visit' };
}

/** Of an appointment's visits: a live one before a closed one, then the one nearest its time. */
function appointmentVisit(visits: AnyFixMe[] | undefined, start?: string): AnyFixMe | undefined {
  const at = start ? new Date(start).getTime() : NaN;
  const gap = (v: AnyFixMe) => {
    const ms = Math.abs(new Date(v.scheduledTime).getTime() - at);
    return Number.isNaN(ms) ? Number.MAX_SAFE_INTEGER : ms;
  };
  const closed = (v: AnyFixMe) => Number(Boolean(v.currentState) && isClosedState(v.currentState));
  return [...(visits ?? [])].sort((a, b) => closed(a) - closed(b) || gap(a) - gap(b))[0];
}
