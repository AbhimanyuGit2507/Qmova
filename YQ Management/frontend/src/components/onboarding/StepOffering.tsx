import * as React from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import { Button, Field, Input, Notice } from '@/components/ui';
import { OfferingBasicsFields } from '@/components/offering/OfferingBasicsFields';
import { validateBasics, type OfferingBasics } from '@/components/offering/offering-model';
import { StepFooter } from './OnboardingStepper';
import { MAX_EXTRA, type ExtraOffering } from './extra-offerings';

interface Suggestion {
  name: string;
  expectedDuration?: number;
  allowAppointments?: boolean;
  stages?: string[];
}

interface Props {
  value: OfferingBasics;
  onChange: (patch: Partial<OfferingBasics>) => void;
  currency: string;
  branchName: string;
  extras: ExtraOffering[];
  onExtrasChange: (rows: ExtraOffering[]) => void;
  suggestions: Suggestion[];
  /** Stages for a service that is not one of the suggestions. */
  usualStages?: string[];
  created: boolean;
  onBack: () => void;
  onSubmit: () => void;
}

/** Step 3: first service (with quick-pick industry suggestions and optional extras). */
export function StepOffering({
  value,
  onChange,
  currency,
  branchName,
  extras,
  onExtrasChange,
  suggestions,
  usualStages,
  created,
  onBack,
  onSubmit,
}: Props) {
  const [attempted, setAttempted] = React.useState(false);
  const errors = React.useMemo(() => validateBasics(value), [value]);
  const shown = attempted ? errors : {};
  const known = suggestions.find((s) => s.name === value.name.trim());
  const stages = known ? known.stages : value.name.trim() ? usualStages : undefined;

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    setAttempted(true);
    if (Object.keys(errors).length > 0) return;
    onSubmit();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-7" noValidate>
      <header className="flex flex-col gap-1.5">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[#14245C]">
          Step 3 of 5
        </p>
        <h1
          className="text-3xl sm:text-[38px] leading-[1.08] tracking-[-0.02em] text-[#0E1733]"
          style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
        >
          Add your first service
        </h1>
        <p className="text-[14.5px] text-[#45506E]">
          What customers book or queue for at{' '}
          <strong className="font-semibold text-[#0E1733]">{branchName || 'your branch'}</strong>. Add more anytime.
        </p>
      </header>

      {suggestions.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[#0E1733]">
            <Sparkles className="size-3.5 text-[#14245C]" aria-hidden /> Popular for your business
          </p>
          <div className="flex flex-wrap gap-2">
            {suggestions.slice(0, 6).map((s) => {
              const active = value.name === s.name;
              return (
                <button
                  key={s.name}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    onChange({
                      name: s.name,
                      durationMins: String(s.expectedDuration ?? 30),
                      bookableOnline: s.allowAppointments ?? true,
                    })
                  }
                  className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-all ${
                    active
                      ? 'border-[#090E20] bg-[#090E20] text-white'
                      : 'border-[#D5DCEC] bg-white text-[#0E1733] hover:border-[#FFC629] hover:bg-[#FFFCF0]'
                  }`}
                >
                  {s.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <OfferingBasicsFields
        value={value}
        onChange={onChange}
        errors={shown}
        currency={currency}
        autoFocusName
        onEnter={submit}
        idPrefix="onb-offering"
      />

      {stages && stages.length > 0 && (
        <div className="rounded-xl border border-[#D5DCEC] bg-white p-4 text-[13.5px] text-[#45506E]">
          <p className="font-semibold text-[#0E1733]">What the customer goes through</p>
          <ol className="mt-1.5 list-inside list-decimal space-y-0.5">
            {stages.map((stage) => (
              <li key={stage}>{stage}</li>
            ))}
          </ol>
          <p className="mt-2">You can change these any time under Services.</p>
        </div>
      )}

      {!created && (
        <div className="flex flex-col gap-3">
          {extras.map((row, i) => {
            const patch = (p: Partial<ExtraOffering>) =>
              onExtrasChange(extras.map((r, j) => (j === i ? { ...r, ...p } : r)));
            return (
              <div key={i} className="grid grid-cols-[1fr_6rem_auto] items-end gap-2">
                <Field label={`Service ${i + 2}`}>
                  <Input value={row.name} onChange={(e) => patch({ name: e.target.value })} />
                </Field>
                <Field label="Minutes">
                  <Input
                    inputMode="numeric"
                    value={row.durationMins}
                    onChange={(e) => patch({ durationMins: e.target.value })}
                  />
                </Field>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove service ${i + 2}`}
                  onClick={() => onExtrasChange(extras.filter((_, j) => j !== i))}
                >
                  <Trash2 className="size-4 text-[#5F6B8C]" />
                </Button>
              </div>
            );
          })}
          {extras.length < MAX_EXTRA && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="self-start"
              onClick={() => onExtrasChange([...extras, { name: '', durationMins: '30' }])}
            >
              <Plus className="size-4" /> Add another service
            </Button>
          )}
        </div>
      )}

      {created && (
        <Notice tone="info">
          Saving here updates your primary service before you jump back to Launch.
        </Notice>
      )}

      <StepFooter onBack={onBack} nextLabel={created ? 'Save & continue' : 'Next: Review plan'} />
    </form>
  );
}
