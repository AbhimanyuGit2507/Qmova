import { isRecentlyCalled } from '../../../lib/called';
import React, { useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle, RefreshCw, Flame, Users } from 'lucide-react';
import { Badge, Button, EmptyState, Skeleton, StatusBadge, type StatusTone } from '@/components/ui';
import { fetchApi } from '../../../lib/api';
import { useNow } from '@/lib/use-now';
import { useMyDesk } from '../MyDeskContext';
import { useDeskVisits } from '../queries';

const PANEL = 'flex h-full flex-col rounded-xl border border-border bg-card p-5 text-card-foreground shadow-sm';

const waitTone = (mins: number): StatusTone => (mins >= 20 ? 'danger' : mins >= 10 ? 'warning' : 'success');

export const QueueGridWidget = () => {
  const { activeVisit, setActiveVisit, refetchVisits } = useMyDesk();
  const now = useNow();
  const { data: activeVisits = [], isPending, isFetching, refetch } = useDeskVisits(12000);
  const [bumpingId, setBumpingId] = useState<string | null>(null);

  const handleBump = async (e: React.MouseEvent, visitId: string) => {
    e.stopPropagation();
    setBumpingId(visitId);
    try {
      await fetchApi(`/visits/${visitId}/complete`, { method: 'POST' });
      toast.success('Ticket marked completed');
      if (activeVisit?.id === visitId) setActiveVisit(null);
      refetchVisits();
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'Failed to complete visit');
    } finally {
      setBumpingId(null);
    }
  };

  const getWaitMinutes = (since: string) => Math.max(0, Math.floor((now - new Date(since).getTime()) / 60000));

  if (isPending) {
    return (
      <div className={PANEL} aria-busy="true">
        <Skeleton className="mb-4 h-6 w-1/4" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={PANEL}>
      <div className="mb-4 flex shrink-0 items-center justify-between">
        <div className="flex items-center gap-3">
          <h3 className="text-headline-sm font-bold">Live queue</h3>
          <Badge tone="neutral">{activeVisits.length} active</Badge>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Refresh queue"
          loading={isFetching}
          onClick={() => refetch()}
        >
          <RefreshCw className="size-4" aria-hidden />
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {activeVisits.length === 0 ? (
          <EmptyState
            icon={<CheckCircle aria-hidden />}
            title="All queues clear"
            description="No visitors are waiting."
            className="py-12"
          />
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
            {activeVisits.map((visit) => {
              const waitMins = getWaitMinutes(visit.waitingStart || visit.createdAt);
              const isSelected = activeVisit?.id === visit.id;
              const isUrgent = waitMins >= 20 || (visit.priority && visit.priority > 0);

              return (
                <li key={visit.id}>
                  <div
                    className={`flex h-full flex-col justify-between rounded-xl border p-4 transition-colors focus-within:ring-3 focus-within:ring-ring/50 ${
                      isSelected
                        ? 'border-primary bg-primary/5 ring-2 ring-primary/20'
                        : 'border-border bg-card hover:bg-surface-container-low'
                    }`}
                  >
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setActiveVisit(visit)}
                      className="block w-full text-left outline-none"
                    >
                      <span className="mb-2 flex items-start justify-between">
                        <span className="whitespace-nowrap text-headline-md font-bold tabular-nums tracking-tight">
                          {visit.displayId || visit.ticketNumber || visit.tokenNumber || '--'}
                        </span>
                        <Badge tone={waitTone(waitMins)} className="tabular-nums">
                          {isUrgent && <Flame className="size-3" aria-label="Urgent" />}
                          {waitMins}m
                        </Badge>
                      </span>

                      <span className="block truncate text-body-md font-semibold">
                        {visit.customerName || visit.customer?.name || 'Walk-in guest'}
                      </span>
                      <span className="mt-0.5 block truncate text-body-sm text-on-surface-variant">
                        {visit.service?.name || 'Standard service'}
                      </span>

                      {visit.accompanyingGuests > 0 && (
                        <span className="mt-1 inline-flex items-center gap-1 text-body-sm text-on-surface-variant">
                          <Users className="size-3" aria-hidden /> +{visit.accompanyingGuests} guests
                        </span>
                      )}
                    </button>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
                      <StatusBadge
                        status={isRecentlyCalled(visit.currentState, visit.metadata) ? 'CALLED' : visit.currentState}
                        size="sm"
                      />
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={bumpingId === visit.id}
                        onClick={(e) => handleBump(e, visit.id)}
                      >
                        Done
                      </Button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
};
