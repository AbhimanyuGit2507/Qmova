import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useMyDesk } from '../MyDeskContext';
import { fetchApi } from '../../../lib/api';
import { History, Star, ShieldAlert, Calendar } from 'lucide-react';
import {
  Badge,
  EmptyState,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Skeleton,
} from '@/components/ui';

export const CustomerHistoryWidget = () => {
  const { activeVisit } = useMyDesk();
  const customerId: string | undefined = activeVisit?.customerId;
  const visitId: string | undefined = activeVisit?.id;

  const { data, isPending } = useQuery({
    queryKey: ['my-desk', 'customer-history', customerId ?? null, visitId ?? null],
    enabled: !!customerId,
    queryFn: async () => {
      // The customer profile includes its visits.
      const customerData = await fetchApi(`/customer/${customerId}`).catch(() => null);
      if (customerData) {
        return {
          customerDetails: customerData as AnyFixMe,
          history: ((customerData.visits || []) as AnyFixMe[]).filter((v) => v.id !== visitId),
        };
      }
      // Fall back to the direct visits route.
      const visitsData = await fetchApi(`/customer/${customerId}/visits`).catch(() => []);
      return {
        customerDetails: null as AnyFixMe,
        history: (Array.isArray(visitsData) ? visitsData : []).filter((v: AnyFixMe) => v.id !== visitId),
      };
    },
  });
  const history: AnyFixMe[] = data?.history ?? [];
  const customerDetails: AnyFixMe = data?.customerDetails ?? null;
  const loading = !!customerId && isPending;

  if (!activeVisit) {
    return (
      <SectionCard className="h-full flex items-center justify-center p-5">
        <EmptyState
          icon={<History className="w-5 h-5" />}
          title="Customer History"
          description="Select a task or visitor to view visit history"
        />
      </SectionCard>
    );
  }

  if (!activeVisit.customerId) {
    return (
      <SectionCard className="h-full flex flex-col">
        <SectionCardHeader title="Customer Profile" />
        <SectionCardBody className="flex-1 flex flex-col justify-between gap-4">
          <div className="p-4 bg-muted/40 border border-border rounded-lg text-center">
            <p className="text-sm font-medium text-on-surface">
              {activeVisit.customerName || 'Anonymous Walk-in'}
            </p>
            <p className="text-xs text-on-surface-variant mt-1">
              Guest does not have a registered profile yet.
            </p>
          </div>
          <p className="text-xs text-on-surface-variant text-center">First recorded interaction</p>
        </SectionCardBody>
      </SectionCard>
    );
  }

  return (
    <SectionCard className="h-full flex flex-col">
      <SectionCardHeader
        title={
          <span className="inline-flex items-center gap-2">
            Customer History
            {customerDetails?.isBlocked && (
              <Badge tone="danger" size="sm">
                <ShieldAlert className="w-3 h-3" /> Blocked
              </Badge>
            )}
          </span>
        }
        actions={
          <Badge tone="neutral" size="sm">
            {history.length} past {history.length === 1 ? 'visit' : 'visits'}
          </Badge>
        }
      />

      <SectionCardBody className="flex-1 min-h-0 flex flex-col gap-3">
        {customerDetails?.notes && (
          <Notice tone="info" title="Staff Notice" className="shrink-0 py-2.5 text-xs">
            {customerDetails.notes}
          </Notice>
        )}

        <div className="flex-1 overflow-y-auto min-h-0 space-y-2 pr-1">
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : history.length === 0 ? (
            <EmptyState
              icon={<Calendar className="w-5 h-5" />}
              title="First-time visitor"
              description="No prior records found"
              className="h-full py-6"
            />
          ) : (
            history.map((visit) => {
              const isCompleted = visit.currentState === 'COMPLETED';
              const isNoShow = visit.currentState === 'NO_SHOW';

              return (
                <div
                  key={visit.id}
                  className="p-3 bg-muted/40 rounded-lg border border-border flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="font-medium text-on-surface">
                        {new Date(visit.createdAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </span>
                      <Badge
                        tone={isCompleted ? 'success' : isNoShow ? 'danger' : 'neutral'}
                        size="sm"
                      >
                        {visit.currentState}
                      </Badge>
                    </div>
                    <p className="text-on-surface-variant truncate">
                      {visit.service?.name || 'Consultation'}
                    </p>
                  </div>

                  {visit.rating && (
                    <div className="flex items-center gap-0.5 text-warning shrink-0 font-semibold">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      <span>{visit.rating}</span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </SectionCardBody>
    </SectionCard>
  );
};
