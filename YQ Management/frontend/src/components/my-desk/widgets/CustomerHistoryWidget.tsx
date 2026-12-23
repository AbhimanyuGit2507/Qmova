import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LoadProblem } from '../../offline/LoadProblem';
import { useMyDesk } from '../MyDeskContext';
import { fetchApi } from '../../../lib/api';
import { toast } from 'sonner';
import { History, Star, ShieldAlert, Calendar, Pencil, Check, X } from 'lucide-react';
import {
  Badge,
  Button,
  EmptyState,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Skeleton,
  Textarea,
} from '@/components/ui';

export const CustomerHistoryWidget = () => {
  const { activeVisit } = useMyDesk();
  const queryClient = useQueryClient();
  const customerId: string | undefined = activeVisit?.customerId;
  const visitId: string | undefined = activeVisit?.id;

  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);
  const [noticeDraft, setNoticeDraft] = useState('');
  const [savingNotice, setSavingNotice] = useState(false);
  const editingNotice = Boolean(customerId && editingCustomerId === customerId);

  interface CustomerVisitRow {
    id: string;
    currentState?: string;
    status?: string;
    displayId?: string;
    ticketNumber?: string;
    createdAt?: string;
    completedAt?: string;
    notes?: string;
    rating?: number;
    feedbackText?: string;
    service?: { name?: string };
    location?: { name?: string };
  }
  interface CustomerDetailRecord {
    id?: string;
    name?: string;
    phone?: string;
    email?: string;
    notes?: string;
    isBlocked?: boolean;
    isVip?: boolean;
    visits?: CustomerVisitRow[];
  }

  const { data, isPending, isError, isFetching, refetch } = useQuery<{
    customerDetails: CustomerDetailRecord | null;
    history: CustomerVisitRow[];
  }>({
    queryKey: ['my-desk', 'customer-history', customerId ?? null, visitId ?? null],
    enabled: !!customerId,
    queryFn: async () => {
      // No access to the full profile: fall back to the visit list alone.
      const customerData = await fetchApi<CustomerDetailRecord>(`/customer/${customerId}`).catch((err) => {
        if (err?.status === 403 || err?.status === 404) return null;
        throw err;
      });
      if (customerData) {
        return {
          customerDetails: customerData,
          history: (customerData.visits || []).filter((v) => v.id !== visitId),
        };
      }
      const visitsData = await fetchApi(`/customer/${customerId}/visits`);
      return {
        customerDetails: null,
        history: (Array.isArray(visitsData) ? (visitsData as CustomerVisitRow[]) : []).filter(
          (v) => v.id !== visitId,
        ),
      };
    },
  });

  const history = data?.history ?? [];
  const customerDetails = data?.customerDetails ?? null;
  const loading = !!customerId && isPending;

  const handleSaveNotice = async () => {
    if (!customerId) return;
    setSavingNotice(true);
    try {
      await fetchApi(`/customer/${customerId}`, {
        method: 'PATCH',
        body: JSON.stringify({ notes: noticeDraft.trim() }),
      });
      await queryClient.invalidateQueries({
        queryKey: ['my-desk', 'customer-history', customerId],
      });
      setEditingCustomerId(null);
      toast.success('Staff notice updated');
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'Failed to update staff notice');
    } finally {
      setSavingNotice(false);
    }
  };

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

  if (isError && !data) {
    return (
      <SectionCard className="h-full flex flex-col">
        <SectionCardHeader title="Customer Profile" />
        <LoadProblem what="this customer's history" onRetry={() => void refetch()} retrying={isFetching} />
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
          <div className="flex items-center gap-1.5">
            {!editingNotice && customerDetails && (
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Edit staff notice"
                title="Edit persistent staff notice"
                onClick={() => {
                  setNoticeDraft(customerDetails?.notes || '');
                  setEditingCustomerId(customerId ?? null);
                }}
              >
                <Pencil className="w-3.5 h-3.5" />
              </Button>
            )}
            <Badge tone="neutral" size="sm">
              {history.length} past {history.length === 1 ? 'visit' : 'visits'}
            </Badge>
          </div>
        }
      />

      <SectionCardBody className="flex-1 min-h-0 flex flex-col gap-3">
        {editingNotice ? (
          <div className="shrink-0 rounded-lg border border-border bg-surface-container-low p-2.5 space-y-2">
            <Textarea
              value={noticeDraft}
              onChange={(e) => setNoticeDraft(e.target.value)}
              placeholder="Add persistent staff notice for future visits (e.g. allergies, VIP preferences)..."
              className="min-h-[60px] text-xs"
            />
            <div className="flex justify-end gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setEditingCustomerId(null)}
                disabled={savingNotice}
              >
                <X className="w-3 h-3" /> Cancel
              </Button>
              <Button
                type="button"
                size="xs"
                loading={savingNotice}
                onClick={handleSaveNotice}
              >
                <Check className="w-3 h-3" /> Save Notice
              </Button>
            </div>
          </div>
        ) : customerDetails?.notes ? (
          <Notice tone="info" title="Staff Notice" className="shrink-0 py-2.5 text-xs">
            {customerDetails.notes}
          </Notice>
        ) : null}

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
                        {visit.createdAt
                          ? new Date(visit.createdAt).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })
                          : '—'}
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
