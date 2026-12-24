import { cn } from '@/lib/utils';
import { Badge, EmptyState, StatusBadge } from '@/components/ui';
import type { VisitActionsController } from '@/components/visit-sheet/useVisitActions';
import { formatMinutesShort, getLateInfo, getTicketLabel, getTriageBadge, getVisitName, getVisitPayChip, getWaitAlert, isClosedState } from '@/components/visit-sheet/helpers';
import { CardActions, timeLabel } from './BoardCard';
import { partyText, stageProgressLabel } from './board-model';
import { useLocation } from '@/components/LocationContext';
import { locationZone } from '@/lib/branch-time';
import { pendingState } from '@/lib/offline/action-queue';
import { deskState } from '@/lib/called';

/** Dense table for busy days, with the same one-click actions as the cards. */
export function ListView({
  items,
  controller,
  onOpen,
  selectedId,
  note,
}: {
  items: AnyFixMe[];
  controller: VisitActionsController;
  onOpen: (visit: AnyFixMe) => void;
  selectedId?: string | null;
  /** Shown above the table, e.g. "Showing 500 of 640". */
  note?: string | null;
}) {
  const { allowedLocations, activeLocationId } = useLocation();
  if (items.length === 0) {
    return <EmptyState title="Nobody here yet" description="New walk-ins and bookings for today show up here." />;
  }
  return (
    <div className="min-h-0 flex-1 overflow-auto p-3">
      {note && <p className="mb-2 text-xs text-on-surface-variant">{note}</p>}
      <table className="w-full min-w-[44rem] border-separate border-spacing-0 text-sm">
        <thead className="sticky top-0 z-10 bg-canvas text-left text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
          <tr>
            <th className="px-3 py-2">Ticket</th>
            <th className="px-3 py-2">Customer</th>
            <th className="px-3 py-2">Service</th>
            <th className="px-3 py-2">Status</th>
            <th className="px-3 py-2">When</th>
            <th className="px-3 py-2">Pay</th>
            <th className="px-3 py-2 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {items.map((v) => {
            const tz = locationZone(allowedLocations, v.locationId, activeLocationId);
            const pay = getVisitPayChip(v);
            const urgent = isClosedState(v.currentState) ? null : getTriageBadge(v);
            const wait = getWaitAlert(v);
            const late = getLateInfo(v, tz);
            const runningLateMins = (v.metadata as AnyFixMe)?.runningLate?.minutes as number | undefined;
            const stage = stageProgressLabel(v);
            return (
              <tr
                key={v.id}
                onClick={() => onOpen(v)}
                className={cn(
                  'cursor-pointer border-b border-border bg-card hover:bg-surface-container-low',
                  selectedId === v.id && 'bg-primary/5',
                )}
              >
                <td className="border-b border-border px-3 py-2 font-mono text-xs text-on-surface-variant">
                  {getTicketLabel(v)}
                </td>
                <td className="max-w-48 truncate border-b border-border px-3 py-2 font-semibold text-on-surface">
                  <button type="button" className="cursor-pointer truncate text-left" onClick={() => onOpen(v)}>
                    {getVisitName(v, 'Walk-in')}
                  </button>
                </td>
                <td className="max-w-44 truncate border-b border-border px-3 py-2 text-on-surface-variant">
                  {v.service?.name || 'Visit'}
                  {partyText(v)}
                  {v.staff?.name ? ` · with ${v.staff.name}` : ''}
                  {stage ? ` · ${stage}` : ''}
                </td>
                <td className="border-b border-border px-3 py-2">
                  <span className="flex flex-wrap items-center gap-1">
                    <StatusBadge status={deskState({ ...v, currentState: v.currentState || v.status })} size="sm" />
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
                    {pendingState(v) && (
                      <Badge tone={pendingState(v)?.refused ? 'danger' : 'warning'} size="sm">
                        {pendingState(v)?.refused ? 'Not applied, needs a look' : 'Waiting to send'}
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
                  </span>
                </td>
                <td className="whitespace-nowrap border-b border-border px-3 py-2 text-xs text-on-surface-variant">
                  {timeLabel(v, locationZone(allowedLocations, v.locationId, activeLocationId))}
                </td>
                <td className="border-b border-border px-3 py-2">
                  {pay && (
                    <Badge tone={pay.tone} size="sm" dot>
                      {pay.label}
                    </Badge>
                  )}
                </td>
                <td className="border-b border-border px-3 py-2" onClick={(e) => e.stopPropagation()}>
                  <span className="flex justify-end">
                    <CardActions visit={v} controller={controller} compact />
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
