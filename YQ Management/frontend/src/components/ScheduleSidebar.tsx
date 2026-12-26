import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Clock, GripVertical, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { capacityUsed } from '@/lib/schedule-stats';
import { bookedText, waitingFor } from '@/lib/booking-time';
import { markBookedHere } from '@/lib/booked-here';
import { locationZone } from '@/lib/branch-time';
import { fetchApi } from '@/lib/api';
import { useLocation } from './LocationContext';
import { Badge, Button, Tabs } from '@/components/ui';
import { mergeWorkingRangesForLocations } from './calendar/calendar-logic';
import { WaitlistAddDialog } from './modals/WaitlistAddDialog';

interface ScheduleSidebarProps {
  services: AnyFixMe[];
  appointments: AnyFixMe[];
  locations: AnyFixMe[];
  staff: AnyFixMe[];
  currentDate: Date;
  onClose?: () => void;
  /** Choose a time for someone in the booking form. */
  onBook: (entry: AnyFixMe) => void;
  /** Start dragging someone onto the calendar. */
  onDragEntry: (e: React.PointerEvent, entry: AnyFixMe) => void;
}

function CapacityBar({
  used,
  total,
  label,
  href,
}: {
  used: number;
  total: number;
  label: string;
  href?: string;
}) {
  const pct = total === 0 ? 0 : Math.min(100, Math.round((used / total) * 100));
  const color = pct >= 90 ? 'bg-rose-500' : pct >= 70 ? 'bg-amber-500' : 'bg-emerald-500';

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        {href ? (
          <Link
            href={href}
            title="Edit service capacity & availability"
            className="text-xs text-on-surface-variant truncate max-w-[145px] hover:text-primary hover:underline"
          >
            {label}
          </Link>
        ) : (
          <span className="text-xs text-on-surface-variant truncate max-w-[145px]">{label}</span>
        )}
        <span className="text-xs font-semibold text-on-surface tabular-nums">
          {used}/{total}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-surface-container overflow-hidden">
        <div className={`h-full rounded-full transition-all duration-300 ${color}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function ScheduleSidebar({
  services,
  appointments,
  locations,
  staff,
  currentDate,
  onClose,
  onBook,
  onDragEntry,
}: ScheduleSidebarProps) {
  const { activeLocationId } = useLocation();
  const queryClient = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'waitlist' | 'capacity'>('waitlist');
  const locQuery =
    activeLocationId && activeLocationId !== 'all' ? `&locationId=${activeLocationId}` : '';

  const workingRanges = mergeWorkingRangesForLocations(
    locations,
    activeLocationId,
    currentDate.getDay(),
    format(currentDate, 'yyyy-MM-dd'),
  );
  const openMinutesToday =
    workingRanges && workingRanges.length > 0
      ? workingRanges.reduce((sum, [s, e]) => sum + Math.max(0, e - s), 0)
      : 8 * 60;

  const { data: waitlistEntries = [], isError: waitlistFailed } = useQuery({
    queryKey: ['waitlist', 'WAITING', activeLocationId],
    queryFn: () => fetchApi(`/waitlist?status=WAITING${locQuery}`),
    staleTime: 20_000,
    refetchInterval: 60_000,
  });

  const { data: pendingOffers = [] } = useQuery({
    queryKey: ['waitlist-offers', 'PENDING', activeLocationId],
    queryFn: () => fetchApi('/waitlist/offers?status=PENDING'),
    staleTime: 20_000,
    refetchInterval: 60_000,
  });

  const removeEntryMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/waitlist/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['waitlist'] });
      queryClient.invalidateQueries({ queryKey: ['waitlist-count'] });
      toast.success('Removed from the waitlist');
    },
    onError: (err: unknown) => toast.error(err instanceof Error ? err.message : 'Failed to remove'),
  });

  const acceptOfferMutation = useMutation({
    mutationFn: (offerId: string) =>
      fetchApi<{ appointmentId: string }>(`/waitlist/offers/${offerId}/accept`, { method: 'POST' }),
    onSuccess: (res) => {
      markBookedHere(res?.appointmentId);
      queryClient.invalidateQueries({ queryKey: ['waitlist-count'] });
      queryClient.invalidateQueries({ queryKey: ['waitlist'] });
      queryClient.invalidateQueries({ queryKey: ['waitlist-offers'] });
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      queryClient.invalidateQueries({ queryKey: ['schedule-view'] });
      toast.success('Slot offer confirmed and booked');
    },
    onError: (err: unknown) => toast.error(err instanceof Error ? err.message : 'Could not accept offer'),
  });

  const declineOfferMutation = useMutation({
    mutationFn: (offerId: string) =>
      fetchApi(`/waitlist/offers/${offerId}/decline`, { method: 'POST' }),
    onSuccess: () => {
      for (const key of ['waitlist', 'waitlist-offers', 'waitlist-count'])
        queryClient.invalidateQueries({ queryKey: [key] });
      toast.success('Offer declined');
    },
    onError: (err: unknown) => toast.error(err instanceof Error ? err.message : 'Could not decline offer'),
  });

  const getServiceName = (serviceId: string) =>
    services.find((s: AnyFixMe) => s.id === serviceId)?.name || 'Service';

  const waitlistTotal = waitlistEntries.length + pendingOffers.length;

  return (
    <div className="w-full md:w-72 shrink-0 bg-card border border-border rounded-xl overflow-hidden flex flex-col shadow-xs md:h-full md:min-h-0">
      <div className="px-3.5 pt-3 pb-2.5 border-b border-border space-y-2 shrink-0">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-on-surface">Waitlist &amp; Capacity</h3>
            <p className="text-xs text-on-surface-variant mt-0.5">
              {currentDate.toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
              })}
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close waitlist drawer"
              className="inline-flex size-6 cursor-pointer items-center justify-center rounded-md text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <Tabs
          value={sidebarTab}
          onChange={setSidebarTab}
          variant="pills"
          className="w-full grid grid-cols-2"
          items={[
            {
              id: 'waitlist',
              label: 'Waitlist',
              badge:
                waitlistTotal > 0 ? (
                  <Badge tone="info" size="sm">
                    {waitlistTotal}
                  </Badge>
                ) : undefined,
            },
            { id: 'capacity', label: 'Capacity' },
          ]}
        />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
        {sidebarTab === 'capacity' ? (
          <>
            {services.length > 0 ? (
              <div className="space-y-2.5">
                <div className="space-y-0.5 px-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-outline">
                      Daily Service Utilization
                    </p>
                    <Link
                      href="/dashboard/services"
                      title="Edit service capacity settings"
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                    >
                      <SlidersHorizontal className="size-2.5" />
                      Edit capacity
                    </Link>
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    Booked vs. daily slot capacity (open hours ÷ duration × concurrent slots).
                  </p>
                </div>
                {services.map((svc: AnyFixMe) => {
                  const svcAppointments = appointments.filter((a: AnyFixMe) => a.serviceId === svc.id);
                  const totalSlots = Math.max(
                    1,
                    Math.floor(openMinutesToday / (svc.expectedDuration || 30)) *
                      Math.max(1, Number(svc.concurrentSlots) || 1),
                  );
                  return (
                    <CapacityBar
                      key={svc.id}
                      label={svc.name}
                      used={capacityUsed(svcAppointments)}
                      total={totalSlots}
                      href={`/dashboard/services/${encodeURIComponent(svc.id)}?tab=availability`}
                    />
                  );
                })}
              </div>
            ) : (
              <p className="rounded-lg border border-border bg-muted/40 p-4 text-center text-xs text-on-surface-variant">
                No active services configured yet.
              </p>
            )}
          </>
        ) : (
          <div className="space-y-4">
            {pendingOffers.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-warning px-0.5">
                  Open Slot Offers ({pendingOffers.length})
                </p>
                {pendingOffers.map((offer: AnyFixMe) => (
                  <div
                    key={offer.id}
                    className="rounded-lg border border-warning/30 bg-warning-soft p-2.5 space-y-2"
                  >
                    <div>
                      <p className="text-xs font-semibold text-on-surface truncate">
                        {offer.customer?.name || getServiceName(offer.serviceId)}
                      </p>
                      {offer.customer && (
                        <p className="truncate text-xs text-on-surface-variant">{getServiceName(offer.serviceId)}</p>
                      )}
                      <p className="text-xs text-on-surface-variant flex items-center gap-1 mt-0.5 font-mono">
                        <Clock className="size-3" />
                        {bookedText(offer.slotStart, locationZone(locations, offer.locationId, activeLocationId))}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="xs"
                        className="flex-1"
                        loading={acceptOfferMutation.isPending}
                        onClick={() => acceptOfferMutation.mutate(offer.id)}
                      >
                        <Check className="size-3" />
                        Accept
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        loading={declineOfferMutation.isPending}
                        onClick={() => declineOfferMutation.mutate(offer.id)}
                      >
                        <X className="size-3" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <p className="text-xs font-semibold text-on-surface-variant">
                  Waiting{waitlistFailed ? '' : ` (${waitlistEntries.length})`}
                </p>
                <Button type="button" size="xs" variant="outline" onClick={() => setAdding(true)}>
                  <Plus className="size-3" /> Add
                </Button>
              </div>
              {waitlistFailed && waitlistEntries.length === 0 ? (
                <p role="alert" className="rounded-lg border border-border p-4 text-center text-xs text-danger">
                  Could not load the waiting list.
                </p>
              ) : waitlistEntries.length === 0 ? (
                <p className="rounded-lg border border-border bg-muted/40 p-4 text-center text-xs text-on-surface-variant">
                  Nobody is waiting. Add a customer who wants a time that is not free yet.
                </p>
              ) : (
                <>
                  <p className="hidden px-0.5 text-xs text-on-surface-variant md:block">Drag someone onto a time, or press Book.</p>
                  {waitlistEntries.map((entry: AnyFixMe) => {
                    const who = entry.customer?.name || 'Customer';
                    const person = staff.find((s) => s.id === entry.staffId);
                    return (
                      <div
                        key={entry.id}
                        data-waiting={entry.id}
                        onPointerDown={(e) => {
                          const on = e.target as HTMLElement;
                          if (on.closest('button')) return;
                          // A finger on the card scrolls the list; on the grip it drags.
                          if (e.pointerType !== 'mouse' && !on.closest('[data-grip]')) return;
                          onDragEntry(e, entry);
                        }}
                        className="flex select-none items-start gap-1.5 rounded-lg border border-border bg-muted/40 p-2.5 md:cursor-grab"
                      >
                        <span data-grip className="hidden touch-none pt-0.5 text-on-surface-variant/60 md:block" aria-hidden>
                          <GripVertical className="size-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-on-surface">{who}</p>
                          <p className="truncate text-xs text-on-surface-variant">
                            {getServiceName(entry.serviceId)}
                            {person && ` with ${person.name}`}
                          </p>
                          <p className="text-xs text-on-surface-variant">
                            {`Wants ${waitingFor(entry, locationZone(locations, entry.locationId, activeLocationId))}`}
                          </p>
                          {entry.notes && <p className="truncate text-xs text-on-surface-variant" title={entry.notes}>{entry.notes}</p>}
                          <Button type="button" size="xs" className="mt-1.5" onClick={() => onBook(entry)} aria-label={`Book ${who}`}>
                            Book
                          </Button>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeEntryMutation.mutate(entry.id)}
                          className="shrink-0 cursor-pointer rounded p-1 text-on-surface-variant transition-colors hover:bg-danger-soft hover:text-danger"
                          aria-label={`Remove ${who} from the waitlist`}
                          title="Remove from the waitlist"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </>
              )}
            </div>
          </div>
        )}
      </div>
      {adding && (
        <WaitlistAddDialog
          onClose={() => setAdding(false)}
          locations={locations}
          staff={staff}
          activeLocationId={activeLocationId}
        />
      )}
    </div>
  );
}
