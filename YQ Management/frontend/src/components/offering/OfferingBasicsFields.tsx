import * as React from 'react';
import { Field, Input } from '@/components/ui';
import { SwitchRow } from './controls';
import { MIN_ONLINE_CHARGE, type OfferingBasics, type OfferingErrors } from './offering-model';

export interface OfferingBasicsFieldsProps {
  value: OfferingBasics;
  onChange: (patch: Partial<OfferingBasics>) => void;
  errors?: OfferingErrors;
  /** Currency the price is entered in (the business currency). */
  currency: string;
  autoFocusName?: boolean;
  /** Called when Enter is pressed in a text field. */
  onEnter?: () => void;
  idPrefix?: string;
}

/**
 * Level 0 of an offering: name, duration, price and the two availability
 * switches. Used by the editor and by onboarding step 2.
 */
export function OfferingBasicsFields({
  value,
  onChange,
  errors = {},
  currency,
  autoFocusName,
  onEnter,
  idPrefix = 'offering',
}: OfferingBasicsFieldsProps) {
  const symbol = MIN_ONLINE_CHARGE[currency]?.symbol;
  const keyHandler = onEnter
    ? (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          onEnter();
        }
      }
    : undefined;

  return (
    <div className="flex flex-col gap-4">
      <Field label="Name" required error={errors.name}>
        <Input
          id={`${idPrefix}-name`}
          value={value.name}
          onChange={(e) => onChange({ name: e.target.value })}
          onKeyDown={keyHandler}
          placeholder="e.g. General consultation"
          autoComplete="off"
          autoFocus={autoFocusName}
          maxLength={120}
        />
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Duration (minutes)" required error={errors.durationMins}>
          <Input
            id={`${idPrefix}-duration`}
            type="number"
            inputMode="numeric"
            min={1}
            max={1440}
            step={1}
            value={value.durationMins}
            onChange={(e) => onChange({ durationMins: e.target.value })}
            onKeyDown={keyHandler}
          />
        </Field>
        <Field
          label={`Price (${symbol ? `${currency}, ${symbol}` : currency})`}
          error={errors.price}
          hint="Leave empty if there is no set price."
        >
          <Input
            id={`${idPrefix}-price`}
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            value={value.price}
            onChange={(e) => onChange({ price: e.target.value })}
            onKeyDown={keyHandler}
            placeholder="0.00"
          />
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SwitchRow
          label="Bookable online"
          description="Customers can book a time slot."
          checked={value.bookableOnline}
          onCheckedChange={(bookableOnline) => onChange({ bookableOnline })}
        />
        <SwitchRow
          label="Walk-in"
          description="Customers can join the queue on the spot."
          checked={value.walkIn}
          onCheckedChange={(walkIn) => onChange({ walkIn })}
        />
      </div>
    </div>
  );
}
