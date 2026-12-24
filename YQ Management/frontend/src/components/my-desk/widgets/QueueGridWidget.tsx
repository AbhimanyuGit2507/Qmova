import { isRecentlyCalled, deskState } from '../../../lib/called';
import React, { useMemo, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle, RefreshCw, Users, Search } from 'lucide-react';
import { Badge, Button, EmptyState, Input, Skeleton, StatusBadge } from '@/components/ui';
import { useNow } from '@/lib/use-now';
import { LoadProblem } from '../../offline/LoadProblem';
import { pendingState } from '@/lib/offline/action-queue';
import { useMyDesk } from '../MyDeskContext';
import { useDeskVisits } from '../queries';
import { getStepProgression, getTriageBadge, getWaitAlert } from '../../visit-sheet/helpers';

const PANEL = 'flex h-full flex-col rounded-xl border border-border bg-card p-5 text-card-foreground shadow-sm';

type QueueFilter = 'ALL' | 'WAITING' | 'CALLED' | 'IN_SERVICE';

export const QueueGridWidget = () => {
  const { activeVisit, setActiveVisit, completeVisitWithPaymentCheck } = useMyDesk();
  const now = useNow();
  const { data: activeVisits = [], isLoading, unavailable, isFetching, refetch } = useDeskVisits(12000);
  const [bumpingId, setBumpingId] = useState<string | null>(null);
  const [filter, setFilter] = useState<QueueFilter>('ALL');
  const [search, setSearch] = useState('');

  const handleBump = async (e: React.MouseEvent, visit: { id: string; customer?: { name?: string }; customerName?: string; displayId?: string; ticketNumber?: string }) => {
    e.stopPropagation();
    setBumpingId(visit.id);
    try {
      await completeVisitWithPaymentCheck(visit);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'Failed to complete visit');
    } finally {
      setBumpingId(null);
    }
  };

  const getWaitMinutes = (since: string) => Math.max(0, Math.floor((now - new Date(since).getTime()) / 60000));

  const filteredVisits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return activeVisits.filter((visit) => {
      const state = deskState(visit);
      if (
        filter === 'WAITING' &&
        !['WAITING', 'CHECKED_IN', 'ON_HOLD', 'ASSIGNED', 'SCHEDULED', 'CREATED', 'QUEUED'].includes(state)
      ) {
        return false;
      }
      if (filter === 'CALLED' && state !== 'CALLED') return false;
      if (filter === 'IN_SERVICE' && state !== 'IN_SERVICE') return false;
      if (q) {
        const hay = [
          visit.displayId,
          visit.ticketNumber,
          visit.tokenNumber,
          visit.customerName,
          visit.customer?.name,
          visit.service?.name,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeVisits, filter, search]);

  if (unavailable) {
    return (
      <div className={PANEL}>
        <LoadProblem what="the queue" onRetry={() => void refetch()} retrying={isFetching} />
      </div>
    );
  }

  if (isLoading) {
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
      <div className="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <h3 className="text-headline-sm font-bold">Live queue</h3>
          <Badge tone="neutral">{activeVisits.length} active</Badge>
        </div>

        <div className="flex items-center gap-1.5">
          {activeVisits.length > 0 && (
            <div className="flex flex-wrap items-center rounded-lg border border-border bg-surface-container-low p-0.5 text-xs font-medium">
              {(['ALL', 'WAITING', 'CALLED', 'IN_SERVICE'] as QueueFilter[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`cursor-pointer rounded-md px-2 py-1 transition-colors ${
                    filter === key
                      ? 'bg-card text-on-surface shadow-xs font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {key === 'ALL'
                    ? 'All'
                    : key === 'IN_SERVICE'
                    ? 'Serving'
                    : key.charAt(0) + key.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          )}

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
      </div>

      {activeVisits.length > 4 && (
        <div className="relative mb-3 shrink-0">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-on-surface-variant" />
          <Input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find a ticket or a name"
            aria-label="Filter the queue"
            className="h-8 pl-8 text-xs"
          />
        </div>
      )}

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {filteredVisits.length === 0 ? (
          <EmptyState
            icon={<CheckCircle aria-hidden />}
            title={activeVisits.length === 0 ? 'Nobody waiting' : 'No matching tickets'}
            description={
              activeVisits.length === 0
                ? 'New arrivals show up here by themselves.'
                : 'Change the filter or the search.'
            }
            className="py-12"
          />
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3">
            {filteredVisits.map((visit) => {
              const serving = visit.currentState === 'IN_SERVICE';
              const waitMins = getWaitMinutes((serving && visit.serviceStart) || visit.waitingStart || visit.createdAt);
              const isSelected = activeVisit?.id === visit.id;
              const urgent = getTriageBadge(visit);
              const wait = getWaitAlert(visit);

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
                      className="block w-full text-left outline-none cursor-pointer"
                    >
                      <span className="mb-2 flex items-start justify-between">
                        <span className="whitespace-nowrap text-headline-md font-bold tabular-nums tracking-tight">
                          {visit.displayId || visit.ticketNumber || visit.tokenNumber || '--'}
                        </span>
                        <Badge tone={wait?.tone ?? 'neutral'} className="tabular-nums">
                          {waitMins}m
                        </Badge>
                      </span>

                      <span className="block truncate text-body-md font-semibold">
                        {visit.customerName || visit.customer?.name || 'Walk-in guest'}
                      </span>
                      <span className="mt-0.5 block truncate text-body-sm text-on-surface-variant">
                        {visit.service?.name || 'Standard service'}
                      </span>

                      {urgent && (
                        <Badge tone={urgent.tone} variant={urgent.variant} size="sm" className="mr-1 mt-1">
                          {urgent.label}
                        </Badge>
                      )}
                      {wait && (
                        <Badge tone={wait.tone} size="sm" className="mr-1 mt-1">
                          {wait.label}
                        </Badge>
                      )}
                      {pendingState(visit) && (
                        <Badge tone="warning" size="sm" className="mt-1">
                          {pendingState(visit)?.refused ? 'Not applied, needs a look' : 'Waiting to send'}
                        </Badge>
                      )}
                      {visit.accompanyingGuests > 0 && (
                        <span className="mt-1 inline-flex items-center gap-1 text-body-sm text-on-surface-variant">
                          <Users className="size-3" aria-hidden /> {visit.accompanyingGuests + 1} people
                        </span>
                      )}
                    </button>

                    <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
                      <StatusBadge
                        status={isRecentlyCalled(visit.currentState, visit.metadata) ? 'CALLED' : visit.currentState}
                        size="sm"
                      />
                      {/* Only where one tap can't end a visit early. */}
                      {visit.currentState === 'IN_SERVICE' && getStepProgression(visit).openSteps <= 1 && (
                        <Button
                          variant="secondary"
                          size="sm"
                          loading={bumpingId === visit.id}
                          onClick={(e) => handleBump(e, visit)}
                        >
                          Done
                        </Button>
                      )}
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
