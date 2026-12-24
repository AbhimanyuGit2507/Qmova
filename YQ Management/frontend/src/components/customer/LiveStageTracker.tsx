import React from 'react';
import { CalendarClock, Check, MapPin, Navigation, RefreshCw, Timer, WifiOff } from 'lucide-react';
import { Button, Notice } from '@/components/ui';
import type { SyncConnectionState } from '@/hooks/useResilientVisitSync';
import { formatBranchTime } from '@/lib/branch-time';
import { getLocale, tr, useLanguage } from '@/lib/i18n';
import { isOrdering, stageProgress } from '@/lib/stage-progress';
import { earlyTurn, ticketMoment } from '@/lib/ticket-moment';
import { useNow } from '@/lib/use-now';
import { TicketHero } from './TicketHero';

export interface LiveStageTrackerProps {
  currentState: string;
  position?: number;
  estimatedWaitTime?: number;
  counterName?: string | null;
  staffName?: string | null;
  isQueuePaused?: boolean;
  /** Finished, but the bill is still open: what is left, already written out. */
  toPay?: string | null;
  scheduledTime?: string | null;
  timezone?: string;
  visitSteps?: Array<{
    id: string;
    name: string;
    type?: string;
    status: string;
    deferredUntil?: string | Date | null;
    templateStep?: { type?: string | null } | null;
  }>;
  connectionState: SyncConnectionState;
  secondsAgo: number;
  isRefreshing?: boolean;
  onManualRefresh?: () => void;
  onConfirmCheckIn?: () => void;
  isCheckingIn?: boolean;
  checkInError?: string;
  geofenceRequired?: boolean;
  /** Running-late heads-up (5/10/15/30 min); shown while scheduled or waiting. */
  onRunningLate?: (minutes: number) => void;
  runningLateMinutes?: number | null;
  isSendingLate?: boolean;
  /** Waiting walk-in only: switch to a booked time instead of waiting. */
  onConvertToBooking?: () => void;
}

const RUNNING_LATE_OPTIONS = [5, 10, 15, 30];

/** The open ticket: what happens now, what the customer can do about it, and the stages. */
export const LiveStageTracker: React.FC<LiveStageTrackerProps> = ({
  currentState,
  position = 0,
  estimatedWaitTime,
  counterName,
  staffName,
  isQueuePaused = false,
  toPay,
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
  onRunningLate,
  runningLateMinutes,
  isSendingLate = false,
  onConvertToBooking,
}) => {
  const language = useLanguage();
  const now = useNow();
  const progress = stageProgress(visitSteps);
  const activeIndex = progress.stages.findIndex((s) => s.status === 'ACTIVE' || s.status === 'UNLOCKED');
  const active = progress.stages[activeIndex];
  const turn = earlyTurn(scheduledTime, estimatedWaitTime ?? 0, now);
  const moment = ticketMoment({
    currentState,
    payAtDesk: Boolean(toPay),
    called: currentState === 'CALLED',
    ordering: isOrdering(visitSteps),
    paused: isQueuePaused,
    early: Boolean(turn),
    position,
  });
  const booked = moment === 'booked';
  // Part of the visit is done: they are here, and moving the booking makes no sense.
  const begun = progress.stages.some((s) => s.status === 'DONE');

  const when = React.useMemo(() => {
    const at = scheduledTime ? new Date(scheduledTime) : null;
    if (!at || Number.isNaN(at.getTime())) return null;
    return at.toLocaleString(getLocale(), {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      ...(timezone ? { timeZone: timezone } : {}),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the date follows the language
  }, [scheduledTime, timezone, language]);
  const overdue = booked && Boolean(scheduledTime) && now > new Date(scheduledTime as string).getTime();

  const [syncLabel, syncTone] =
    connectionState === 'offline'
      ? [tr('Offline'), 'text-danger']
      : connectionState === 'reconnecting'
        ? [tr('Reconnecting…'), 'text-warning']
        : [
            secondsAgo < 2 ? tr('Live • Just updated') : tr('Live • Updated {secondsAgo}s ago', { secondsAgo }),
            'text-on-surface-variant',
          ];

  return (
    <section aria-label={tr('Live ticket progress')} className="space-y-4">
      <TicketHero
        moment={moment}
        position={position}
        waitMinutes={estimatedWaitTime}
        toPay={toPay}
        when={when}
        turnAt={turn && formatBranchTime(turn, timezone)}
        upNext={begun ? progress.stages.find((s) => s.status !== 'DONE')?.name : null}
        goTo={counterName || staffName}
        stage={
          moment === 'serving' && active && progress.total > 1
            ? { name: active.name, number: activeIndex + 1, total: progress.total }
            : null
        }
      />

      <div className="flex items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${syncTone}`}>
          {connectionState === 'offline' ? (
            <WifiOff className="size-3.5" aria-hidden />
          ) : (
            <span
              className={`size-2 rounded-full ${connectionState === 'reconnecting' ? 'bg-warning' : 'bg-success'}`}
              aria-hidden
            />
          )}
          {syncLabel}
        </span>
        {onManualRefresh && (
          <button
            type="button"
            onClick={onManualRefresh}
            disabled={isRefreshing}
            aria-label={tr('Refresh ticket status')}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-on-surface hover:bg-surface-container cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`size-3.5 ${isRefreshing ? 'motion-safe:animate-spin' : ''}`} aria-hidden />
            {tr('Refresh')}
          </button>
        )}
      </div>

      {checkInError && <Notice tone="danger">{checkInError}</Notice>}
      {booked && onConfirmCheckIn && (
        <div className="space-y-2">
          <p className="text-sm text-on-surface-variant">
            {overdue
              ? tr("Your time has started. Tap below if you're here, or let the team know you're late.")
              : tr('Tap this when you arrive to join the line.')}
          </p>
          <Button
            type="button"
            size="lg"
            block
            loading={isCheckingIn}
            onClick={onConfirmCheckIn}
            className="min-h-12 font-bold"
            style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
          >
            <Navigation className="size-4" aria-hidden />
            {tr("I'm here")}
          </Button>
          {geofenceRequired && (
            <p className="flex items-center gap-1.5 text-xs text-on-surface-variant">
              <MapPin className="size-3.5 shrink-0" aria-hidden />
              {tr('We check your location to make sure you are at the branch.')}
            </p>
          )}
        </div>
      )}

      {onRunningLate && !begun && (
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-on-surface">
            <Timer className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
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
                className={`min-h-11 rounded-lg border text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer ${
                  runningLateMinutes === m
                    ? 'border-warning bg-warning-soft text-warning'
                    : 'border-border text-on-surface hover:bg-surface-container'
                }`}
              >
                {tr('{m} min', { m })}
              </button>
            ))}
          </div>
        </div>
      )}
      {onConvertToBooking && moment === 'waiting' && !begun && (
        <Button type="button" variant="outline" size="lg" block onClick={onConvertToBooking} className="min-h-11">
          <CalendarClock className="size-4" aria-hidden />
          {tr('Wait too long? Book a time instead')}
        </Button>
      )}

      {progress.total > 1 && moment !== 'pay' && (
        <ol className="border-t border-border pt-3" aria-label={tr('Visit stages')}>
          {progress.stages.map((stage, idx) => {
            const done = stage.status === 'DONE';
            const current = idx === activeIndex;
            return (
              <li key={stage.id} aria-current={current ? 'step' : undefined} className="flex gap-3 pb-3 last:pb-0">
                <span
                  className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    done ? 'bg-success-soft text-success' : 'bg-surface-container text-on-surface-variant'
                  }`}
                  style={current ? { backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' } : undefined}
                >
                  {done ? <Check className="size-3.5" aria-label={tr('Done')} /> : idx + 1}
                </span>
                <span className="min-w-0 flex-1 pt-0.5 text-sm">
                  <span className={current ? 'font-bold text-on-surface' : 'text-on-surface-variant'}>
                    {stage.name}
                  </span>
                  {current && stage.deferredUntil && (
                    <span className="block text-xs font-semibold text-on-surface">
                      {tr('Ready at about {time}', {
                        time: formatBranchTime(stage.deferredUntil, timezone),
                      })}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
};
