/**
 * One meaning per visit / appointment status, used by every screen.
 *
 *  info     booked or waiting (navy)
 *  call     it is their turn: just called (yellow, and nothing else is)
 *  warning  needs attention now: unpaid, awaiting approval (orange)
 *  success  being served (green)
 *  neutral  finished or cancelled (grey)
 *  danger   missed or no-show (red)
 */
export type StatusTone = 'info' | 'call' | 'warning' | 'success' | 'neutral' | 'danger';

export interface StatusMeta {
  label: string;
  tone: StatusTone;
  /** Draw attention (e.g. a customer has just been called). */
  pulse?: boolean;
}

const META: Record<string, StatusMeta> = {
  // Visit states
  CREATED: { label: 'Booked', tone: 'info' },
  SCHEDULED: { label: 'Booked', tone: 'info' },
  CHECKED_IN: { label: 'Checked in', tone: 'info' },
  WAITING: { label: 'Waiting', tone: 'info' },
  ASSIGNED: { label: 'Assigned', tone: 'info' },
  TRANSFERRED: { label: 'Transferred', tone: 'info' },
  ON_HOLD: { label: 'On hold', tone: 'warning' },
  CALLED: { label: 'Called', tone: 'call', pulse: true },
  PENDING_PAYMENT: { label: 'Awaiting payment', tone: 'warning' },
  IN_SERVICE: { label: 'In service', tone: 'success' },
  COMPLETED: { label: 'Done', tone: 'neutral' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
  ABANDONED: { label: 'Left', tone: 'neutral' },
  MISSED: { label: 'Missed', tone: 'danger' },
  NO_SHOW: { label: 'No-show', tone: 'danger' },
  // Appointment-only statuses
  CONFIRMED: { label: 'Confirmed', tone: 'info' },
  RESCHEDULED: { label: 'Rescheduled', tone: 'info' },
  PENDING_APPROVAL: { label: 'Needs approval', tone: 'warning' },
  PENDING_VERIFICATION: { label: 'Unverified', tone: 'warning' },
  IN_PROGRESS: { label: 'In service', tone: 'success' },
  SERVING: { label: 'In service', tone: 'success' },
  REJECTED: { label: 'Declined', tone: 'danger' },
  BLOCKED: { label: 'Blocked time', tone: 'neutral' },
};

export function getStatusMeta(status: string | null | undefined): StatusMeta {
  if (!status) return { label: 'Unknown', tone: 'neutral' };
  return (
    META[status] ?? {
      label: status
        .toLowerCase()
        .replace(/_/g, ' ')
        .replace(/^\w/, (c) => c.toUpperCase()),
      tone: 'neutral',
    }
  );
}

/** Tailwind classes for each tone, built on the theme's status tokens. */
export const TONE_CLASSES: Record<
  StatusTone,
  { soft: string; solid: string; outline: string; dot: string; text: string }
> = {
  info: {
    soft: 'bg-info-soft text-info',
    solid: 'bg-info text-white dark:text-zinc-950',
    outline: 'border-info/40 text-info',
    dot: 'bg-info',
    text: 'text-info',
  },
  call: {
    soft: 'bg-call text-call-foreground',
    solid: 'bg-call text-call-foreground',
    outline: 'border-call text-on-surface',
    dot: 'bg-call-foreground',
    text: 'text-on-surface',
  },
  warning: {
    soft: 'bg-warning-soft text-warning',
    solid: 'bg-warning text-white dark:text-zinc-950',
    outline: 'border-warning/40 text-warning',
    dot: 'bg-warning',
    text: 'text-warning',
  },
  success: {
    soft: 'bg-success-soft text-success',
    solid: 'bg-success text-white dark:text-zinc-950',
    outline: 'border-success/40 text-success',
    dot: 'bg-success',
    text: 'text-success',
  },
  neutral: {
    soft: 'bg-neutral-soft text-neutral',
    solid: 'bg-neutral text-white dark:text-zinc-950',
    outline: 'border-outline-variant text-neutral',
    dot: 'bg-outline',
    text: 'text-neutral',
  },
  danger: {
    soft: 'bg-danger-soft text-danger',
    solid: 'bg-danger text-white dark:text-zinc-950',
    outline: 'border-danger/40 text-danger',
    dot: 'bg-danger',
    text: 'text-danger',
  },
};

/**
 * Block colours for calendar entries, taken from the same tone as the status
 * badge so a booking looks the same on the calendar, the queue and the list.
 */
const CALENDAR_TONES: Record<StatusTone, { bg: string; border: string; accent: string; text: string; dot: string }> = {
  info: { bg: 'bg-info-soft', border: 'border-info/30', accent: 'border-l-info', text: 'text-info', dot: 'bg-info' },
  call: {
    bg: 'bg-call/25',
    border: 'border-call',
    accent: 'border-l-call',
    text: 'text-on-surface',
    dot: 'bg-call',
  },
  warning: {
    bg: 'bg-warning-soft',
    border: 'border-warning/30',
    accent: 'border-l-warning',
    text: 'text-warning',
    dot: 'bg-warning',
  },
  success: {
    bg: 'bg-success-soft',
    border: 'border-success/30',
    accent: 'border-l-success',
    text: 'text-success',
    dot: 'bg-success',
  },
  neutral: {
    bg: 'bg-neutral-soft',
    border: 'border-outline-variant',
    accent: 'border-l-outline',
    text: 'text-neutral',
    dot: 'bg-outline',
  },
  danger: {
    bg: 'bg-danger-soft',
    border: 'border-danger/30',
    accent: 'border-l-danger',
    text: 'text-danger',
    dot: 'bg-danger',
  },
};

export function getCalendarColors(status: string | null | undefined) {
  const { tone } = getStatusMeta(status);
  const colors = CALENDAR_TONES[tone];
  // Cancelled and missed entries stay visible but quiet.
  const quiet = status === 'CANCELLED' || status === 'NO_SHOW' || status === 'MISSED' || status === 'ABANDONED';
  return { ...colors, border: quiet ? `border-dashed ${colors.border}` : colors.border, tone };
}

/** One-line chip classes for the month/week grids. */
export function getStatusChipClasses(status: string | null | undefined): string {
  const { bg, border, text, tone } = getCalendarColors(status);
  return `border ${bg} ${text} ${border} ${tone === 'neutral' ? 'opacity-80' : ''}`.trim();
}
