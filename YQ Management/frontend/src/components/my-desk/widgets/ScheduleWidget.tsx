import React, { useMemo, useState } from 'react';
import { Calendar, Clock, RefreshCw, LogIn } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, EmptyState, Skeleton, StatusBadge } from '@/components/ui';
import { useNow } from '@/lib/use-now';
import { useLocation } from '@/components/LocationContext';
import { formatBranchDate, formatBranchTime, locationZone } from '@/lib/branch-time';
import { fetchApi } from '@/lib/api';
import { LoadProblem } from '../../offline/LoadProblem';
import { useMyDesk } from '../MyDeskContext';
import { useDeskAppointments, useDeskVisits } from '../queries';

const PANEL = 'flex h-full flex-col rounded-xl border border-border bg-card p-5 text-card-foreground shadow-sm';

export const ScheduleWidget = () => {
  const now = useNow();
  const { allowedLocations, activeLocationId } = useLocation();
  const { activeVisit, setActiveVisit, refetchVisits } = useMyDesk();
  const { data: appointments = [], isLoading, unavailable, isFetching, refetch } = useDeskAppointments();
  const { data: activeVisits = [] } = useDeskVisits();
  const [checkingInId, setCheckingInId] = useState<string | null>(null);

  const visitByAppointmentId = useMemo(() => {
    const map = new Map<string, { id: string; appointmentId?: string; displayId?: string; ticketNumber?: string; currentState?: string }>();
    for (const v of activeVisits) {
      if (v.appointmentId) map.set(v.appointmentId, v);
    }
    return map;
  }, [activeVisits]);

  const handleCheckIn = async (e: React.MouseEvent, appointmentId: string) => {
    e.stopPropagation();
    setCheckingInId(appointmentId);
    try {
      const visit = await fetchApi(`/visits/appointments/${appointmentId}/checkin`, {
        method: 'POST',
      });
      toast.success('Appointment checked in to queue');
      refetchVisits();
      void refetch();
      if (visit?.id) setActiveVisit(visit);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'Failed to check in');
    } finally {
      setCheckingInId(null);
    }
  };

  if (unavailable) {
    return (
      <div className={PANEL}>
        <LoadProblem what="today's bookings" onRetry={() => void refetch()} retrying={isFetching} />
      </div>
    );
  }

  if (isLoading) {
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
            const linkedVisit = visitByAppointmentId.get(appt.id);
            const isFocused = Boolean(linkedVisit && activeVisit?.id === linkedVisit.id);
            const canCheckIn =
              !linkedVisit &&
              (appt.status === 'CONFIRMED' ||
                appt.status === 'APPROVED' ||
                appt.status === 'PENDING' ||
                appt.status === 'SCHEDULED');

            const tz = locationZone(allowedLocations, appt.locationId, activeLocationId);

            return (
              <div
                key={appt.id}
                role={linkedVisit ? 'button' : undefined}
                tabIndex={linkedVisit ? 0 : undefined}
                aria-pressed={linkedVisit ? isFocused : undefined}
                onClick={() => {
                  if (linkedVisit) setActiveVisit(linkedVisit);
                }}
                onKeyDown={(e) => {
                  if (linkedVisit && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    setActiveVisit(linkedVisit);
                  }
                }}
                className={`rounded-lg border p-3 transition-colors ${
                  linkedVisit ? 'cursor-pointer' : ''
                } ${
                  isFocused
                    ? 'border-primary bg-primary/10 ring-2 ring-primary/25'
                    : isCurrent
                    ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                    : isPast
                    ? 'border-border bg-surface-container-low opacity-60'
                    : 'border-border bg-card'
                }`}
              >
                <div className="mb-1 flex items-start justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-body-sm font-bold tabular-nums text-primary">
                    <Clock className="size-3.5" aria-hidden />
                    <span>
                      {formatBranchTime(appt.scheduledStart, tz)}
                      {appt.scheduledEnd && ` – ${formatBranchTime(appt.scheduledEnd, tz)}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {linkedVisit && (
                      <Badge tone="info" size="sm">
                        {linkedVisit.displayId || 'In Queue'}
                      </Badge>
                    )}
                    <StatusBadge status={appt.status} size="sm" />
                  </div>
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
                  {canCheckIn ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={checkingInId === appt.id}
                      onClick={(e) => handleCheckIn(e, appt.id)}
                    >
                      <LogIn className="size-3.5" /> Check In
                    </Button>
                  ) : appt.location?.name ? (
                    <span className="shrink-0 text-body-sm text-on-surface-variant">{appt.location.name}</span>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
