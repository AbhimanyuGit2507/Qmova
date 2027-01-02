import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Hourglass } from 'lucide-react';
import { toast } from 'sonner';
import { Button, ConfirmDialog, SectionCard, SectionCardBody, SectionCardHeader } from '@/components/ui';
import { fetchApi } from '@/lib/api';
import { formatBranchDate } from '@/lib/branch-time';
import { formatMoney } from '@/lib/invoicePdf';

interface AskedPayment {
  id: string;
  amount: number;
  currency: string;
  description: string | null;
  askedAt: string;
  url: string;
  customer: { name: string | null; phone: string | null } | null;
  location: { name: string; timezone: string | null } | null;
}

const SHOWN = 5;

/** Customers who got a pay link and have not paid yet. Hidden when there are none. */
export function AskedPayments({ locationId, canChange }: { locationId: string; canChange: boolean }) {
  const queryClient = useQueryClient();
  const [all, setAll] = useState(false);
  const [stopping, setStopping] = useState<AskedPayment | null>(null);
  const queryKey = ['payments-records', 'asked', locationId];
  const { data: asked = [] } = useQuery<AskedPayment[]>({
    queryKey,
    queryFn: async () => (await fetchApi(`/tenant-payments/requests?locationId=${locationId}`)) ?? [],
  });
  const stop = useMutation({
    mutationFn: (id: string) => fetchApi(`/tenant-payments/requests/${id}/withdraw`, { method: 'POST' }),
    onSuccess: () => toast.success('The link no longer takes a payment.'),
    onError: (err: Error) => toast.error(err.message || 'Could not do that. Please try again.'),
    onSettled: () => {
      setStopping(null);
      void queryClient.invalidateQueries({ queryKey });
    },
  });

  if (asked.length === 0) return null;
  return (
    <SectionCard>
      <SectionCardHeader
        icon={<Hourglass className="text-primary" />}
        title={`Asked, not paid yet (${asked.length})`}
        description="These customers have a pay link. They drop off this list once they pay."
      />
      <SectionCardBody className="p-0">
        <ul className="divide-y divide-border">
          {(all ? asked : asked.slice(0, SHOWN)).map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
              <div className="min-w-0 flex-1 basis-48">
                <p className="truncate text-sm font-medium text-on-surface">{a.customer?.name || 'Walk-in customer'}</p>
                <p className="truncate text-xs text-on-surface-variant">
                  {[
                    a.description,
                    a.location?.name,
                    `asked ${formatBranchDate(a.askedAt, a.location?.timezone, { day: 'numeric', month: 'short' })}`,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </p>
              </div>
              <span className="font-mono text-sm font-semibold tabular-nums text-on-surface">
                {formatMoney(a.amount, a.currency)}
              </span>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="min-h-11 sm:min-h-0"
                  onClick={() => {
                    void navigator.clipboard.writeText(a.url);
                    toast.success('Link copied');
                  }}
                >
                  <Copy className="size-4" aria-hidden />
                  Copy link
                </Button>
                {canChange && (
                  <Button size="sm" variant="ghost" className="min-h-11 sm:min-h-0" onClick={() => setStopping(a)}>
                    Stop asking
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
        {asked.length > SHOWN && (
          <Button variant="ghost" block onClick={() => setAll(!all)}>
            {all ? 'Show fewer' : `Show all ${asked.length}`}
          </Button>
        )}
      </SectionCardBody>
      <ConfirmDialog
        open={Boolean(stopping)}
        title="Stop asking for this payment?"
        confirmLabel="Stop asking"
        loading={stop.isPending}
        onConfirm={() => stopping && stop.mutate(stopping.id)}
        onClose={() => setStopping(null)}
      >
        The pay link of {stopping?.customer?.name || 'this customer'} stops working. The bill itself does not change, and
        you can make a new link from the visit.
      </ConfirmDialog>
    </SectionCard>
  );
}
