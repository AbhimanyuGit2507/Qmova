import React, { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import { CreditCard, FileText, Gift, Receipt, RefreshCw, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import {
  formatMajorMoney,
  getErrorMessage,
  getSubscriptionStatusMeta,
  SaTenantProfile,
} from '@/lib/super-admin';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
} from '@/components/ui';

interface BillingLedgerRow {
  id: string;
  kind: 'Transaction Receipt' | 'Platform Invoice';
  source: 'transactions' | 'invoices';
  reference: string;
  description: string;
  amountMajor: number;
  currency: string;
  status: string;
  date: string;
}

interface TenantBillingTabProps {
  tenant: SaTenantProfile;
  onOpenGrantModal: () => void;
}

export function TenantBillingTab({ tenant, onOpenGrantModal }: TenantBillingTabProps) {
  const queryClient = useQueryClient();
  const [ledgerFilter, setLedgerFilter] = useState<'all' | 'transactions' | 'invoices'>('all');
  const [receiptItem, setReceiptItem] = useState<BillingLedgerRow | null>(null);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const sub = tenant.subscription;
  const subStatusMeta = getSubscriptionStatusMeta(tenant.subscriptionStatus);

  const extendMutation = useMutation({
    mutationFn: (months: number) =>
      fetchApi(`/super-admin/tenants/${tenant.id}/extend-subscription`, {
        method: 'POST',
        body: JSON.stringify({ months }),
      }),
    onSuccess: (_, months) => {
      toast.success(`Extended subscription by ${months} month${months > 1 ? 's' : ''}`);
      queryClient.invalidateQueries({ queryKey: ['super-admin-tenant', tenant.id] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to extend subscription')),
  });

  const syncLimitsMutation = useMutation({
    mutationFn: () =>
      fetchApi(`/super-admin/tenants/${tenant.id}/sync-limits`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Synced plan resource quotas');
      queryClient.invalidateQueries({ queryKey: ['super-admin-tenant', tenant.id] });
      queryClient.invalidateQueries({ queryKey: ['super-admin-effective-limits', tenant.id] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to sync limits')),
  });

  const cancelMutation = useMutation({
    mutationFn: () =>
      fetchApi(`/super-admin/tenants/${tenant.id}/cancel-plan`, { method: 'POST' }),
    onSuccess: () => {
      toast.success('Subscription cancelled');
      setConfirmCancelOpen(false);
      queryClient.invalidateQueries({ queryKey: ['super-admin-tenant', tenant.id] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to cancel subscription')),
  });

  const transactions = useMemo(() => tenant.transactions || [], [tenant.transactions]);
  const invoices = useMemo(() => tenant.invoices || [], [tenant.invoices]);

  const ledgerRows = useMemo<BillingLedgerRow[]>(() => {
    const txRows: BillingLedgerRow[] = transactions.map((tx) => ({
      id: tx.id,
      kind: 'Transaction Receipt',
      source: 'transactions',
      reference: tx.transactionRef || tx.id.slice(0, 10),
      description: `${tx.planName || 'Plan'} (${(tx.billingInterval || 'monthly').toLowerCase()})`,
      amountMajor: tx.amountMajor ?? Number(tx.amount || 0) / 100,
      currency: tx.currency || 'ZAR',
      status: tx.status || 'UNKNOWN',
      date: tx.createdAt,
    }));

    const invRows: BillingLedgerRow[] = invoices.map((inv) => ({
      id: inv.id,
      kind: 'Platform Invoice',
      source: 'invoices',
      reference: `INV-${inv.id.slice(0, 8).toUpperCase()}`,
      description: inv.paidAt ? `Settled ${format(new Date(inv.paidAt), 'MMM d, yyyy')}` : 'Platform billing invoice',
      amountMajor: inv.amountMajor ?? Number(inv.amount || 0) / 100,
      currency: inv.currency || 'ZAR',
      status: inv.status || 'DRAFT',
      date: inv.createdAt,
    }));

    const combined =
      ledgerFilter === 'transactions'
        ? txRows
        : ledgerFilter === 'invoices'
          ? invRows
          : [...txRows, ...invRows];

    return combined.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [transactions, invoices, ledgerFilter]);

  return (
    <div className="space-y-5">
      <SectionCard>
        <SectionCardHeader
          title="Subscription & Complimentary License Controls"
          description="Manage active plan tier, extend by standard month terms, and inspect trial consumption."
          icon={<CreditCard />}
          actions={
            <>
              <Button size="sm" onClick={onOpenGrantModal}>
                <Gift className="size-3.5" />
                <span>Grant / Change Plan</span>
              </Button>
              {sub && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => syncLimitsMutation.mutate()}
                  loading={syncLimitsMutation.isPending}
                >
                  <RefreshCw className="size-3.5" />
                  <span>Sync Limits</span>
                </Button>
              )}
              {(tenant.subscriptionStatus === 'ACTIVE' || tenant.subscriptionStatus === 'TRIAL') && (
                <Button
                  variant="destructive-soft"
                  size="sm"
                  onClick={() => setConfirmCancelOpen(true)}
                >
                  <XCircle className="size-3.5" />
                  <span>Cancel Plan</span>
                </Button>
              )}
            </>
          }
        />

        <SectionCardBody className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-xl border border-border bg-surface-container-low p-3.5 text-xs">
            <div>
              <p className="text-on-surface-variant">Current Plan</p>
              <p className="mt-1 font-semibold text-on-surface">{sub?.plan?.name || 'No Plan'}</p>
            </div>
            <div>
              <p className="text-on-surface-variant">Status</p>
              <div className="mt-1 flex flex-wrap gap-1">
                <Badge tone={subStatusMeta.tone} size="sm" dot>{subStatusMeta.label}</Badge>
                {sub?.isComplimentary && <Badge tone="info" size="sm">Complimentary</Badge>}
              </div>
            </div>
            <div>
              <p className="text-on-surface-variant">Renewal / Expiry</p>
              <p className="mt-1 font-medium text-on-surface tabular-nums">
                {sub?.effectiveRenewalDate
                  ? format(new Date(sub.effectiveRenewalDate), 'MMM d, yyyy')
                  : '—'}
              </p>
            </div>
            <div>
              <p className="text-on-surface-variant">One-Time Trial</p>
              <div className="mt-1">
                <Badge tone={tenant.hasUsedTrial ? 'warning' : 'success'} size="sm">
                  {tenant.hasUsedTrial ? 'Used (Locked)' : 'Eligible'}
                </Badge>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-surface-container-low p-3.5 space-y-2">
            <p className="text-xs font-medium text-on-surface">Extend Active Term (Months)</p>
            <div className="grid grid-cols-4 gap-1.5">
              {[1, 3, 6, 12].map((m) => (
                <Button
                  key={m}
                  variant="outline"
                  size="xs"
                  disabled={!sub || extendMutation.isPending}
                  onClick={() => extendMutation.mutate(m)}
                >
                  +{m}m
                </Button>
              ))}
            </div>
            <p className="text-[11px] text-on-surface-variant">
              Standard month increments added cleanly from current expiry.
            </p>
          </div>
        </SectionCardBody>
      </SectionCard>

      {Array.isArray(sub?.grantHistory) && sub.grantHistory.length > 0 && (
        <SectionCard>
          <SectionCardHeader
            title="Admin Plan Grant History"
            description="Audit log of manual or complimentary subscriptions issued to this business."
          />
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Grant history">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                <tr>
                  <th className="px-4 py-2 font-medium">Granted Date</th>
                  <th className="px-4 py-2 font-medium">Plan</th>
                  <th className="px-4 py-2 font-medium">Term</th>
                  <th className="px-4 py-2 font-medium">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sub.grantHistory.map((g, idx) => (
                  <tr key={`${g.grantedAt}-${idx}`}>
                    <td className="px-4 py-2.5 text-on-surface-variant tabular-nums">
                      {g.grantedAt ? format(new Date(g.grantedAt), 'MMM d, yyyy HH:mm') : '—'}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-on-surface">
                      {g.planName} {g.isFree && <Badge tone="info" size="sm" className="ml-1">Free</Badge>}
                    </td>
                    <td className="px-4 py-2.5 text-on-surface-variant">
                      {g.isTrial ? 'Fixed Trial' : g.durationMonths ? `${g.durationMonths} mo` : 'Standard'}
                    </td>
                    <td className="px-4 py-2.5 text-on-surface-variant">{g.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      <SectionCard>
        <SectionCardHeader
          title="Invoices & Payment Receipts"
          description="Complete subscription purchase history, payment gateway transactions, and billing invoices."
          icon={<Receipt />}
          actions={
            <div className="inline-flex rounded-lg border border-border bg-surface-container-low p-0.5 text-xs">
              {(
                [
                  { id: 'all', label: `All (${transactions.length + invoices.length})` },
                  { id: 'transactions', label: `Receipts (${transactions.length})` },
                  { id: 'invoices', label: `Invoices (${invoices.length})` },
                ] as const
              ).map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setLedgerFilter(pill.id)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors cursor-pointer ${
                    ledgerFilter === pill.id
                      ? 'bg-card text-on-surface shadow-xs'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>
          }
        />

        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Invoices and payment receipts">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
              <tr>
                <th className="px-4 py-2.5 font-medium">Reference</th>
                <th className="px-4 py-2.5 font-medium">Type &amp; Plan</th>
                <th className="px-4 py-2.5 font-medium">Status</th>
                <th className="px-4 py-2.5 font-medium text-right">Amount</th>
                <th className="px-4 py-2.5 font-medium">Date</th>
                <th className="px-4 py-2.5 font-medium text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {ledgerRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8">
                    <EmptyState
                      icon={<FileText />}
                      title="No invoices or transactions recorded"
                      description={
                        sub?.isComplimentary
                          ? 'This workspace operates under a complimentary grant.'
                          : 'No subscription payments have been processed for this tenant yet.'
                      }
                    />
                  </td>
                </tr>
              ) : (
                ledgerRows.map((row) => {
                  const ok = ['COMPLETE', 'SUCCESS', 'SUCCEEDED', 'PAID'].includes(row.status.toUpperCase());
                  const pending = ['PENDING', 'PROCESSING', 'DRAFT'].includes(row.status.toUpperCase());
                  return (
                    <tr key={`${row.source}-${row.id}`} className="hover:bg-surface-container-low/60 transition-colors">
                      <td className="px-4 py-3 font-mono text-on-surface-variant">{row.reference}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-on-surface">{row.kind}</p>
                        <p className="text-[11px] text-on-surface-variant">{row.description}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={ok ? 'success' : pending ? 'warning' : 'danger'} size="sm" dot>
                          {row.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold text-on-surface tabular-nums">
                        {formatMajorMoney(row.amountMajor, row.currency)}
                      </td>
                      <td className="px-4 py-3 text-on-surface-variant tabular-nums">
                        {row.date ? format(new Date(row.date), 'MMM d, yyyy HH:mm') : '—'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Button variant="ghost" size="xs" onClick={() => setReceiptItem(row)}>
                          View
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={Boolean(receiptItem)} onOpenChange={(v) => !v && setReceiptItem(null)} size="sm" flush>
        <DialogHeader onClose={() => setReceiptItem(null)}>
          <DialogTitle>{receiptItem?.kind}</DialogTitle>
          <DialogDescription className="font-mono">{receiptItem?.reference}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3 text-xs">
          <div className="flex items-center justify-between border-b border-border pb-2.5">
            <span className="text-on-surface-variant">Business</span>
            <span className="font-semibold text-on-surface">{tenant.name}</span>
          </div>
          <div className="flex items-center justify-between border-b border-border pb-2.5">
            <span className="text-on-surface-variant">Description</span>
            <span className="font-medium text-on-surface">{receiptItem?.description}</span>
          </div>
          <div className="flex items-center justify-between border-b border-border pb-2.5">
            <span className="text-on-surface-variant">Status</span>
            <Badge tone="neutral" size="sm">{receiptItem?.status}</Badge>
          </div>
          <div className="flex items-center justify-between border-b border-border pb-2.5">
            <span className="text-on-surface-variant">Date Issued</span>
            <span className="font-medium text-on-surface tabular-nums">
              {receiptItem?.date ? format(new Date(receiptItem.date), 'PPP p') : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="font-semibold text-on-surface">Total Amount</span>
            <span className="text-base font-semibold font-mono text-on-surface tabular-nums">
              {receiptItem ? formatMajorMoney(receiptItem.amountMajor, receiptItem.currency) : '—'}
            </span>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setReceiptItem(null)}>Close</Button>
        </DialogFooter>
      </Dialog>

      <ConfirmModal
        isOpen={confirmCancelOpen}
        onClose={() => setConfirmCancelOpen(false)}
        onConfirm={() => cancelMutation.mutate()}
        title="Cancel Tenant Subscription"
        description={`Immediately cancel ${tenant.name}'s current plan (${sub?.plan?.name || 'Active plan'})?`}
        confirmText="Cancel Subscription"
        variant="danger"
        isLoading={cancelMutation.isPending}
      />
    </div>
  );
}
