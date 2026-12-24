import * as React from 'react';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { Badge, ChoiceCard, Field, Notice, Select, SelectItem } from '@/components/ui';
import { SectionHeading, SwitchRow } from './controls';
import {
  CURRENCIES,
  MIN_ONLINE_CHARGE,
  TIMING_OPTIONS,
  applyPolicy,
  effectiveTiming,
  policyOf,
  type OfferingDraft,
  type OfferingErrors,
  type PayPolicy,
} from './offering-model';

interface Props {
  draft: OfferingDraft;
  patch: (p: Partial<OfferingDraft>) => void;
  errors: OfferingErrors;
  onlinePaymentsActive: boolean;
  paymentsLoading: boolean;
}

const POLICIES: { value: PayPolicy; title: string; description: string; needsOnline?: boolean }[] = [
  { value: 'FREE', title: 'Free', description: 'No payment is collected for this service.' },
  { value: 'COUNTER', title: 'Pay at the counter', description: 'Cash or card, taken by your team.' },
  { value: 'ONLINE', title: 'Pay online', description: 'Card or instant EFT through your payment account.', needsOnline: true },
  { value: 'BOTH', title: 'Customer chooses', description: 'Pay online or at the counter.', needsOnline: true },
];

/** The one place for payment policy: how and when an offering is paid for. */
export function OfferingPaymentsPanel({ draft, patch, errors, onlinePaymentsActive, paymentsLoading }: Props) {
  const policy = policyOf(draft);
  const timing = effectiveTiming(draft);
  const limits = MIN_ONLINE_CHARGE[draft.currency] ?? { minTx: 0.5, symbol: '' };
  const numericPrice = Number(draft.price || '0');
  const belowMin = numericPrice > 0 && numericPrice < limits.minTx;

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3" aria-labelledby="pay-policy-heading">
        <SectionHeading
          title={<span id="pay-policy-heading">Payment policy</span>}
          description="Choose how customers pay for this service."
        />

        {!paymentsLoading && !onlinePaymentsActive && (
          <Notice
            tone="warning"
            icon={<AlertTriangle />}
            title="Online payments are not connected"
            action={
              <Link href="/dashboard/settings/payments" className="text-sm font-semibold underline" target="_blank">
                Open payment settings
              </Link>
            }
          >
            Bookings are collected at the counter until you activate online payments.
          </Notice>
        )}

        <div role="radiogroup" aria-labelledby="pay-policy-heading" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {POLICIES.map((p) => {
            const disabled = Boolean(p.needsOnline) && !onlinePaymentsActive;
            return (
              <ChoiceCard
                key={p.value}
                type="radio"
                name="offering-pay-policy"
                checked={policy === p.value}
                disabled={disabled}
                onChange={() => patch(applyPolicy(draft, p.value))}
              >
                <p className="text-sm font-semibold text-on-surface">{p.title}</p>
                <p className="mt-0.5 text-xs text-on-surface-variant">{p.description}</p>
              </ChoiceCard>
            );
          })}
        </div>
      </section>

      {policy !== 'FREE' && (
        <section className="flex flex-col gap-3" aria-labelledby="pay-timing-heading">
          <SectionHeading
            title={<span id="pay-timing-heading">When to collect</span>}
            description="The moment in the visit when payment is requested."
          />
          <div role="radiogroup" aria-labelledby="pay-timing-heading" className="grid grid-cols-1 gap-3">
            {TIMING_OPTIONS[draft.checkinPayMode].map((o) => (
              <ChoiceCard
                key={o.value}
                type="radio"
                name="offering-pay-timing"
                checked={timing === o.value}
                onChange={() => patch({ paymentTiming: o.value })}
              >
                <p className="flex items-center gap-2 text-sm font-semibold text-on-surface">
                  {o.label}
                  {o.recommended && (
                    <Badge tone="success" size="sm">
                      Recommended
                    </Badge>
                  )}
                </p>
                {o.hint && <p className="mt-0.5 text-xs text-on-surface-variant">{o.hint}</p>}
              </ChoiceCard>
            ))}
          </div>
          {errors.timing && (
            <p role="alert" className="text-xs font-medium text-danger">
              {errors.timing}
            </p>
          )}
        </section>
      )}

      <section className="flex flex-col gap-3">
        <SectionHeading title="Currency" description="The price on this service is in this currency." />
        <div className="max-w-xs">
          <Field label="Currency">
            <Select value={draft.currency} onValueChange={(v) => v && patch({ currency: v })}>
              {CURRENCIES.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </Select>
          </Field>
        </div>
        {errors.price && policy === 'ONLINE' && (
          <Notice tone="danger" title="Price needs attention">
            {errors.price}
          </Notice>
        )}
        {belowMin && policy !== 'FREE' && policy !== 'COUNTER' && !errors.price && (
          <Notice tone="warning" title="Below the card minimum">
            Card payments need at least {limits.symbol}
            {limits.minTx.toFixed(2)} in {draft.currency}. Below that, bookings are collected at the counter so checkout is
            never blocked.
          </Notice>
        )}
      </section>

      {policy !== 'FREE' && (
        <section className="flex flex-col gap-3">
          <SectionHeading title="Options" />
          {policy === 'ONLINE' && (
            <SwitchRow
              label="Let customers book when online payment is not available"
              description="They pay at the counter instead. Off: they cannot book until online payment works again."
              checked={draft.allowOfflinePayment}
              onCheckedChange={(allowOfflinePayment) => patch({ allowOfflinePayment })}
            />
          )}
          {timing === 'CHECKOUT' && (
            <SwitchRow
              label="Allow check-out without payment"
              description="Staff can complete the visit even if nothing has been paid."
              checked={draft.allowUnpaidCheckout}
              onCheckedChange={(allowUnpaidCheckout) => patch({ allowUnpaidCheckout })}
            />
          )}
          <SwitchRow
            label="Send the invoice automatically"
            description="Email or message an invoice when the visit is billed."
            checked={draft.autoSendInvoice}
            onCheckedChange={(autoSendInvoice) => patch({ autoSendInvoice })}
          />
        </section>
      )}
    </div>
  );
}
