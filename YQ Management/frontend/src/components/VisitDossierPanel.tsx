import React from 'react';
import { X, User, Phone, Calendar, ExternalLink, MapPin, Tag } from 'lucide-react';
import { format } from 'date-fns';
import { fetchApi } from '../lib/api';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Badge, Button, StatusBadge } from '@/components/ui';

interface Props {
  visit: AnyFixMe;
  onClose: () => void;
  onOpenFull?: (visit: AnyFixMe) => void;
}


function formatTimeStr(dateStr?: string | Date | null): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return format(d, 'h:mm a');
}

function formatDateTimeStr(dateStr?: string | Date | null): string {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '—';
  return format(d, 'MMM d, yyyy · h:mm a');
}

export function VisitDossierPanel({ visit, onClose, onOpenFull }: Props) {
  const queryClient = useQueryClient();

  const name = visit.customer?.name || visit.customerName || 'Walk-in Customer';
  const phone = visit.customer?.phone || visit.phone || null;
  const email = visit.customer?.email || null;
  const service = visit.service?.name || null;
  const location = visit.location?.name || visit.service?.location?.name || null;
  const status = visit.status || visit.currentState || 'SCHEDULED';
  const isAppointment =
    visit._type === 'Appointment' || (!visit.queueId && Boolean(visit.scheduledStart));
  const tags = visit.tags || visit.customer?.tags || [];

  // Actual duration computation
  const serviceStartTime = visit.serviceStart;
  const serviceEndTime = visit.completedAt || visit.serviceEnd;
  const actualDurationMins = serviceStartTime && serviceEndTime
    ? Math.max(0, Math.round((new Date(serviceEndTime).getTime() - new Date(serviceStartTime).getTime()) / 60000))
    : null;

  // Wait time = arrival → service start
  const arrivalTime = visit.checkInTime || visit.waitingStart || visit.actualArrival;
  const waitMins = arrivalTime && serviceStartTime
    ? Math.max(0, Math.round((new Date(serviceStartTime).getTime() - new Date(arrivalTime).getTime()) / 60000))
    : null;

  // Scheduled duration
  const scheduledDurationMins = visit.scheduledStart && visit.scheduledEnd
    ? Math.round((new Date(visit.scheduledEnd).getTime() - new Date(visit.scheduledStart).getTime()) / 60000)
    : null;

  // Timeline events
  const timelineEvents = [
    { label: isAppointment ? 'Appointment Booked' : 'Walk-in Created', time: visit.scheduledStart || visit.createdAt, active: true },
    { label: 'Arrived / Checked In', time: arrivalTime, active: !!arrivalTime },
    { label: 'Service Started', time: serviceStartTime, active: !!serviceStartTime },
    { label: 'Completed', time: serviceEndTime, active: !!serviceEndTime },
  ];

  const checkInMutation = useMutation({
    mutationFn: () =>
      isAppointment
        ? fetchApi(`/appointments/${visit.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: 'CHECKED_IN' }),
          })
        : fetchApi(`/visits/${visit.id}/checkin`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Checked in successfully');
      queryClient.invalidateQueries({ queryKey: ['schedule-view'] });
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      queryClient.invalidateQueries({ queryKey: ['visits'] });
    },
    onError: () => toast.error('Check-in failed'),
  });

  const canCheckIn = ['SCHEDULED', 'CONFIRMED', 'PENDING_APPROVAL'].includes(status);

  return (
    <div className="flex w-72 shrink-0 flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-all duration-200 xl:w-80">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-border px-4 pb-3 pt-4">
        <div className="min-w-0 flex-1">
          <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
            <StatusBadge status={status} size="sm" />
            <span className="text-[10px] font-medium uppercase tracking-wider text-on-surface-variant">
              {isAppointment ? 'Appt' : 'Walk-in'}
            </span>
          </div>
          <h3 className="truncate text-sm font-semibold text-on-surface">{name}</h3>
          {phone && (
            <p className="mt-0.5 flex items-center gap-1 font-mono text-xs tabular-nums text-on-surface-variant">
              <Phone className="size-3 shrink-0" />
              {phone}
            </p>
          )}
        </div>
        <Button type="button" variant="ghost" size="icon-xs" onClick={onClose} aria-label="Close details">
          <X className="size-4" />
        </Button>
      </div>

      {/* Scrollable content */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {/* Key info */}
        <div className="space-y-2 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2 text-xs">
            <Calendar className="size-3.5 shrink-0 text-on-surface-variant" />
            <span className="font-medium text-on-surface">{formatDateTimeStr(visit.scheduledStart || visit.createdAt)}</span>
          </div>
          {service && (
            <div className="flex items-center gap-2 text-xs">
              <div className="flex size-3.5 shrink-0 items-center justify-center"><div className="size-2 rounded-full bg-primary" /></div>
              <span className="text-on-surface-variant">{service}</span>
            </div>
          )}
          {location && (
            <div className="flex items-center gap-2 text-xs">
              <MapPin className="size-3.5 shrink-0 text-on-surface-variant" />
              <span className="text-on-surface-variant">{location}</span>
            </div>
          )}
          {visit.staff && (
            <div className="flex items-center gap-2 text-xs">
              <User className="size-3.5 shrink-0 text-on-surface-variant" />
              <span className="text-on-surface-variant">Staff: <span className="font-medium text-on-surface">{visit.staff.name}</span></span>
            </div>
          )}
          {email && (
            <div className="flex items-center gap-2 text-xs">
              <span className="size-3.5 shrink-0 text-center leading-none text-on-surface-variant">@</span>
              <span className="truncate text-on-surface-variant">{email}</span>
            </div>
          )}
        </div>

        {/* Duration stats */}
        {(actualDurationMins !== null || waitMins !== null || scheduledDurationMins !== null) && (
          <div className="border-b border-border px-4 py-3">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">Duration Stats</p>
            <div className="grid grid-cols-3 gap-1.5">
              {scheduledDurationMins !== null && (
                <div className="rounded-lg border border-border bg-muted/40 p-2 text-center">
                  <p className="font-mono text-sm font-semibold tabular-nums text-on-surface">{scheduledDurationMins}m</p>
                  <p className="mt-0.5 text-[9px] uppercase tracking-wide text-on-surface-variant">Booked</p>
                </div>
              )}
              {actualDurationMins !== null && (
                <div className={`rounded-lg border p-2 text-center ${scheduledDurationMins && actualDurationMins > scheduledDurationMins * 1.2 ? 'border-warning/30 bg-warning-soft/50' : 'border-success/30 bg-success-soft/50'}`}>
                  <p className={`font-mono text-sm font-semibold tabular-nums ${scheduledDurationMins && actualDurationMins > scheduledDurationMins * 1.2 ? 'text-warning' : 'text-success'}`}>{actualDurationMins}m</p>
                  <p className="mt-0.5 text-[9px] uppercase tracking-wide text-on-surface-variant">Actual</p>
                </div>
              )}
              {waitMins !== null && (
                <div className="rounded-lg border border-primary/20 bg-info-soft/50 p-2 text-center">
                  <p className="font-mono text-sm font-semibold tabular-nums text-primary">{waitMins}m</p>
                  <p className="mt-0.5 text-[9px] uppercase tracking-wide text-on-surface-variant">Wait</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Visit Timeline */}
        <div className="border-b border-border px-4 py-3">
          <p className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">Visit Timeline</p>
          <div className="relative">
            <div className="absolute bottom-3 left-[7px] top-3 w-px bg-border" />
            <div className="space-y-3">
              {timelineEvents.map((event, i) => (
                <div key={i} className="relative flex items-start gap-3 pl-6">
                  <div className={`absolute left-0 top-0.5 flex size-4 items-center justify-center rounded-full border-2 transition-all ${
                    event.active && event.time
                      ? 'border-emerald-500 bg-emerald-500'
                      : event.active
                      ? 'border-primary bg-primary'
                      : 'border-border bg-card'
                  }`}>
                    {event.active && event.time && <div className="size-1.5 rounded-full bg-white" />}
                  </div>
                  <div className="min-w-0">
                    <p className={`text-xs font-medium leading-tight ${event.active && event.time ? 'text-on-surface' : 'text-on-surface-variant opacity-50'}`}>
                      {event.label}
                    </p>
                    <p className={`mt-0.5 font-mono text-[10px] tabular-nums ${event.time ? 'text-on-surface-variant' : 'text-on-surface-variant opacity-40'}`}>
                      {event.time ? formatTimeStr(event.time) : 'Pending'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Tags */}
        {tags.length > 0 && (
          <div className="border-b border-border px-4 py-3">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">Tags</p>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((tag: string, i: number) => (
                <Badge key={i} tone="info" size="sm">
                  <Tag className="size-2.5" />
                  {tag}
                </Badge>
              ))}
            </div>
          </div>
        )}

        {/* Notes */}
        {(visit.notes || visit.internalNotes) && (
          <div className="border-b border-border px-4 py-3">
            <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">Notes</p>
            <p className="line-clamp-4 text-xs leading-relaxed text-on-surface-variant">{visit.notes || visit.internalNotes}</p>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="space-y-2 border-t border-border p-3">
        {canCheckIn && (
          <Button
            type="button"
            variant="success"
            size="sm"
            block
            onClick={() => checkInMutation.mutate()}
            disabled={checkInMutation.isPending}
            loading={checkInMutation.isPending}
          >
            {checkInMutation.isPending ? 'Checking in...' : 'Check In Now'}
          </Button>
        )}
        {onOpenFull && (
          <Button
            type="button"
            size="sm"
            block
            onClick={() => onOpenFull(visit)}
          >
            <ExternalLink className="size-3.5" />
            Open Full Details
          </Button>
        )}
      </div>
    </div>
  );
}
