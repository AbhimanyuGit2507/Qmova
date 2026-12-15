import React, { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Banknote, CheckCircle2, CreditCard, FileText, Landmark, MessageSquare, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi, getBackendUrl } from '@/lib/api';
import { useLocation } from '@/components/LocationContext';
import { useAuth } from '@/components/AuthContext';
import InvoiceBuilder from '@/components/InvoiceBuilder';
import { BookingChargesCard } from '@/components/booking-rules/BookingChargesCard';
import { Badge, Button, Card } from '@/components/ui';
import type { StatusTone } from '@/lib/visit-status';
import { getSteps, getVisitPhone } from './helpers';
import { Section, type VisitTabProps } from './parts';

export interface BillingModel {
  currency: string;
  paymentTiming: string;
  checkinPayMode: string;
  succeededPayments: AnyFixMe[];
  succeededPayment: AnyFixMe | null;
  pendingPayment: AnyFixMe | null;
  pendingCounterPayment: AnyFixMe | null;
  totalPaidCents: number;
  remainingBalanceCents: number;
  effectiveCollectCents: number;
  isFullyPaid: boolean;
  isPartiallyPaid: boolean;
  isPendingPaymentState: boolean;
}

/** Everything the Billing tab shows, or null when this visit has nothing to bill. */
export function computeBilling(visit: AnyFixMe, services: AnyFixMe[] = []): BillingModel | null {
  const isPendingPaymentState = visit?.currentState === 'PENDING_PAYMENT';
  // Prefer the latest service record (to pick up freshly configured prices).
  const activeService =
    services.find(
      (s) =>
        s.id === visit?.serviceId ||
        s.id === visit?.service?.id ||
        (visit?.service?.name && s.name?.trim().toLowerCase() === visit.service.name?.trim().toLowerCase()),
    ) || visit?.service;

  const paymentStep = getSteps(visit).find(
    (s) => s.type === 'PAYMENT' && s.status !== 'DONE' && s.status !== 'SKIPPED' && !s.isSkipped,
  );
  const stepPrice = paymentStep?.templateStep?.stepPrice || paymentStep?.amountCharged || 0;

  const basePrice =
    activeService?.basePrice > 0
      ? activeService.basePrice
      : visit?.service?.basePrice > 0
        ? visit.service.basePrice
        : stepPrice;

  const priceCurrency =
    activeService?.priceCurrency ||
    visit?.service?.priceCurrency ||
    paymentStep?.templateStep?.stepPriceCurrency ||
    'ZAR';

  const flow = activeService?.serviceFlow || visit?.service?.serviceFlow;
  const paymentTiming = flow?.paymentTiming || 'NONE';
  const checkinPayMode = flow?.checkinPayMode || 'COUNTER_ONLY';
  const isFlowPaymentEnabled =
    paymentTiming !== 'NONE' ||
    checkinPayMode === 'COUNTER_ONLY' ||
    checkinPayMode === 'ONLINE_OR_COUNTER' ||
    checkinPayMode === 'BOTH';
  const hasPaymentObligation = basePrice > 0 || isFlowPaymentEnabled;

  const payments: AnyFixMe[] = Array.isArray(visit?.bookingPayments) ? visit.bookingPayments : [];
  const succeededPayments = payments.filter((p) => p.status === 'SUCCEEDED');
  const totalPaidCents = succeededPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
  const succeededPayment = succeededPayments[succeededPayments.length - 1] || null;
  const pendingPayment = payments.find((p) => p.status === 'PENDING') || null;
  const pendingCounterPayment = payments.find((p) => p.status === 'PENDING_COUNTER') || null;
  const remainingBalanceCents =
    typeof visit?.balanceDue === 'number' ? visit.balanceDue : Math.max(0, basePrice - totalPaidCents);

  if (
    !succeededPayment &&
    !pendingPayment &&
    !pendingCounterPayment &&
    !isPendingPaymentState &&
    !hasPaymentObligation &&
    remainingBalanceCents <= 0
  ) {
    return null;
  }

  return {
    currency: succeededPayment?.currency || pendingPayment?.currency || priceCurrency,
    paymentTiming,
    checkinPayMode,
    succeededPayments,
    succeededPayment,
    pendingPayment,
    pendingCounterPayment,
    totalPaidCents,
    remainingBalanceCents,
    effectiveCollectCents:
      remainingBalanceCents > 0 ? remainingBalanceCents : pendingPayment ? pendingPayment.amount : basePrice,
    isFullyPaid: (basePrice > 0 && totalPaidCents >= basePrice) || (basePrice === 0 && succeededPayments.length > 0),
    isPartiallyPaid: totalPaidCents > 0 && remainingBalanceCents > 0,
    isPendingPaymentState,
  };
}

export function useVisitServices() {
  const { activeLocationId } = useLocation();
  const locParam = activeLocationId && activeLocationId !== 'all' ? `?locationId=${activeLocationId}` : '';
  const { data } = useQuery({
    queryKey: ['services', activeLocationId],
    queryFn: () => fetchApi(`/service${locParam}`).catch(() => []),
  });
  return (Array.isArray(data) ? data : []) as AnyFixMe[];
}

function methodLabel(b: BillingModel): string {
  const sp = b.succeededPayment;
  if (sp) {
    if (sp.method === 'CARD_TERMINAL') return 'Card machine (POS)';
    if (sp.method === 'CASH') return 'Cash';
    if (sp.method === 'EFT') return 'EFT / bank';
    return sp.method || sp.stripePaymentMethodType || 'Online';
  }
  if (b.checkinPayMode === 'COUNTER_ONLY') return 'Pay at counter';
  if (b.checkinPayMode === 'STRIPE_ONLY') return 'Online';
  return 'Online or counter';
}

function statusBadge(b: BillingModel): { tone: StatusTone; label: string } {
  const money = (cents: number) => `${b.currency} ${(cents / 100).toFixed(2)}`;
  if (b.isFullyPaid) return { tone: 'success', label: 'Paid' };
  if (b.isPartiallyPaid) return { tone: 'warning', label: `Part paid (${money(b.remainingBalanceCents)} due)` };
  if (b.pendingCounterPayment) return { tone: 'warning', label: 'Pay at counter' };
  if (b.isPendingPaymentState || b.pendingPayment) return { tone: 'warning', label: 'Payment due' };
  if (b.paymentTiming === 'BOOKING') return { tone: 'info', label: 'Pay online at booking' };
  if (b.paymentTiming === 'CHECKIN') return { tone: 'info', label: 'Pay at counter check-in' };
  if (b.checkinPayMode === 'COUNTER_ONLY' || b.paymentTiming === 'CHECKOUT') {
    return { tone: 'info', label: 'Pay at counter check-out' };
  }
  return { tone: 'neutral', label: 'Unpaid' };
}

const REFUND_ROLES = ['OWNER', 'ADMIN', 'MANAGER', 'SUPER_ADMIN'];

export function BillingTab({ visit, controller }: VisitTabProps) {
  const services = useVisitServices();
  const qc = useQueryClient();
  const { user } = useAuth();
  const canRefund = REFUND_ROLES.includes(user?.role ?? '');
  const phone = getVisitPhone(visit);
  const [paymentLink, setPaymentLink] = useState<string | null>(null);
  const [confirmRefundId, setConfirmRefundId] = useState<string | null>(null);
  const billing = computeBilling(visit, services);

  const sendLink = useMutation({
    mutationFn: () =>
      fetchApi(`/messages/inbox/${encodeURIComponent(phone || '')}/payment-link`, {
        method: 'POST',
        body: JSON.stringify({ visitId: visit.id }),
      }),
    onSuccess: () => toast.success('Payment link sent on WhatsApp'),
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Failed to send payment link'),
  });

  const refund = useMutation({
    mutationFn: (paymentId: string) =>
      fetchApi(`/tenant-payments/${paymentId}/refund`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Refunded from visit drawer' }),
      }),
    onSuccess: () => {
      setConfirmRefundId(null);
      qc.invalidateQueries({ queryKey: ['visit-detail', visit.id] });
      qc.invalidateQueries({ queryKey: ['visits'] });
      qc.invalidateQueries({ queryKey: ['payments-records'] });
      toast.success('Payment refunded');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Failed to refund payment'),
  });

  const activePaymentStep = (visit.itinerary || getSteps(visit)).find(
    (s: AnyFixMe) => (s.status === 'IN_PROGRESS' || s.status === 'QUEUED' || s.status === 'ACTIVE') && s.type === 'PAYMENT',
  );

  if (!billing) {
    return (
      <div className="flex flex-col gap-4">
        <BookingChargesCard
          visitId={visit.id}
          appointmentId={visit.appointmentId}
          compact
        />
      </div>
    );
  }
  const money = (cents: number) => `${billing.currency} ${(cents / 100).toFixed(2)}`;
  const badge = statusBadge(billing);

  const collect = (method: 'CASH' | 'CARD_TERMINAL' | 'EFT') =>
    controller.openRecordPayment(visit, {
      method,
      amountCents: billing.effectiveCollectCents,
      currency: billing.currency,
      pendingPaymentId: billing.pendingPayment?.id,
    });

  return (
    <div className="flex flex-col gap-4">
      {activePaymentStep && (
        <Card className="gap-3 border-info/30 bg-info-soft p-3.5">
          <h4 className="flex items-center gap-1.5 text-sm font-semibold text-info">
            <Banknote className="size-4" />
            Payment required (workflow step)
          </h4>
          <InvoiceBuilder
            visitId={visit.id}
            visitStepId={activePaymentStep.id}
            tenant={controller.tenant}
            onLinkGenerated={(link: string) => setPaymentLink(link)}
            existingLink={paymentLink}
          />
          {paymentLink && (
            <div className="mt-1 flex flex-col items-center gap-3 border-t border-info/30 pt-3">
              <div className="rounded-lg bg-white p-2 shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(paymentLink)}`}
                  alt="Payment QR"
                  className="size-24"
                />
              </div>
              <div className="flex w-full gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    navigator.clipboard.writeText(paymentLink);
                    toast.success('Link copied to clipboard!');
                  }}
                >
                  Copy link
                </Button>
                <a
                  href={`https://wa.me/${visit.customer?.phone?.replace(/\D/g, '') || ''}?text=${encodeURIComponent(`Here is your secure payment link: ${paymentLink}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-8 flex-1 items-center justify-center rounded-lg bg-success px-3 text-[13px] font-semibold text-white hover:opacity-90 dark:text-zinc-950"
                >
                  WhatsApp
                </a>
              </div>
            </div>
          )}
        </Card>
      )}

      <Section
        title="Payment & billing"
        action={
          <Badge tone={badge.tone} size="sm" dot>
            {badge.label}
          </Badge>
        }
      >
        <dl className="grid grid-cols-2 gap-2 rounded-xl bg-surface-container px-3 py-2.5 text-sm">
          <div>
            <dt className="text-[10px] font-semibold uppercase text-on-surface-variant">
              {billing.isPartiallyPaid ? 'Paid / remaining due' : 'Amount'}
            </dt>
            <dd className="font-mono font-bold text-on-surface">
              {billing.isPartiallyPaid ? (
                `${money(billing.totalPaidCents)} / ${money(billing.remainingBalanceCents)}`
              ) : billing.isFullyPaid ? (
                money(billing.totalPaidCents)
              ) : billing.effectiveCollectCents > 0 ? (
                money(billing.effectiveCollectCents)
              ) : (
                <span className="font-sans text-xs font-medium text-warning">Enter at counter</span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-semibold uppercase text-on-surface-variant">Method</dt>
            <dd className="font-medium text-on-surface">{methodLabel(billing)}</dd>
          </div>
        </dl>

        {billing.succeededPayments.length > 0 && (
          <ul className="flex flex-col gap-1">
            {billing.succeededPayments.map((sp, i) => (
              <li
                key={sp.id || i}
                className="flex items-center justify-between gap-2 rounded-lg border border-border px-2.5 py-1.5 text-[11px]"
              >
                <span className="font-medium text-on-surface">
                  #{i + 1}: {sp.method || 'Payment'} ({money(sp.amount || 0)})
                </span>
                {sp.proofUrl ? (
                  sp.proofUrl.startsWith('/uploads/') ? (
                    <a
                      href={`${getBackendUrl()}${sp.proofUrl}`}
                      target="_blank"
                      rel="noreferrer"
                      className="max-w-32 truncate font-mono font-bold text-primary underline"
                    >
                      Slip ↗
                    </a>
                  ) : (
                    <span className="max-w-32 truncate font-mono text-on-surface-variant">{sp.proofUrl}</span>
                  )
                ) : sp.description && sp.description !== 'Manual Payment at Counter' ? (
                  <span className="max-w-36 truncate text-on-surface-variant">{sp.description}</span>
                ) : null}
                {canRefund && sp.id && (
                  <Button
                    size="xs"
                    variant={confirmRefundId === sp.id ? 'destructive-soft' : 'ghost'}
                    loading={refund.isPending && refund.variables === sp.id}
                    onClick={() => (confirmRefundId === sp.id ? refund.mutate(sp.id) : setConfirmRefundId(sp.id))}
                    title="Refund this payment"
                  >
                    <Undo2 className="size-3.5" />
                    {confirmRefundId === sp.id ? 'Confirm refund' : 'Refund'}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}

        {billing.isFullyPaid ? (
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-xs text-on-surface-variant">
              <CheckCircle2 className="size-3.5 text-success" />
              Payment recorded in full
            </span>
            <Button size="sm" variant="outline" onClick={() => controller.showInvoice(visit.id)}>
              <FileText className="size-4" />
              View invoice
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" variant="success" onClick={() => collect('CASH')}>
                <Banknote className="size-4" />
                Cash
              </Button>
              <Button size="sm" onClick={() => collect('CARD_TERMINAL')}>
                <CreditCard className="size-4" />
                Card / POS
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" className="flex-1" onClick={() => collect('EFT')}>
                <Landmark className="size-4" />
                EFT / bank
              </Button>
              {billing.succeededPayments.length > 0 && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => controller.showInvoice(visit.id)}
                  title="View or generate invoice"
                >
                  <FileText className="size-4" />
                  Invoice
                </Button>
              )}
            </div>
            {phone && (
              <Button
                size="sm"
                variant="outline"
                loading={sendLink.isPending}
                onClick={() => sendLink.mutate()}
                title="Send the customer a link to pay online"
              >
                <MessageSquare className="size-4" />
                Send pay link on WhatsApp
              </Button>
            )}
            <p className="text-center text-[11px] text-on-surface-variant">
              Enter a custom amount, attach slip proof and send a receipt on WhatsApp.
            </p>
          </div>
        )}
      </Section>

      <BookingChargesCard
        visitId={visit.id}
        appointmentId={visit.appointmentId}
        compact
      />
    </div>
  );
}
