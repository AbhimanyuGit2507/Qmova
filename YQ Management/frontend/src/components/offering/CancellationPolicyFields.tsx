import { Badge, Button, Field, Input } from '@/components/ui';
import { NativeSelect, SectionHeading, SwitchRow } from './controls';
import type { FeeType, OfferingErrors, PolicyDraft } from './offering-model';

interface Props {
  value: PolicyDraft;
  onChange: (patch: Partial<PolicyDraft>) => void;
  /** Resets to the workspace default; shown only while this offering has its own policy. */
  onUseDefault: () => void;
  errors: OfferingErrors;
  currency: string;
}

const feeType = (v: string): FeeType => (v === 'FIXED' ? 'FIXED' : 'PERCENT');

/** Deposit, late-cancellation and no-show fees. Saved with the rest of the offering. */
export function CancellationPolicyFields({ value, onChange, onUseDefault, errors, currency }: Props) {
  // Any edit gives this offering its own policy.
  const set = (p: Partial<PolicyDraft>) => onChange({ ...p, custom: true });

  const feeField = (
    label: string,
    type: FeeType,
    amount: string,
    error: string | undefined,
    onType: (t: FeeType) => void,
    onAmount: (v: string) => void,
  ) => (
    <Field label={label} error={error}>
      <div className="flex gap-2">
        <NativeSelect
          aria-label={`${label} type`}
          value={type}
          onChange={(e) => onType(feeType(e.target.value))}
          className="w-36 shrink-0"
        >
          <option value="PERCENT">% of price</option>
          <option value="FIXED">Fixed ({currency})</option>
        </NativeSelect>
        <Input
          type="number"
          inputMode="decimal"
          min={0}
          step={type === 'FIXED' ? '0.01' : '1'}
          aria-label={`${label} amount`}
          value={amount}
          onChange={(e) => onAmount(e.target.value)}
        />
      </div>
    </Field>
  );

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SectionHeading
          title="Deposit & cancellation"
          description="Ask for a deposit when booking, and charge for late cancellations or no-shows."
        />
        {(value.custom || value.isActive) && (
          <Badge tone={value.custom ? 'info' : 'neutral'} size="sm">
            {value.custom ? 'Set for this service' : 'Same for all services'}
          </Badge>
        )}
      </div>
      <div className="space-y-4 rounded-xl border border-border bg-surface-container-low p-4">
        <SwitchRow
          label="Ask for a deposit or charge fees"
          description="When off, customers book and cancel without paying a deposit or a fee."
          checked={value.isActive}
          onCheckedChange={(isActive) => set({ isActive })}
        />
        {value.isActive && <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Free cancellation up to (hours before)" error={errors.policyWindow}>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={720}
              value={value.freeCancelWindowHours}
              onChange={(e) => set({ freeCancelWindowHours: e.target.value })}
            />
          </Field>
          <Field label="Deposit when booking (%)" error={errors.policyDeposit}>
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              value={value.depositPercent}
              onChange={(e) => set({ depositPercent: e.target.value })}
            />
          </Field>
          {feeField(
            'Late cancellation fee',
            value.lateCancelFeeType,
            value.lateCancelFee,
            errors.policyLateFee,
            (lateCancelFeeType) => set({ lateCancelFeeType }),
            (lateCancelFee) => set({ lateCancelFee }),
          )}
          {feeField(
            'No-show fee',
            value.noShowFeeType,
            value.noShowFee,
            errors.policyNoShowFee,
            (noShowFeeType) => set({ noShowFeeType }),
            (noShowFee) => set({ noShowFee }),
          )}
        </div>}
        {value.custom && (
          <div className="flex justify-end">
            <Button type="button" variant="ghost" size="sm" onClick={onUseDefault}>
              Use the rules of your business
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
