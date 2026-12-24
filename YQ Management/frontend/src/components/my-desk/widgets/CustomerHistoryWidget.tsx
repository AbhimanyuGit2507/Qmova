import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LoadProblem } from '../../offline/LoadProblem';
import { useIndustry } from '@/hooks/useIndustry';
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
  StatusBadge,
  Textarea,
} from '@/components/ui';

import { SavedRecords } from '../../visit-sheet/SavedRecords';

export const CustomerHistoryWidget = () => {
  const { activeVisit } = useMyDesk();
  const { visitorLabel, id: industryId } = useIndustry();
  const queryClient = useQueryClient();
  const customerId: string | undefined = activeVisit?.customerId;
  const visitId: string | undefined = activeVisit?.id;

  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);
  const [noticeDraft, setNoticeDraft] = useState('');
  const [savingNotice, setSavingNotice] = useState(false);
  /** Null until someone chooses: the last visit is open. */
  const [openVisit, setOpenVisit] = useState<string | null>(null);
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
      toast.success('Note saved');
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'Could not save the note');
    } finally {
      setSavingNotice(false);
    }
  };

  if (!activeVisit) {
    return (
      <SectionCard className="h-full flex items-center justify-center p-5">
        <EmptyState
          icon={<History className="w-5 h-5" />}
          title={`${visitorLabel} history`}
          description="Pick someone from the line to see their earlier visits."
        />
      </SectionCard>
    );
  }

  if (isError && !data) {
    return (
      <SectionCard className="h-full flex flex-col">
        <SectionCardHeader title={`${visitorLabel} history`} />
        <LoadProblem what="this customer's history" onRetry={() => void refetch()} retrying={isFetching} />
      </SectionCard>
    );
  }

  if (!activeVisit.customerId) {
    return (
      <SectionCard className="h-full flex flex-col">
        <SectionCardHeader title={`${visitorLabel} history`} />
        <SectionCardBody className="flex-1 flex flex-col justify-between gap-4">
          <div className="p-4 bg-muted/40 border border-border rounded-lg text-center">
            <p className="text-sm font-medium text-on-surface">
              {activeVisit.customerName || 'Anonymous Walk-in'}
            </p>
            <p className="text-xs text-on-surface-variant mt-1">
              They gave no name or number, so there is no history to show.
            </p>
          </div>
        </SectionCardBody>
      </SectionCard>
    );
  }

  return (
    <SectionCard className="h-full flex flex-col">
      <SectionCardHeader
        title={
          <span className="inline-flex items-center gap-2">
            {visitorLabel} history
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
                aria-label="Edit the note for the team"
                title="Edit the note for the team"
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
              placeholder="Shown to the team on every visit, e.g. prefers mornings"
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
                <Check className="w-3 h-3" /> Save
              </Button>
            </div>
          </div>
        ) : customerDetails?.notes ? (
          <Notice tone="info" title="Note for the team" className="shrink-0 py-2.5 text-xs">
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
              title="First visit"
              description="Earlier visits will be listed here."
              className="h-full py-6"
            />
          ) : (
            history.map((visit, index) => (
              <details
                key={visit.id}
                open={(openVisit ?? history[0]?.id) === visit.id}
                className="rounded-lg border border-border bg-muted/40 text-sm"
              >
                <summary
                  onClick={(e) => {
                    e.preventDefault();
                    setOpenVisit((openVisit ?? history[0]?.id) === visit.id ? '' : visit.id);
                  }}
                  className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-2"
                >
                  <span className="min-w-0">
                    <span className="block font-medium text-on-surface">
                      {visit.createdAt
                        ? new Date(visit.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
                        : 'Earlier'}
                      {index === 0 && ' (last visit)'}
                    </span>
                    <span className="block truncate text-on-surface-variant">{visit.service?.name || 'Visit'}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {visit.rating && (
                      <span className="flex items-center gap-0.5 font-semibold text-warning">
                        <Star className="size-3.5 fill-current" aria-hidden />
                        {visit.rating}
                      </span>
                    )}
                    {visit.currentState && visit.currentState !== 'COMPLETED' && (
                      <StatusBadge status={visit.currentState} size="sm" />
                    )}
                  </span>
                </summary>
                {(openVisit ?? history[0]?.id) === visit.id && (
                  <div className="px-3 pb-3">
                    <SavedRecords visitId={visit.id} clinical={industryId === 'healthcare'} empty="Nothing was written down on this visit." />
                  </div>
                )}
              </details>
            ))
          )}
        </div>
      </SectionCardBody>
    </SectionCard>
  );
};
