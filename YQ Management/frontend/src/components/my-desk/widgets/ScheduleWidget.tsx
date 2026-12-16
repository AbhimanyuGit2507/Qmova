import React from 'react';
import { Calendar, Clock, RefreshCw } from 'lucide-react';
import { Button, EmptyState, Skeleton, StatusBadge } from '@/components/ui';
import { useNow } from '@/lib/use-now';
import { useLocation } from '@/components/LocationContext';
import { formatBranchDate, formatBranchTime, locationZone } from '@/lib/branch-time';
import { useDeskAppointments } from '../queries';

const PANEL = 'flex h-full flex-col rounded-xl border border-border bg-card p-5 text-card-foreground shadow-sm';

export const ScheduleWidget = () => {
  const now = useNow();
  const { allowedLocations, activeLocationId } = useLocation();
  const { data: appointments = [], isPending, isFetching, refetch } = useDeskAppointments();

  if (isPending) {
    return (
      <div className={PANEL} aria-busy="true">
        <Skeleton className="mb-4 h-6 w-1/3" />
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={PANEL}>
      <div className="mb-3 flex shrink-0 items-center justify-between">
        <div>
          <h3 className="text-headline-sm font-bold">Today&apos;s schedule</h3>
          <p className="text-body-sm text-on-surface-variant">
            {formatBranchDate(now, locationZone(allowedLocations, null, activeLocationId), {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
            })}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Refresh schedule"
          loading={isFetching}
          onClick={() => refetch()}
        >
          <RefreshCw className="size-4" aria-hidden />
        </Button>
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
        {appointments.length === 0 ? (
          <EmptyState
            icon={<Calendar aria-hidden />}
            title="No bookings today"
            description="Upcoming reservations will appear here."
            className="py-8"
          />
        ) : (
          appointments.map((appt) => {
            const startMs = new Date(appt.scheduledStart).getTime();
            const endMs = appt.scheduledEnd ? new Date(appt.scheduledEnd).getTime() : startMs + 1800000;
            const isPast = endMs < now;
            const isCurrent = startMs <= now && endMs >= now;

            const tz = locationZone(allowedLocations, appt.locationId, activeLocationId);

            return (
              <div
                key={appt.id}
                className={`rounded-lg border p-3 transition-colors ${
                  isCurrent
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                    : isPast
                      ? 'border-border bg-surface-container-low opacity-60'
                      : 'border-border bg-card'
                }`}
              >
                <div className="mb-1 flex items-start justify-between">
                  <div className="flex items-center gap-1.5 text-body-sm font-bold tabular-nums text-primary">
                    <Clock className="size-3.5" aria-hidden />
                    <span>
                      {formatBranchTime(appt.scheduledStart, tz)}
                      {appt.scheduledEnd && ` – ${formatBranchTime(appt.scheduledEnd, tz)}`}
                    </span>
                  </div>
                  <StatusBadge status={appt.status} size="sm" />
                </div>

                <div className="mt-1 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-body-md font-semibold">
                      {appt.customer?.name || appt.customerName || 'Registered client'}
                    </p>
                    <p className="truncate text-body-sm text-on-surface-variant">
                      {appt.service?.name || 'General consultation'}
                    </p>
                  </div>
                  {appt.location?.name && (
                    <span className="shrink-0 text-body-sm text-on-surface-variant">{appt.location.name}</span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
