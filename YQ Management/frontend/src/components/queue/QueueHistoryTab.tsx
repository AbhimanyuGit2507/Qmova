import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { History } from 'lucide-react';
import { fetchApi } from '../../lib/api';
import { VisitSheet } from '../visit-sheet';
import { Badge, EmptyState, SectionCard, SectionCardHeader, Skeleton } from '@/components/ui';
import { useLocation } from '@/components/LocationContext';
import { formatBranchDate, formatBranchTime, locationZone } from '@/lib/branch-time';

export function QueueHistoryTab({ queueId }: { queueId: string }) {
  const { allowedLocations, activeLocationId } = useLocation();
  const [selectedVisit, setSelectedVisit] = useState<AnyFixMe>(null);

  const { data: visits = [], isLoading } = useQuery({
    queryKey: ['visits', 'history', queueId],
    queryFn: () => fetchApi(`/visits?scope=history&queueId=${queueId}`).then((res: AnyFixMe) => res.data || res),
  });

  if (isLoading) {
    return (
      <SectionCard className="p-5 space-y-3">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-12 w-full rounded-lg" />
        ))}
      </SectionCard>
    );
  }

  const completed = visits.filter(
    (v: AnyFixMe) =>
      v.currentState === 'COMPLETED' ||
      v.currentState === 'MISSED' ||
      v.currentState === 'CANCELLED',
  );

  return (
    <>
      <SectionCard className="overflow-hidden">
        <SectionCardHeader
          icon={<History className="size-4 text-primary" />}
          title="Queue History"
          description="Recently completed, missed, and cancelled queue tokens."
          actions={
            <Badge tone="neutral" size="sm" className="tabular-nums">
              {completed.length}
            </Badge>
          }
        />

        {completed.length === 0 ? (
          <EmptyState
            className="rounded-none border-0 py-10"
            icon={<History className="size-6" />}
            title="No historical visits found"
            description="Completed, missed, and cancelled queue visits will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-border bg-muted/60">
                <tr className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                  <th className="px-4 py-3">Token</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {completed.map((visit: AnyFixMe) => (
                  <tr
                    key={visit.id}
                    onClick={() => setSelectedVisit(visit)}
                    className="cursor-pointer transition-colors hover:bg-muted/40"
                  >
                    <td className="px-4 py-3 font-mono text-xs font-semibold tabular-nums text-on-surface">
                      {visit.displayId || visit.id.substring(0, 8)}
                    </td>
                    <td className="px-4 py-3 font-medium text-on-surface">
                      {visit.customer?.name || visit.customerName || 'Unknown'}
                    </td>
                    <td className="px-4 py-3 text-on-surface-variant">{visit.service?.name || '—'}</td>
                    <td className="px-4 py-3">
                      <Badge
                        tone={
                          visit.currentState === 'COMPLETED'
                            ? 'success'
                            : visit.currentState === 'MISSED'
                            ? 'warning'
                            : 'danger'
                        }
                        size="sm"
                      >
                        {visit.currentState}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums text-on-surface-variant">
                      {formatBranchDate(visit.createdAt, locationZone(allowedLocations, visit.locationId, activeLocationId), {})}{' '}
                      {formatBranchTime(visit.createdAt, locationZone(allowedLocations, visit.locationId, activeLocationId), {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {selectedVisit && (
        <VisitSheet key={selectedVisit.id} visit={selectedVisit} onClose={() => setSelectedVisit(null)} />
      )}
    </>
  );
}
