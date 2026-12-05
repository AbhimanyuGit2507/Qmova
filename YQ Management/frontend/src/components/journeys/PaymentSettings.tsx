import * as React from 'react';
import { AlertCircle } from 'lucide-react';
import { Badge, Button, Notice } from '@/components/ui';
import type { CheckinPayMode, JourneyFlow, PaymentTiming } from '@/types/journey';
import { ToggleRow } from './parts';

export type FlowPaymentPatch = Partial<
  Pick<JourneyFlow, 'paymentTiming' | 'checkinPayMode' | 'allowUnpaidCheckout' | 'autoSendInvoice'>
>;

interface Props {
  flow: JourneyFlow;
  onlinePaymentsActive: boolean;
  stripeConnected: boolean;
  onUpdate: (patch: FlowPaymentPatch) => void;
  onConnectStripe: () => void;
}

function Choice({
  active,
  disabled,
  title,
  onClick,
  children,
}: {
  active: boolean;
  disabled?: boolean;
  title?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      size="sm"
      variant={active ? 'default' : 'outline'}
      aria-pressed={active}
      disabled={disabled}
      title={title}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}

/** How and when this journey collects payment. Each choice saves straight away. */
export function PaymentSettings({ flow, onlinePaymentsActive, stripeConnected, onUpdate, onConnectStripe }: Props) {
  const timing = flow.paymentTiming;
  const mode: CheckinPayMode = flow.checkinPayMode || 'COUNTER_ONLY';
  const paid = timing !== 'NONE';
  const offlineHint = onlinePaymentsActive ? undefined : 'Enable online payments in Settings > Payments';

  const when: { value: PaymentTiming; label: React.ReactNode; active: boolean }[] =
    mode === 'STRIPE_ONLY'
      ? [
          {
            value: 'BOOKING',
            label: (
              <>
                Pay at booking (online) <Badge size="sm" tone="success">Recommended</Badge>
              </>
            ),
            active: (timing || 'BOOKING') === 'BOOKING' || timing === 'CHECKIN',
          },
          { value: 'CHECKOUT', label: 'Pay at counter checkout (Stripe link/QR)', active: timing === 'CHECKOUT' },
        ]
      : mode === 'BOTH'
        ? [
            { value: 'BOOKING', label: 'Online at booking (or counter check-in)', active: timing === 'BOOKING' },
            { value: 'CHECKOUT', label: 'At counter check-out (Stripe QR or cash/card)', active: timing === 'CHECKOUT' },
          ]
        : [
            {
              value: 'CHECKIN',
              label: 'Pay at check-in (counter)',
              active: (timing || 'CHECKIN') === 'CHECKIN' || timing === 'BOOKING',
            },
            { value: 'CHECKOUT', label: 'Pay at check-out (counter)', active: timing === 'CHECKOUT' },
          ];

  return (
    <div className="space-y-3 bg-card px-5 py-3.5">
      {!onlinePaymentsActive && (
        <Notice tone="warning" icon={<AlertCircle />} title="Online payments paused or not connected">
          Bookings will default to pay at counter. Connect your payout gateway in{' '}
          <a href="/dashboard/settings/payments" className="font-semibold underline" target="_blank" rel="noreferrer">
            Settings &gt; Payments
          </a>
          .
        </Notice>
      )}

      <div role="group" aria-labelledby="pay-how" className="flex flex-wrap items-center gap-3">
        <span id="pay-how" className="w-28 shrink-0 text-xs font-semibold text-on-surface">
          How to collect
        </span>
        <div className="flex flex-wrap items-center gap-1.5">
          <Choice active={timing === 'NONE'} onClick={() => onUpdate({ paymentTiming: 'NONE' })}>
            No payment (free)
          </Choice>
          <Choice
            active={paid && mode === 'STRIPE_ONLY'}
            disabled={!onlinePaymentsActive}
            title={offlineHint}
            onClick={() =>
              onUpdate({
                checkinPayMode: 'STRIPE_ONLY',
                paymentTiming: timing === 'NONE' || timing === 'CHECKIN' ? 'BOOKING' : timing || 'BOOKING',
              })
            }
          >
            Pay online (card / instant EFT)
          </Choice>
          <Choice
            active={paid && mode === 'COUNTER_ONLY'}
            onClick={() =>
              onUpdate({
                checkinPayMode: 'COUNTER_ONLY',
                paymentTiming: timing === 'NONE' || timing === 'BOOKING' ? 'CHECKIN' : timing || 'CHECKIN',
              })
            }
          >
            Pay at counter (cash/card)
          </Choice>
          <Choice
            active={paid && mode === 'BOTH'}
            disabled={!onlinePaymentsActive}
            title={offlineHint}
            onClick={() =>
              onUpdate({
                checkinPayMode: 'BOTH',
                paymentTiming: timing === 'NONE' ? 'BOOKING' : timing || 'BOOKING',
              })
            }
          >
            Both (customer chooses)
          </Choice>
        </div>
      </div>

      {paid && (
        <div role="group" aria-labelledby="pay-when" className="flex flex-wrap items-center gap-3 border-t border-border pt-3">
          <span id="pay-when" className="w-28 shrink-0 text-xs font-semibold text-on-surface">
            When to collect
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {when.map((w) => (
              <Choice key={w.value} active={w.active} onClick={() => onUpdate({ paymentTiming: w.value })}>
                {w.label}
              </Choice>
            ))}
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {timing === 'CHECKOUT' && (
              <ToggleRow
                className="p-2"
                checked={!!flow.allowUnpaidCheckout}
                onChange={(allowUnpaidCheckout) => onUpdate({ allowUnpaidCheckout })}
                label={<span className="text-xs">Allow checkout without payment</span>}
              />
            )}
            <ToggleRow
              className="p-2"
              checked={!!flow.autoSendInvoice}
              onChange={(autoSendInvoice) => onUpdate({ autoSendInvoice })}
              label={<span className="text-xs">Auto-send invoice</span>}
            />
          </div>
        </div>
      )}

      {!stripeConnected && (timing || 'CHECKIN') !== 'NONE' && (
        <Notice
          tone="warning"
          icon={<AlertCircle />}
          action={
            <Button type="button" variant="link" size="sm" onClick={onConnectStripe}>
              Connect Stripe
            </Button>
          }
        >
          Stripe is not connected. Online payment options are disabled and customers will pay at the counter.
        </Notice>
      )}
    </div>
  );
}
