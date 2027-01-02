import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { FileText, MessageSquare, QrCode, Undo2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { canTakePayments } from '@yq/shared';
import { RefundDialog, type RefundablePayment } from '@/components/billing/RefundDialog';
import { useAuth } from '@/components/AuthContext';
import { BookingChargesCard } from '@/components/booking-rules/BookingChargesCard';
import { Badge, Button, Skeleton } from '@/components/ui';
import { fetchApi, getBackendUrl } from '@/lib/api';
import { formatMinorCurrency } from '@/lib/currency';
import { BillEditor, type VisitBill } from './BillEditor';
import { getSteps, getVisitPhone, isClosedState } from './helpers';
import { Section, type VisitTabProps } from './parts';

const REFUND_ROLES = ['OWNER', 'ADMIN', 'MANAGER', 'SUPER_ADMIN'];

const PAID_BY: Record<string, string> = {
  CASH: 'Cash',
  CARD_TERMINAL: 'Card',
  EFT: 'EFT',
  OTHER: 'Other',
};

export function BillingTab({ visit, controller }: VisitTabProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const takesPayments = canTakePayments(user);
  const canRefund = REFUND_ROLES.includes(user?.role ?? '');
  const phone = getVisitPhone(visit);
  const open = !isClosedState(visit.currentState);
  const [payLink, setPayLink] = useState<string | null>(null);
  const [refunding, setRefunding] = useState<RefundablePayment | null>(null);

  const payments: AnyFixMe[] = Array.isArray(visit.bookingPayments) ? visit.bookingPayments : [];
  const received = payments.filter((p) => ['SUCCEEDED', 'REFUNDED', 'PARTIALLY_REFUNDED'].includes(p.status));
  const pending = payments.find((p) => ['PENDING', 'PENDING_COUNTER'].includes(p.status));

  const { data: bill } = useQuery({
    // Read again whenever a payment or the balance changes.
    queryKey: ['visit-bill', visit.id, visit.balanceDue ?? null, received.length],
    queryFn: () => fetchApi(`/visits/${visit.id}/bill`) as Promise<VisitBill>,
  });
  const { data: account } = useQuery<AnyFixMe>({
    queryKey: ['tenant-payments', 'status'],
    queryFn: () => fetchApi('/tenant-payments/status'),
    staleTime: 5 * 60_000,
  });
  const paysOnline = Boolean(account?.isOnlinePaymentsEnabled);

  const sendLink = useMutation({
    mutationFn: () =>
      fetchApi(`/messages/inbox/${encodeURIComponent(phone || '')}/payment-link`, {
        method: 'POST',
        body: JSON.stringify({ visitId: visit.id }),
      }),
    onSuccess: () => {
      toast.success('Payment link sent on WhatsApp');
      void queryClient.invalidateQueries({ queryKey: ['visit-bill', visit.id] });
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Could not send the payment link'),
  });

  const makeLink = useMutation({
    mutationFn: async () => {
      const step = getSteps(visit).find((s) => s.type === 'PAYMENT' && ['ACTIVE', 'IN_PROGRESS'].includes(s.status));
      const res = await fetchApi<{ url: string }>('/tenant-payments/pay-link', {
        method: 'POST',
        body: JSON.stringify({ visitId: visit.id, visitStepId: step?.id }),
      });
      return res!.url;
    },
    onSuccess: (url) => {
      setPayLink(url);
      void queryClient.invalidateQueries({ queryKey: ['visit-bill', visit.id] });
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Could not make a payment link'),
  });

  if (!bill) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-5 w-1/2" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  const money = (cents: number) => formatMinorCurrency(cents, bill.currency);
  const owes = bill.balanceDue > 0;
  const status = !owes && received.length > 0 ? 'Paid' : owes && bill.paid > 0 ? 'Part paid' : owes ? 'Not paid' : null;

  return (
    <div className="flex flex-col gap-5">
      <Section
        title="Bill"
        action={
          status && (
            <Badge tone={status === 'Paid' ? 'success' : 'warning'} size="sm" dot>
              {status}
            </Badge>
          )
        }
      >
        <BillEditor visitId={visit.id} bill={bill} canEdit={open} />

        <dl className="mt-1 grid grid-cols-[1fr_auto] gap-y-1.5 border-t border-border pt-3 text-sm">
          <dt className="text-on-surface-variant">Total</dt>
          <dd className="text-right tabular-nums text-on-surface">{money(bill.total)}</dd>
          {bill.paid > 0 && (
            <>
              <dt className="text-on-surface-variant">Paid</dt>
              <dd className="text-right tabular-nums text-on-surface">{money(bill.paid)}</dd>
            </>
          )}
          <dt className="text-base font-semibold text-on-surface">Still to pay</dt>
          <dd className="text-right text-base font-bold tabular-nums text-on-surface">{money(bill.balanceDue)}</dd>
        </dl>

        {owes && takesPayments && (
          <Button
            block
            onClick={() =>
              controller.openRecordPayment(visit, {
                amountCents: bill.balanceDue,
                currency: bill.currency,
                pendingPaymentId: pending?.amount === bill.balanceDue ? pending?.id : undefined,
              })
            }
          >
            Take payment
          </Button>
        )}
        {owes && !takesPayments && (
          <p className="text-sm text-on-surface-variant">
            Someone who takes payments collects this. An owner or admin can turn it on for you under Team &amp; Staff.
          </p>
        )}

        {owes && bill.askedToPayAt && (
          <p className="text-sm text-on-surface-variant">
            Payment link made {formatDistanceToNow(new Date(bill.askedToPayAt), { addSuffix: true })}, not paid yet.
          </p>
        )}
        {owes && paysOnline && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" className="flex-1" loading={makeLink.isPending} onClick={() => makeLink.mutate()}>
              <QrCode className="size-4" aria-hidden />
              Show a QR to pay by phone
            </Button>
            {phone && controller.tenant?.whatsappConnected && (
              <Button size="sm" variant="outline" className="flex-1" loading={sendLink.isPending} onClick={() => sendLink.mutate()}>
                <MessageSquare className="size-4" aria-hidden />
                Send a WhatsApp pay link
              </Button>
            )}
          </div>
        )}
        {owes && payLink && (
          <div className="flex items-center gap-4 rounded-xl border border-border p-3">
            <div className="rounded-lg bg-white p-2">
              <QRCodeSVG value={payLink} size={112} />
            </div>
            <div className="flex flex-col items-start gap-2 text-sm text-on-surface">
              The customer scans this and pays {money(bill.balanceDue)} on their phone.
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard.writeText(payLink);
                  toast.success('Link copied');
                }}
              >
                Copy the link
              </Button>
            </div>
          </div>
        )}
      </Section>

      {received.length > 0 && (
        <Section
          title="Payments"
          action={
            <Button size="sm" variant="ghost" onClick={() => controller.showInvoice(visit.id)}>
              <FileText className="size-4" aria-hidden />
              Invoice
            </Button>
          }
        >
          <ul className="flex flex-col divide-y divide-border">
            {received.map((p) => (
              <li key={p.id} className="flex min-h-11 items-center justify-between gap-3 py-1.5 text-sm">
                <span className="min-w-0 text-on-surface">
                  <span className="tabular-nums">{p.amount === 0 ? 'Free' : money(p.amount)}</span>
                  <span className="text-on-surface-variant">
                    {p.amount === 0 ? '' : ` ${PAID_BY[p.method] ?? 'Online'}`}
                    {p.refundedAmount > 0 && `, ${money(p.refundedAmount)} refunded`}
                  </span>
                  {p.proofUrl &&
                    (p.proofUrl.startsWith('/uploads/') ? (
                      <a
                        href={`${getBackendUrl()}${p.proofUrl}`}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-2 font-medium text-primary underline"
                      >
                        View slip
                      </a>
                    ) : (
                      <span className="ml-2 text-on-surface-variant">Ref {p.proofUrl}</span>
                    ))}
                </span>
                {canRefund && p.amount > (p.refundedAmount || 0) && (
                  <Button size="sm" variant="ghost" onClick={() => setRefunding(p)}>
                    <Undo2 className="size-4" aria-hidden />
                    Refund
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <BookingChargesCard visitId={visit.id} appointmentId={visit.appointmentId} compact />
      <RefundDialog payment={refunding} onClose={() => setRefunding(null)} />
    </div>
  );
}
