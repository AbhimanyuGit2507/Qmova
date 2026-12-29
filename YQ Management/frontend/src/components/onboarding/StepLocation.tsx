import * as React from 'react';
import { MapPin } from 'lucide-react';
import type { Week } from '@yq/shared';
import { Field, Input, Notice } from '@/components/ui';
import { StepFooter } from './OnboardingStepper';
import { HoursQuestion } from './HoursQuestion';
import type { LocationForm } from './onboarding-state';

interface Props {
  value: LocationForm;
  onChange: (patch: Partial<LocationForm>) => void;
  hours: Week;
  businessName: string;
  branchCount: number;
  onBranchCount: (count: number) => void;
  locked: boolean;
  onBack: () => void;
  onSubmit: () => void;
}

const PLACES = [
  { value: 1, label: 'Just this one' },
  { value: 2, label: '2 or 3' },
  { value: 4, label: '4 or 5' },
  { value: 6, label: '6 or more' },
];
const placesOf = (n: number) => (n <= 1 ? 1 : n <= 3 ? 2 : n <= 5 ? 4 : 6);

/** Step 3: the first place, its hours, and how many there are. */
export function StepLocation({
  value,
  onChange,
  hours,
  businessName,
  branchCount,
  onBranchCount,
  locked,
  onBack,
  onSubmit,
}: Props) {
  const [attempted, setAttempted] = React.useState(false);
  const nameError = attempted && !value.name.trim() ? 'Enter a name for this place.' : undefined;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    if (!value.name.trim()) return;
    onSubmit();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-7" noValidate>
      <header className="flex flex-col gap-3">
        <h1 className="title-face text-[30px] leading-[1.1] text-[#0E1733] sm:text-[38px]">Where do customers come?</h1>
        <p className="text-[17px] leading-relaxed text-[#45506E]">Your shop, office or venue. You can add more places later.</p>
      </header>

      {locked && (
        <Notice tone="info">
          Your branch has already been created. You can edit addresses and add more branches under Settings, Branches.
        </Notice>
      )}

      <div className="flex flex-col gap-4">
        <Field label="Name of this place" required error={nameError} hint="Shown on customer tickets and booking links.">
          <Input
            value={value.name}
            onChange={(e) => onChange({ name: e.target.value })}
            disabled={locked}
            placeholder={businessName ? `${businessName}, main branch` : 'Sandton Clinic, main branch'}
          />
        </Field>

        <Field label="Address or area" hint="Optional. Helps customers find you.">
          <div className="relative">
            <MapPin
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#5F6B8C]"
              aria-hidden
            />
            <Input
              value={value.address}
              onChange={(e) => onChange({ address: e.target.value })}
              disabled={locked}
              placeholder="12 High Street, Sandton"
              className="pl-9"
            />
          </div>
        </Field>
      </div>

      <HoursQuestion value={hours} onChange={(next) => onChange({ hours: next })} disabled={locked} />

      <fieldset className="flex flex-col gap-3" disabled={locked}>
        <legend className="mb-3 text-[17px] font-semibold text-[#0E1733]">How many places do you have?</legend>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {PLACES.map(({ value: n, label }) => (
            <label
              key={n}
              className="flex min-h-13 cursor-pointer items-center justify-center rounded-xl border border-[#D5DCEC] bg-white px-3 text-center text-[16px] font-medium text-[#0E1733] transition-colors hover:border-[#0E1733] has-checked:border-[#0E1733] has-checked:bg-[#FFF7DC] has-focus-visible:ring-3 has-focus-visible:ring-[#FFC629]"
            >
              <input type="radio" name="onb-places" className="sr-only" checked={placesOf(branchCount) === n} onChange={() => onBranchCount(n)} />
              {label}
            </label>
          ))}
        </div>
      </fieldset>

      {branchCount > 1 && !locked && (
        <Notice tone="info">
          Your free trial starts with this one. You add the other branches when you choose a plan that has them.
        </Notice>
      )}

      <StepFooter onBack={onBack} nextLabel="Next" />
    </form>
  );
}

