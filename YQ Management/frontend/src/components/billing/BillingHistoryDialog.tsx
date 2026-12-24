import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, X } from 'lucide-react';
import { toast } from 'sonner';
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
  Spinner,
  Tabs,
} from '@/components/ui';
import { fetchApi } from '../../lib/api';
import { InvoiceDialog } from './InvoiceDialog';
import { isPaidTransaction, type BillingTransaction } from './payment-return';
import { formatMinor } from './plan-display';

const LABELS: Record<string, { label: string; tone: 'success' | 'warning' | 'neutral' | 'danger' }> = {
  PENDING: { label: 'Waiting for payment', tone: 'warning' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
  EXPIRED: { label: 'Not paid in time', tone: 'neutral' },
  FAILED: { label: 'Failed', tone: 'danger' },
};

export function BillingHistoryDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'paid' | 'all'>('paid');
  const [invoiceFor, setInvoiceFor] = useState<string | null>(null);
  const { data, isLoading } = useQuery<{
    transactions?: { transactions?: BillingTransaction[] };
  } | null>({
    queryKey: ['workspace-billing'],
    queryFn: () => fetchApi('/billing/workspace'),
    enabled: open,
  });
  const all = data?.transactions?.transactions ?? [];
  const shown = tab === 'paid' ? all.filter(isPaidTransaction) : all;

  const cancel = useMutation({
    mutationFn: (transactionId: string) =>
      fetchApi('/payments/cancel', {
        method: 'POST',
        body: JSON.stringify({ transactionId }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace-billing'] });
      toast.success('Checkout cancelled');
    },
    onError: (err: Error) => toast.error(err.message || 'Could not cancel the checkout'),
  });

  return (
    <>
      <Dialog open={open} onOpenChange={(next) => !next && onClose()} size="lg" flush>
        <DialogHeader onClose={onClose}>
          <DialogTitle>Billing history</DialogTitle>
          <DialogDescription>Your last 20 payments and checkouts.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Tabs
            variant="pills"
            aria-label="Billing records"
            value={tab}
            onChange={setTab}
            items={[
              { id: 'paid', label: 'Paid' },
              { id: 'all', label: 'All activity' },
            ]}
          />
          {isLoading ? (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          ) : shown.length === 0 ? (
            <EmptyState
              icon={<FileText />}
              title={tab === 'paid' ? 'No payments yet' : 'No activity yet'}
              description="Invoices and receipts appear here after you pay."
            />
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
              {shown.map((tx) => {
                const paid = isPaidTransaction(tx);
                const status = (tx.status ?? '').toUpperCase();
                const view = paid
                  ? { label: 'Paid', tone: 'success' as const }
                  : (LABELS[status] ?? { label: status, tone: 'neutral' as const });
                return (
                  <li
                    key={tx.id}
                    className="flex flex-col gap-3 bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-mono text-xs font-medium text-on-surface">
                          {tx.transactionRef || tx.id.slice(0, 8)}
                        </span>
                        <Badge tone={view.tone} size="sm">
                          {view.label}
                        </Badge>
                      </div>
                      <p className="text-xs text-on-surface-variant">
                        {tx.createdAt
                          ? new Date(tx.createdAt).toLocaleString('en-ZA', {
                              dateStyle: 'medium',
                              timeStyle: 'short',
                            })
                          : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-sm font-semibold tabular-nums text-on-surface">
                        {formatMinor(tx.amount ?? 0, tx.currency || 'ZAR', true)}
                      </span>
                      {status === 'PENDING' && (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          loading={cancel.isPending && cancel.variables === tx.id}
                          onClick={() => cancel.mutate(tx.id)}
                        >
                          <X className="size-3" />
                          Cancel
                        </Button>
                      )}
                      {paid && (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => setInvoiceFor(tx.id)}
                        >
                          <FileText className="size-3" />
                          View
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
      </Dialog>
      <InvoiceDialog transactionId={invoiceFor} onClose={() => setInvoiceFor(null)} />
    </>
  );
}
