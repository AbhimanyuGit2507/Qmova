import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { VisitSheet } from '../visit-sheet';
import { CLOSED_STATES } from '../visit-sheet/helpers';
import { EmptyState, SectionCard, SectionCardHeader, Skeleton, StatusBadge } from '@/components/ui';
import { useLocation } from '@/components/LocationContext';
import { formatBranchDate, formatBranchTime, locationZone } from '@/lib/branch-time';

/** Visits of this line that are over. */
export function QueueHistoryTab({ queueId }: { queueId: string }) {
  const { allowedLocations, activeLocationId } = useLocation();
  const [selected, setSelected] = useState<AnyFixMe>(null);

  const { data: visits, isLoading } = useQuery<AnyFixMe[]>({
    queryKey: ['visits', 'history', queueId],
    queryFn: async () => {
      const res: AnyFixMe = await fetchApi(`/visits?scope=history&queueId=${queueId}`);
      return (res?.data ?? res ?? []).filter((v: AnyFixMe) => CLOSED_STATES.includes(v.currentState));
    },
  });

  if (isLoading) {
    return (
      <SectionCard className="space-y-3 p-5">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-12 w-full rounded-lg" />
        ))}
      </SectionCard>
    );
  }

  const when = (v: AnyFixMe) => {
    const zone = locationZone(allowedLocations, v.locationId, activeLocationId);
    return `${formatBranchDate(v.createdAt, zone)}, ${formatBranchTime(v.createdAt, zone)}`;
  };

  return (
    <>
      <SectionCard className="overflow-hidden">
        <SectionCardHeader title="Past visits" description="Everyone from this line whose visit is over." />
        {!visits?.length ? (
          <EmptyState
            className="rounded-none border-0 py-10"
            title="Nobody yet"
            description="Visits show here once they are completed, missed or cancelled."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-border bg-muted/60 text-xs font-semibold text-on-surface-variant">
                <tr>
                  <th className="px-4 py-3">Ticket</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">How it ended</th>
                  <th className="px-4 py-3">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {visits.map((visit) => (
                  <tr key={visit.id} className="transition-colors hover:bg-muted/40">
                    <td className="px-4 py-1">
                      <button
                        type="button"
                        onClick={() => setSelected(visit)}
                        className="min-h-11 cursor-pointer font-semibold tabular-nums text-primary hover:underline"
                      >
                        {visit.displayId || 'Open'}
                      </button>
                    </td>
                    <td className="px-4 py-3 font-medium text-on-surface">
                      {visit.customer?.name || visit.customerName || 'No name'}
                    </td>
                    <td className="px-4 py-3 text-on-surface-variant">{visit.service?.name}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={visit.currentState} />
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 tabular-nums text-on-surface-variant">{when(visit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {selected && <VisitSheet key={selected.id} visit={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
