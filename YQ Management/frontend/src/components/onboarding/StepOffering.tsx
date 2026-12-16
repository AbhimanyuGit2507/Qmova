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
}

interface Props {
  value: OfferingBasics;
  onChange: (patch: Partial<OfferingBasics>) => void;
  currency: string;
  /** More offerings to create with the first one. */
  extras: ExtraOffering[];
  onExtrasChange: (rows: ExtraOffering[]) => void;
  /** Services the chosen industry pack suggests. */
  suggestions: Suggestion[];
  /** True once the workspace exists: saving updates the offering instead. */
  created: boolean;
  saving: boolean;
  saveError?: string;
  onBack: () => void;
  onSubmit: () => void;
}

/** Step 2: the first offering, using the editor's Level 0 fields. */
export function StepOffering({
  value,
  onChange,
  currency,
  extras,
  onExtrasChange,
  suggestions,
  created,
  saving,
  saveError,
  onBack,
  onSubmit,
}: Props) {
  const [attempted, setAttempted] = React.useState(false);
  const errors = React.useMemo(() => validateBasics(value), [value]);
  const shown = attempted ? errors : {};

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    setAttempted(true);
    if (Object.keys(errors).length > 0) return;
    onSubmit();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-on-surface">Add your first offering</h1>
        <p className="text-sm text-on-surface-variant">
          Something customers can queue for or book, like a haircut or a consultation. You can add more and fine-tune it
          later.
        </p>
      </header>

      {suggestions.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="flex items-center gap-1.5 text-sm font-medium text-on-surface">
            <Sparkles className="size-4 text-primary" aria-hidden /> Suggested for your business
          </p>
          <div className="flex flex-wrap gap-2">
            {suggestions.slice(0, 6).map((s) => (
              <Button
                key={s.name}
                type="button"
                variant={value.name === s.name ? 'default' : 'outline'}
                size="sm"
                aria-pressed={value.name === s.name}
                onClick={() =>
                  onChange({
                    name: s.name,
                    durationMins: String(s.expectedDuration ?? 30),
                    bookableOnline: s.allowAppointments ?? true,
                  })
                }
              >
                {s.name}
              </Button>
            ))}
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

      {!created && (
        <div className="flex flex-col gap-3">
          {extras.map((row, i) => {
            const patch = (p: Partial<ExtraOffering>) =>
              onExtrasChange(extras.map((r, j) => (j === i ? { ...r, ...p } : r)));
            return (
              <div key={i} className="grid grid-cols-[1fr_6rem_auto] items-end gap-2">
                <Field label={`Offering ${i + 2}`}>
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
                  aria-label={`Remove offering ${i + 2}`}
                  onClick={() => onExtrasChange(extras.filter((_, j) => j !== i))}
                >
                  <Trash2 className="size-4" />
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
              <Plus className="size-4" /> Add another offering
            </Button>
          )}
        </div>
      )}

      {!created && (
        <Notice tone="info" title="Your 14-day free trial starts now">
          No card needed. Pick a plan whenever you are ready, after you have seen it working.
        </Notice>
      )}

      {saveError && (
        <Notice tone="danger" title={created ? 'Could not save your offering' : 'Could not create your workspace'}>
          {saveError}
        </Notice>
      )}

      <StepFooter
        onBack={onBack}
        nextLabel={created ? 'Save and continue' : 'Create my workspace'}
        loading={saving}
      />
    </form>
  );
}
