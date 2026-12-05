import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '@/lib/api';
import { StatusBadge, Skeleton } from '@/components/ui';
import { cn } from '@/lib/utils';
import { formatDateTime, getSteps, getTicketLabel } from './helpers';
import { Section, type VisitTabProps } from './parts';

interface TimelineEvent {
  label: string;
  at: string | Date;
  dot: string;
}

export function getTimeline(visit: AnyFixMe): TimelineEvent[] {
  const steps = getSteps(visit);
  const events: (TimelineEvent | null)[] = [
    visit.createdAt ? { label: 'Created / booked', at: visit.createdAt, dot: 'bg-outline' } : null,
    visit.waitingStart || visit.checkInTime
      ? { label: 'Checked in / waiting', at: visit.waitingStart || visit.checkInTime, dot: 'bg-warning' }
      : null,
    visit.serviceStart || steps.some((s) => s.activatedAt)
      ? {
          label: 'Service in progress',
          at: visit.serviceStart || steps.find((s) => s.activatedAt)?.activatedAt,
          dot: 'bg-info',
        }
      : null,
    visit.completedAt ? { label: 'Completed', at: visit.completedAt, dot: 'bg-success' } : null,
  ];
  return events.filter((e): e is TimelineEvent => !!e && !!e.at);
}

/** Timeline of this visit and the customer's earlier visits. */
export function HistoryTab({ visit }: VisitTabProps) {
  const customerId: string | undefined = visit.customerId || visit.customer?.id;
  const timeline = getTimeline(visit);

  const { data, isPending } = useQuery({
    queryKey: ['visit-sheet', 'customer-history', customerId ?? null],
    enabled: !!customerId,
    queryFn: async () => {
      const profile = await fetchApi(`/customer/${customerId}`).catch(() => null);
      if (profile) return (profile.visits || []) as AnyFixMe[];
      const visits = await fetchApi(`/customer/${customerId}/visits`).catch(() => []);
      return (Array.isArray(visits) ? visits : []) as AnyFixMe[];
    },
  });
  const past = (data ?? []).filter((v) => v.id !== visit.id).slice(0, 15);

  return (
    <div className="flex flex-col gap-5">
      <Section title="This visit">
        <ol className="relative ml-2 flex flex-col gap-4 border-l-2 border-border pl-4">
          {timeline.map((e) => (
            <li key={e.label} className="relative">
              <span className={cn('absolute -left-[23px] top-1 size-2.5 rounded-full ring-4 ring-card', e.dot)} />
              <p className="text-xs font-semibold text-on-surface">{e.label}</p>
              <p className="font-mono text-[11px] text-on-surface-variant">{formatDateTime(e.at)}</p>
            </li>
          ))}
        </ol>
      </Section>

      {customerId && (
        <Section title="Earlier visits">
          {isPending ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-12" />
              <Skeleton className="h-12" />
            </div>
          ) : past.length === 0 ? (
            <p className="text-xs italic text-on-surface-variant">First recorded visit for this customer.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {past.map((v) => (
                <li
                  key={v.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-on-surface">
                      {v.service?.name || 'Visit'}
                    </p>
                    <p className="font-mono text-[11px] text-on-surface-variant">
                      {formatDateTime(v.scheduledTime || v.createdAt)} · {getTicketLabel(v)}
                    </p>
                  </div>
                  <StatusBadge status={v.currentState || v.status} size="sm" />
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}
    </div>
  );
}
