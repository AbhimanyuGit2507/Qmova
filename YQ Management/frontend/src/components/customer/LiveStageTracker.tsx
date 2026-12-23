import { getLocale, msg, tr, useLanguage } from '@/lib/i18n';
import React from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  CalendarClock,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  PauseCircle,
  RefreshCw,
  Timer,
  WifiOff,
} from 'lucide-react';
import { Button, Notice } from '@/components/ui';
import type { SyncConnectionState } from '@/hooks/useResilientVisitSync';
import { isOrdering, stageProgress } from '@/lib/stage-progress';

export interface LiveStageTrackerProps {
  currentState: string;
  position?: number;
  estimatedWaitTime?: number;
  ewtSeconds?: number | null;
  counterName?: string | null;
  staffName?: string | null;
  isQueuePaused?: boolean;
  scheduledTime?: string | null;
  timezone?: string;
  visitSteps?: Array<{
    id: string;
    name: string;
    type?: string;
    status: string;
  }>;
  connectionState: SyncConnectionState;
  secondsAgo: number;
  isRefreshing?: boolean;
  onManualRefresh?: () => void;
  onConfirmCheckIn?: () => void;
  isCheckingIn?: boolean;
  checkInError?: string;
  geofenceRequired?: boolean;
  bookNewHref?: string;
  lookupHref?: string;
  /** Running-late heads-up (5/10/15/30 min); shown while scheduled or waiting. */
  onRunningLate?: (minutes: number) => void;
  runningLateMinutes?: number | null;
  isSendingLate?: boolean;
  /** Waiting walk-in only: switch to a booked time instead of waiting. */
  onConvertToBooking?: () => void;
}

const RUNNING_LATE_OPTIONS = [5, 10, 15, 30];

const STANDARD_STAGES = [
  { id: 'BOOKED', label: msg('Booked') },
  { id: 'CHECKED_IN', label: msg('Checked In') },
  { id: 'WAITING', label: msg('Waiting') },
  { id: 'UP_NEXT', label: msg('Up Next') },
  { id: 'SERVING', label: msg('Now Serving') },
  { id: 'COMPLETED', label: msg('Done') },
];

function resolveStandardStageIndex(state: string, position: number): number {
  const s = (state || '').toUpperCase();
  if (s === 'COMPLETED') return 5;
  if (s === 'CALLED' || s === 'IN_SERVICE' || s === 'ASSIGNED') return 4;
  if ((s === 'WAITING' || s === 'CHECKED_IN' || s === 'ON_HOLD') && position === 1) return 3;
  if (s === 'WAITING' || s === 'ON_HOLD') return 2;
  if (s === 'CHECKED_IN') return 1;
  return 0;
}

function formatRemainingTime(ewtSeconds?: number | null, estimatedWaitTime?: number): string {
  if (typeof ewtSeconds === 'number' && ewtSeconds > 0) {
    const mins = Math.floor(ewtSeconds / 60);
    const secs = ewtSeconds % 60;
    if (mins >= 60) {
      const h = Math.floor(mins / 60);
      const remM = mins % 60;
      return `${h}h ${remM}m`;
    }
    return mins > 0 ? `~${mins}m ${String(secs).padStart(2, '0')}s` : `${secs}s`;
  }
  if (typeof estimatedWaitTime === 'number' && estimatedWaitTime > 0) {
    return tr('{m} min', { m: `~${estimatedWaitTime}` });
  }
  return tr('Shortly');
}

export const LiveStageTracker: React.FC<LiveStageTrackerProps> = ({
  currentState,
  position = 0,
  estimatedWaitTime,
  ewtSeconds,
  counterName,
  staffName,
  isQueuePaused = false,
  scheduledTime,
  timezone,
  visitSteps = [],
  connectionState,
  secondsAgo,
  isRefreshing = false,
  onManualRefresh,
  onConfirmCheckIn,
  isCheckingIn = false,
  checkInError,
  geofenceRequired = false,
  bookNewHref = '/booking',
  lookupHref = '/customer/lookup',
  onRunningLate,
  runningLateMinutes,
  isSendingLate = false,
  onConvertToBooking,
}) => {
  const s = (currentState || 'WAITING').toUpperCase();
  const isServing = s === 'CALLED' || s === 'IN_SERVICE' || s === 'ASSIGNED';
  const isUpNext = !isServing && !isQueuePaused && (s === 'WAITING' || s === 'CHECKED_IN') && position === 1;
  const isWaiting = s === 'WAITING' || s === 'CHECKED_IN' || s === 'ON_HOLD';
  const isScheduled = s === 'SCHEDULED' || s === 'CREATED';
  const isCompleted = s === 'COMPLETED';
  const progress = stageProgress(visitSteps);
  const ordering = s !== 'CALLED' && isOrdering(visitSteps);
  const isTerminated = s === 'CANCELLED' || s === 'MISSED' || s === 'NO_SHOW' || s === 'ABANDONED';

  const stageIdx = resolveStandardStageIndex(s, position);

  const language = useLanguage();
  const scheduledFormatted = React.useMemo(() => {
    if (!scheduledTime) return null;
    const d = new Date(scheduledTime);
    if (Number.isNaN(d.getTime())) return null;
    try {
      return d.toLocaleString(getLocale(), {
        dateStyle: 'medium',
        timeStyle: 'short',
        ...(timezone ? { timeZone: timezone } : {}),
      });
    } catch {
      return d.toLocaleString();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the date follows the language
  }, [scheduledTime, timezone, language]);

  const scheduledZoneShort = React.useMemo(() => {
    if (!scheduledTime || !timezone) return null;
    try {
      return (
        new Intl.DateTimeFormat('en-US', {
          timeZone: timezone,
          timeZoneName: 'short',
        })
          .formatToParts(new Date(scheduledTime))
          .find((p) => p.type === 'timeZoneName')?.value || null
      );
    } catch {
      return null;
    }
  }, [scheduledTime, timezone]);

  const [nowMs, setNowMs] = React.useState(0);
  React.useEffect(() => {
    const tick = () => setNowMs(Date.now());
    const init = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 60_000);
    return () => {
      window.clearTimeout(init);
      window.clearInterval(id);
    };
  }, []);

  const isOverdueSlot = Boolean(
    isScheduled && scheduledTime && nowMs > new Date(scheduledTime).getTime(),
  );

  const syncLabel =
    connectionState === 'paused'
      ? isCompleted
        ? tr('Completed')
        : tr('Ticket Closed')
      : connectionState === 'offline'
        ? tr('Offline')
        : connectionState === 'reconnecting'
          ? tr('Reconnecting…')
          : secondsAgo < 2
            ? tr('Live • Just updated')
            : tr('Live • Updated {secondsAgo}s ago', { secondsAgo });

  const syncTone =
    connectionState === 'offline'
      ? 'bg-danger-soft text-danger border-danger/25'
      : connectionState === 'reconnecting'
        ? 'bg-warning-soft text-warning border-warning/25'
        : connectionState === 'paused'
          ? 'bg-surface-container text-on-surface-variant border-border'
          : 'bg-success-soft text-success border-success/25';

  return (
    <section
      aria-label={tr('Live ticket progress')}
      className="space-y-4"
    >
      {/* Honest Sync Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="status"
          aria-live="polite"
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${syncTone}`}
        >
          {connectionState === 'offline' ? (
            <WifiOff className="size-3.5" aria-hidden="true" />
          ) : (
            <span
              className={`size-2 rounded-full ${
                connectionState === 'live'
                  ? 'bg-success motion-safe:animate-pulse'
                  : connectionState === 'reconnecting'
                    ? 'bg-warning motion-safe:animate-pulse'
                    : 'bg-on-surface-variant'
              }`}
              aria-hidden="true"
            />
          )}
          <span>{syncLabel}</span>
        </div>

        {onManualRefresh && !isCompleted && !isTerminated && (
          <button
            type="button"
            onClick={onManualRefresh}
            disabled={isRefreshing}
            aria-label={tr('Refresh ticket status')}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-on-surface hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw
              className={`size-3.5 ${isRefreshing ? 'motion-safe:animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{tr('Refresh')}</span>
          </button>
        )}
      </div>

      {/* Dynamic Urgency Hero Card (Maister's Psychology) */}
      {isServing ? (
        <div
          role="status"
          aria-live="assertive"
          className="rounded-2xl border-2 border-success bg-success-soft p-5 space-y-2 shadow-sm"
        >
          <div className="flex items-center gap-2 text-success font-extrabold text-sm uppercase tracking-wider">
            <span className="size-2.5 rounded-full bg-success motion-safe:animate-pulse" aria-hidden="true" />
            <span>{ordering ? tr('Ordering') : s === 'CALLED' ? tr('Now Serving Your Turn') : tr('Currently In Service')}</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-on-surface">
            {ordering ? tr('Choose your order') : tr('Proceed to {counterName}', { counterName: counterName || staffName || tr('the service desk') })}
          </h2>
          <p className="text-sm text-on-surface-variant">
            {ordering
              ? tr('Make your selection below and send it to the team.')
              : tr('A team member is ready for you now. Please show your pass if requested.')}
          </p>
        </div>
      ) : isQueuePaused ? (
        <div className="rounded-2xl border border-warning/40 bg-warning-soft p-5 space-y-2">
          <div className="flex items-center gap-2 text-warning font-bold text-sm">
            <PauseCircle className="size-5 shrink-0" aria-hidden="true" />
            <span>{`${tr('Queue Temporarily Paused — Your spot is held')}${position > 0 ? ` (#${position})` : ''}`}</span>
          </div>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            {tr('No need to rejoin or lose your place. Tracking will resume automatically once service continues.')}
          </p>
        </div>
      ) : isUpNext ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-warning/40 bg-warning-soft p-5 space-y-2 shadow-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-warning">
              <span className="size-2 rounded-full bg-warning motion-safe:animate-pulse" aria-hidden="true" />
              {tr('Up Next (#1 in line)')}
            </span>
            <span className="font-mono text-sm font-bold text-on-surface tabular-nums">
              {formatRemainingTime(ewtSeconds, estimatedWaitTime)}
            </span>
          </div>
          <h2 className="text-xl font-extrabold text-on-surface">
            {tr("You're next — please head near the service desk")}
          </h2>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            {tr("Keep your pass handy — you'll be called any moment.")}
          </p>
        </div>
      ) : isWaiting ? (
        <div className="rounded-2xl border border-border bg-card p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                {s === 'CHECKED_IN' ? tr('Checked In · Queue Position') : tr('Current Queue Position')}
              </span>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span className="text-3xl sm:text-4xl font-black font-mono text-on-surface tabular-nums">
                  {position > 0 ? `#${position}` : tr('In Line')}
                </span>
                {position > 1 && (
                  <span className="text-xs text-on-surface-variant">
                    {tr('({position} ahead of you)', { position: position - 1 })}
                  </span>
                )}
              </div>
            </div>
            <div className="text-right">
              <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant block">
                {tr('Est. Wait')}
              </span>
              <span className="text-lg sm:text-xl font-extrabold font-mono text-on-surface tabular-nums">
                {formatRemainingTime(ewtSeconds, estimatedWaitTime)}
              </span>
            </div>
          </div>
          <p className="text-xs sm:text-sm text-on-surface-variant border-t border-border/70 pt-2.5">
            {tr("Feel free to step away nearby — we'll alert you before your turn.")}
          </p>
        </div>
      ) : isScheduled ? (
        <div
          className={`rounded-2xl border p-5 space-y-3 shadow-xs ${
            isOverdueSlot ? 'border-warning/50 bg-warning-soft/50' : 'border-border bg-card'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider ${
                  isOverdueSlot ? 'text-warning' : 'text-info'
                }`}
              >
                <Clock className="size-3.5" aria-hidden="true" />
                {isOverdueSlot ? tr('Slot Time Passed · Action Needed') : tr('Appointment')}
              </span>
              <h2 className="text-lg sm:text-xl font-extrabold text-on-surface">
                {scheduledFormatted || tr('Confirmed upcoming slot')}
                {scheduledZoneShort ? (
                  <span className="ml-1.5 text-xs font-semibold text-on-surface-variant">
                    ({scheduledZoneShort})
                  </span>
                ) : null}
              </h2>
              <p className="text-xs sm:text-sm text-on-surface-variant">
                {isOverdueSlot
                  ? tr('Your scheduled slot has started. If you have arrived, tap Check In below; otherwise notify the team or reschedule before automatic no-show.')
                  : tr('When you arrive at the venue, tap check-in below to join the active queue.')}
              </p>
            </div>
          </div>

          {geofenceRequired && (
            <p className="flex items-center gap-1.5 text-xs text-on-surface-variant bg-surface-container-low rounded-lg px-3 py-2 border border-border">
              <MapPin className="size-3.5 shrink-0 opacity-75" aria-hidden="true" />
              <span>{tr('On-site location verification is required by this branch upon check-in.')}</span>
            </p>
          )}

          {checkInError && <Notice tone="danger">{checkInError}</Notice>}

          {onConfirmCheckIn && (
            <Button
              type="button"
              size="lg"
              block
              loading={isCheckingIn}
              onClick={onConfirmCheckIn}
              className="min-h-12 font-bold"
              style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
            >
              <Navigation className="size-4" aria-hidden="true" />
              {tr("I've Arrived • Check In")}
            </Button>
          )}
        </div>
      ) : isTerminated ? (
        <div className="rounded-2xl border border-border bg-card p-5 space-y-4 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-danger-soft text-danger">
              <AlertCircle className="size-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-on-surface">
                {s === 'CANCELLED'
                  ? tr('Booking Cancelled')
                  : s === 'MISSED' || s === 'NO_SHOW'
                    ? tr('Turn Missed')
                    : tr('Visit Closed')}
              </h2>
              <p className="text-xs sm:text-sm text-on-surface-variant mt-0.5">
                {s === 'CANCELLED'
                  ? tr('This booking has been cancelled.')
                  : s === 'MISSED' || s === 'NO_SHOW'
                    ? tr('This ticket was marked missed. Book a fresh time or rejoin the walk-in queue below.')
                    : tr('This ticket session is no longer active.')}
              </p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <Link
              href={bookNewHref}
              className="flex-1 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold shadow-xs"
              style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
            >
              <CalendarPlus className="size-4" aria-hidden="true" />
              {tr('Book a New Visit')}
            </Link>
            <Link
              href={lookupHref}
              className="flex-1 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-surface-container-low px-4 text-sm font-semibold text-on-surface hover:bg-surface-container transition-colors"
            >
              {tr('Find Another Ticket')}
            </Link>
          </div>
        </div>
      ) : null}

      {(isScheduled || isWaiting) && !isServing && (onRunningLate || onConvertToBooking) && (
        <div className="rounded-2xl border border-border bg-card p-4 space-y-3 shadow-xs">
          {onRunningLate && (
            <div className="space-y-2">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-on-surface">
                <Timer className="size-4 shrink-0 text-on-surface-variant" aria-hidden="true" />
                {runningLateMinutes
                  ? tr("We told the team you're about {runningLateMinutes} min late", { runningLateMinutes })
                  : tr('Running late? Let the team know')}
              </p>
              <div className="grid grid-cols-4 gap-2" role="group" aria-label={tr('How late are you running?')}>
                {RUNNING_LATE_OPTIONS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    disabled={isSendingLate}
                    aria-pressed={runningLateMinutes === m}
                    onClick={() => onRunningLate(m)}
                    className={`min-h-11 rounded-lg border text-base sm:text-sm font-semibold transition-colors disabled:opacity-60 ${
                      runningLateMinutes === m
                        ? 'border-warning bg-warning-soft text-warning'
                        : 'border-border bg-surface-container-low text-on-surface hover:bg-surface-container'
                    }`}
                  >
                    {tr('{m} min', { m })}
                  </button>
                ))}
              </div>
            </div>
          )}
          {onConvertToBooking && (
            <Button
              type="button"
              variant="outline"
              size="lg"
              block
              onClick={onConvertToBooking}
              className="min-h-11"
            >
              <CalendarClock className="size-4" aria-hidden="true" />
              {tr('Wait too long? Book a time instead')}
            </Button>
          )}
        </div>
      )}

      {/* Finite Directional Stage Stepper */}
      {!isTerminated && (
        <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
          {visitSteps.length > 0 ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                  {tr('Service Progress ({done} of {total} complete)', { done: progress.done, total: progress.total })}
                </p>
                <span className="text-[11px] font-bold font-mono text-primary">
                  {progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0}%`,
                    backgroundColor: 'var(--brand)',
                  }}
                />
              </div>
              <ol className="space-y-2">
                {progress.stages.map((st, idx) => {
                  const done = st.status === 'DONE';
                  const active = st.status === 'ACTIVE' || st.status === 'IN_PROGRESS';
                  const skipped = st.status === 'SKIPPED';
                  return (
                    <li
                      key={st.id}
                      className={`flex items-center gap-3 rounded-xl px-3 py-2 border text-xs sm:text-sm ${
                        active
                          ? 'border-primary/40 bg-brand-soft/60 font-bold text-on-surface'
                          : done
                            ? 'border-border/70 bg-surface-container-low text-on-surface-variant'
                            : 'border-transparent text-on-surface-variant opacity-80'
                      }`}
                    >
                      <span
                        className={`flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                          done
                            ? 'bg-success-soft text-success'
                            : active
                              ? 'shadow-xs'
                              : 'bg-surface-container text-on-surface-variant'
                        }`}
                        style={
                          active
                            ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }
                            : undefined
                        }
                      >
                        {done ? <Check className="size-3.5" aria-hidden="true" /> : idx + 1}
                      </span>
                      <span className="truncate flex-1">{st.name}</span>
                      <span className="text-[11px] font-mono uppercase shrink-0">
                        {done ? tr('Done') : skipped ? tr('Skipped') : active ? tr('Active') : tr('Upcoming')}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">
                {tr('Live Stage')}
              </p>
              <ol className="grid grid-cols-3 sm:grid-cols-6 gap-2" aria-label={tr('Visit stages')}>
                {STANDARD_STAGES.map((stage, idx) => {
                  const done = idx < stageIdx || (isCompleted && idx <= 5);
                  const current = idx === stageIdx && !isCompleted;
                  return (
                    <li
                      key={stage.id}
                      className={`flex items-center gap-1.5 rounded-xl border px-2 py-2 text-[11px] font-semibold ${
                        current
                          ? 'border-transparent shadow-xs font-bold'
                          : done
                            ? 'border-success/25 bg-success-soft/60 text-success'
                            : 'border-border bg-surface-container-low text-on-surface-variant opacity-65'
                      }`}
                      style={
                        current
                          ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }
                          : undefined
                      }
                    >
                      {done ? (
                        <CheckCircle2 className="size-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <span className="size-1.5 rounded-full bg-current shrink-0" aria-hidden="true" />
                      )}
                      <span className="truncate">{tr(stage.label)}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

