import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, Ban, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { Badge, Button, Dialog, DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Field, Input } from '@/components/ui';
import { formatMoney } from '@/lib/invoicePdf';

export interface BookingChargeRecord {
  id: string;
  appointmentId?: string | null;
  visitId?: string | null;
  customerId?: string | null;
  kind: 'DEPOSIT' | 'CANCELLATION_FEE' | 'NO_SHOW_FEE' | 'REFUND' | 'ADJUSTMENT';
  amount: number;
  currency: string;
  status: 'PENDING' | 'COLLECTED' | 'WAIVED' | 'REFUNDED' | 'FAILED';
  reason?: string | null;
  collectionMethod?: string | null;
  createdAt: string;
}

const KIND_LABELS: Record<BookingChargeRecord['kind'], string> = {
  DEPOSIT: 'Booking Deposit',
  CANCELLATION_FEE: 'Late Cancellation Fee',
  NO_SHOW_FEE: 'No-Show Fee',
  REFUND: 'Refund',
  ADJUSTMENT: 'Adjustment',
};

const STATUS_TONE: Record<BookingChargeRecord['status'], 'warning' | 'success' | 'neutral' | 'info' | 'danger'> = {
  PENDING: 'warning',
  COLLECTED: 'success',
  WAIVED: 'neutral',
  REFUNDED: 'info',
  FAILED: 'danger',
};

interface BookingChargesCardProps {
  visitId?: string;
  appointmentId?: string;
  customerId?: string;
  statusFilter?: string;
  kindFilter?: string;
  compact?: boolean;
}

export function BookingChargesCard({
  visitId,
  appointmentId,
  customerId,
  statusFilter,
  kindFilter,
  compact = false,
}: BookingChargesCardProps) {
  const queryClient = useQueryClient();
  const [reasonModal, setReasonModal] = useState<{
    open: boolean;
    chargeId: string;
    action: 'waive' | 'refund';
    label: string;
  }>({ open: false, chargeId: '', action: 'waive', label: '' });
  const [reasonText, setReasonText] = useState('');

  const params = new URLSearchParams();
  if (visitId) params.append('visitId', visitId);
  if (appointmentId && !visitId) params.append('appointmentId', appointmentId);
  if (customerId) params.append('customerId', customerId);
  if (statusFilter && statusFilter !== 'all') params.append('status', statusFilter);
  if (kindFilter && kindFilter !== 'all') params.append('kind', kindFilter);
  params.append('limit', compact ? '25' : '100');

  const queryKey = ['booking-charges', visitId || null, appointmentId || null, customerId || null, statusFilter || 'all', kindFilter || 'all'];

  const { data, isLoading, error, refetch } = useQuery<{ items: BookingChargeRecord[]; total: number }>({
    queryKey,
    queryFn: async () => (await fetchApi(`/booking-charges?${params.toString()}`)) ?? { items: [], total: 0 },
  });

  const charges = data?.items || [];

  const collectMutation = useMutation({
    mutationFn: ({ id, method }: { id: string; method: string }) =>
      fetchApi(`/booking-charges/${id}/collect`, {
        method: 'POST',
        body: JSON.stringify({ method }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['booking-charges'] });
      toast.success('Charge collected');
    },
    onError: (err: unknown) => toast.error(err instanceof Error ? err.message : 'Failed to collect charge'),
  });

  const reasonActionMutation = useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: 'waive' | 'refund'; reason: string }) =>
      fetchApi(`/booking-charges/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ['booking-charges'] });
      toast.success(vars.action === 'waive' ? 'Charge waived' : 'Charge refunded');
      setReasonModal({ open: false, chargeId: '', action: 'waive', label: '' });
      setReasonText('');
    },
    onError: (err: unknown) => toast.error(err instanceof Error ? err.message : 'Action failed'),
  });

  // An empty list would say that nothing is owed.
  if (error && !data && (error as { status?: number }).status !== 403) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 p-3 text-sm text-on-surface">
        <span>Deposits and fees could not be loaded.</span>
        <Button type="button" size="sm" variant="outline" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  if (compact && !isLoading && charges.length === 0) {
    return null;
  }

  return (
    <>
      {compact ? (
        <div className="space-y-2 rounded-xl border border-border bg-muted/40 p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-on-surface">Deposits & Fee Charges</span>
            <Badge tone="neutral" size="sm">
              {charges.length}
            </Badge>
          </div>
          <div className="divide-y divide-border/70">
            {charges.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-on-surface">{KIND_LABELS[c.kind] || c.kind}</span>
                    <Badge tone={STATUS_TONE[c.status]} size="sm">
                      {c.status}
                    </Badge>
                  </div>
                  {c.reason && <p className="mt-0.5 truncate text-[11px] text-on-surface-variant">{c.reason}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-on-surface tabular-nums">
                    {formatMoney(c.amount, c.currency)}
                  </span>
                  {c.status === 'PENDING' && (
                    <>
                      <Button
                        type="button"
                        size="xs"
                        loading={collectMutation.isPending}
                        onClick={() => collectMutation.mutate({ id: c.id, method: 'COUNTER' })}
                      >
                        Collect
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        onClick={() =>
                          setReasonModal({
                            open: true,
                            chargeId: c.id,
                            action: 'waive',
                            label: KIND_LABELS[c.kind],
                          })
                        }
                      >
                        Waive
                      </Button>
                    </>
                  )}
                  {c.status === 'COLLECTED' && (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={() =>
                        setReasonModal({
                          open: true,
                          chargeId: c.id,
                          action: 'refund',
                          label: KIND_LABELS[c.kind],
                        })
                      }
                    >
                      Refund
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          {isLoading ? (
            <div className="p-8 text-center text-sm text-on-surface-variant">Loading fee charges...</div>
          ) : charges.length === 0 ? (
            <div className="p-12 text-center space-y-1">
              <p className="text-sm font-medium text-on-surface">No booking charges found</p>
              <p className="text-xs text-on-surface-variant">
                Deposits, late cancellation fees, and no-show charges will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/60 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    <th className="p-4">Date</th>
                    <th className="p-4">Type</th>
                    <th className="p-4">Reason</th>
                    <th className="p-4 text-right">Amount</th>
                    <th className="p-4 text-center">Status</th>
                    <th className="p-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {charges.map((c) => (
                    <tr key={c.id} className="transition-colors hover:bg-muted/40">
                      <td className="p-4 whitespace-nowrap text-xs text-on-surface-variant font-mono">
                        {new Date(c.createdAt).toLocaleString()}
                      </td>
                      <td className="p-4 whitespace-nowrap font-medium text-on-surface">
                        {KIND_LABELS[c.kind] || c.kind}
                      </td>
                      <td className="p-4 text-xs text-on-surface-variant max-w-xs truncate">
                        {c.reason || '—'}
                      </td>
                      <td className="p-4 text-right whitespace-nowrap font-mono font-semibold tabular-nums text-on-surface">
                        {formatMoney(c.amount, c.currency)}
                      </td>
                      <td className="p-4 text-center whitespace-nowrap">
                        <Badge tone={STATUS_TONE[c.status]} size="sm">
                          {c.status}
                        </Badge>
                      </td>
                      <td className="p-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {c.status === 'PENDING' && (
                            <>
                              <Button
                                type="button"
                                size="xs"
                                onClick={() => collectMutation.mutate({ id: c.id, method: 'COUNTER' })}
                                loading={collectMutation.isPending}
                              >
                                <Banknote className="size-3.5" />
                                Collect
                              </Button>
                              <Button
                                type="button"
                                size="xs"
                                variant="ghost"
                                onClick={() =>
                                  setReasonModal({
                                    open: true,
                                    chargeId: c.id,
                                    action: 'waive',
                                    label: KIND_LABELS[c.kind],
                                  })
                                }
                              >
                                <Ban className="size-3.5" />
                                Waive
                              </Button>
                            </>
                          )}
                          {c.status === 'COLLECTED' && (
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              onClick={() =>
                                setReasonModal({
                                  open: true,
                                  chargeId: c.id,
                                  action: 'refund',
                                  label: KIND_LABELS[c.kind],
                                })
                              }
                            >
                              <RotateCcw className="size-3.5" />
                              Refund
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <Dialog
        flush
        size="sm"
        open={reasonModal.open}
        onOpenChange={(open) => {
          if (!open) {
            setReasonModal({ open: false, chargeId: '', action: 'waive', label: '' });
            setReasonText('');
          }
        }}
      >
        <DialogHeader onClose={() => setReasonModal({ open: false, chargeId: '', action: 'waive', label: '' })}>
          <DialogTitle>
            {reasonModal.action === 'waive' ? 'Waive Fee Charge' : 'Refund Collected Charge'}
          </DialogTitle>
          <DialogDescription>
            Provide a short audit note for {reasonModal.label.toLowerCase()}.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field label="Reason">
            <Input
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder="e.g. Goodwill waiver for loyal customer"
              autoFocus
            />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setReasonModal({ open: false, chargeId: '', action: 'waive', label: '' })}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            variant={reasonModal.action === 'refund' ? 'destructive' : 'default'}
            disabled={!reasonText.trim()}
            loading={reasonActionMutation.isPending}
            onClick={() =>
              reasonActionMutation.mutate({
                id: reasonModal.chargeId,
                action: reasonModal.action,
                reason: reasonText.trim(),
              })
            }
          >
            Confirm
          </Button>
        </DialogFooter>
      </Dialog>
    </>
  );
}

