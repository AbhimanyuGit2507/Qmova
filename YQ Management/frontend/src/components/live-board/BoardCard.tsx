import { Bell, UserRound } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge, Button, StatusBadge } from '@/components/ui';
import type { VisitActionsController } from '@/components/visit-sheet/useVisitActions';
import {
  formatAppointmentTime,
  formatMinutesShort,
  getLateInfo,
  getPrimaryAction,
  getStepProgression,
  getTicketLabel,
  getTriageBadge,
  getVisitName,
  getVisitPayChip,
  getWaitAlert,
  getWaitSeconds,
  getAwaitingPayment,
  isClosedState,
  isPureAppointment,
} from '@/components/visit-sheet/helpers';
import { isNotHereYet } from '@/components/visit-sheet/visit-facts';
import { partyText, flowColumnOf, stageProgressLabel } from './board-model';
import { useBranchZone } from '@/hooks/useBranchZone';
import { useLocation } from '@/components/LocationContext';
import { deskState } from '@/lib/called';
import { pendingState } from '@/lib/offline/action-queue';

/** "12m" / "1h 5m" */
const mins = (secs: number | null) => {
  if (secs === null) return '';
  const m = Math.floor(secs / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
};

/** When: booked start time, minutes waiting, minutes in service, or finish time. */
export function timeLabel(v: AnyFixMe, tz?: string): string {
  const col = flowColumnOf(v);
  if (col === 'booked') return (v.scheduledTime && formatAppointmentTime(v.scheduledTime, tz)) || 'Booked';
  if (col === 'done') return v.completedAt ? `Done ${formatAppointmentTime(v.completedAt, tz)}` : 'Done';
  if (getAwaitingPayment(v)) return 'Service done';
  if (col === 'inService') {
    const start = v.serviceStart || getStepProgression(v).current?.activatedAt;
    return start ? `${mins(Math.floor((Date.now() - new Date(start).getTime()) / 1000))} in service` : 'In service';
  }
  return `${mins(getWaitSeconds(v))} waiting`;
}

/** Bell (announce on TV and WhatsApp) and the one primary step. */
export function CardActions({
  visit,
  controller,
  compact = false,
}: {
  visit: AnyFixMe;
  controller: VisitActionsController;
  compact?: boolean;
}) {
  const state = visit.currentState || visit.status;
  if (visit.isToken || isPureAppointment(visit) || isClosedState(state)) return null;
  const primary = getPrimaryAction(visit);
  return (
    <div className={cn('flex items-center gap-2', !compact && 'mt-2.5')}>
      {!isNotHereYet(visit) && <Button
        variant="outline"
        size="icon-sm"
        aria-label="Announce on TV and WhatsApp"
        title="Announce on TV and WhatsApp"
        loading={controller.callingId === visit.id}
        onClick={(e) => {
          e.stopPropagation();
          controller.call(visit);
        }}
      >
        <Bell className="size-4" />
      </Button>}
      {primary.kind !== 'none' && (
        <Button
          size="sm"
          className={cn('min-w-0', !compact && 'flex-1')}
          variant={primary.kind === 'complete' ? 'success' : 'default'}
          loading={controller.startingId === visit.id || controller.completingId === visit.id}
          title={primary.needsScan ? 'This stage asks for a QR scan' : undefined}
          onClick={(e) => {
            e.stopPropagation();
            controller.runPrimary(visit);
          }}
        >
          <span className="truncate">{primary.label}</span>
        </Button>
      )}
    </div>
  );
}

export function BoardCard({
  visit,
  controller,
  onOpen,
  selected,
}: {
  visit: AnyFixMe;
  controller: VisitActionsController;
  onOpen: (visit: AnyFixMe) => void;
  selected?: boolean;
}) {
  const tz = useBranchZone(visit.locationId);
  const { allowedLocations, activeLocationId } = useLocation();
  // With every branch on one board, each card has to say which one it is.
  const branch =
    (!activeLocationId || activeLocationId === 'all') && allowedLocations.length > 1
      ? allowedLocations.find((l) => l.id === visit.locationId)?.name
      : undefined;
  const pay = getVisitPayChip(visit);
  const late = getLateInfo(visit, tz);
  const urgent = isClosedState(visit.currentState) ? null : getTriageBadge(visit);
  const wait = getWaitAlert(visit);
  const runningLateMins = (visit.metadata as AnyFixMe)?.runningLate?.minutes as number | undefined;
  // A finished or unpaid visit is no longer at a stage.
  const stage = flowColumnOf(visit) === 'done' || getAwaitingPayment(visit) ? null : stageProgressLabel(visit);
  const stageName = stage ? getStepProgression(visit).current?.name : null;
  const pending = pendingState(visit);
  const called = deskState(visit) === 'CALLED';

  return (
    <article
      data-testid={`visit-card-${visit.id}`}
      className={cn(
        'rounded-xl border border-border bg-card p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:border-primary/40 dark:shadow-none',
        selected && 'border-primary ring-2 ring-primary/20',
      )}
    >
      <button type="button" onClick={() => onOpen(visit)} className="block w-full cursor-pointer text-left">
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-semibold text-on-surface">{getVisitName(visit, 'Walk-in')}</span>
          <span className="shrink-0 font-mono text-xs text-on-surface-variant">{getTicketLabel(visit)}</span>
        </span>
        <span className="mt-0.5 block truncate text-xs text-on-surface-variant">
          {branch ? `${branch} · ` : ''}
          {visit.service?.name || 'Visit'}{partyText(visit)} · {timeLabel(visit, tz)}
        </span>
        {visit.staff?.name && (
          <span className="mt-0.5 flex items-center gap-1 text-xs text-on-surface-variant">
            <UserRound className="size-3 shrink-0" aria-hidden />
            <span className="truncate">With {visit.staff.name}</span>
          </span>
        )}
      </button>
      {(urgent || wait || called || pay || late || stage || runningLateMins || pending) && (
        <div className="mt-2 flex flex-wrap gap-1">
          {pending && (
            <Badge tone={pending.refused ? 'danger' : 'warning'} size="sm">
              {pending.refused ? 'Not applied, needs a look' : 'Waiting to send'}
            </Badge>
          )}
          {urgent && (
            <Badge tone={urgent.tone} variant={urgent.variant} size="sm">
              {urgent.label}
            </Badge>
          )}
          {wait && (
            <Badge tone={wait.tone} size="sm">
              {wait.label}
            </Badge>
          )}
          {called && <StatusBadge status="CALLED" size="sm" />}
          {stage && (
            <Badge tone="info" size="sm" className="max-w-full" title={stageName || undefined}>
              <span className="truncate">
                {stage}
                {stageName ? ` ${stageName}` : ' stages'}
              </span>
            </Badge>
          )}
          {pay && (
            <Badge tone={pay.tone} size="sm" dot>
              {pay.label}
            </Badge>
          )}
          {runningLateMins && (
            <Badge tone="info" size="sm">
              Says {runningLateMins} min late
            </Badge>
          )}
          {late && (
            <Badge tone="warning" size="sm">
              {formatMinutesShort(late.minsOverdue)} late
            </Badge>
          )}
        </div>
      )}
      <CardActions visit={visit} controller={controller} />
    </article>
  );
}
