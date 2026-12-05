import * as React from 'react';
import { Sparkles } from 'lucide-react';
import { Button, Notice } from '@/components/ui';
import { OfferingBasicsFields } from '@/components/offering/OfferingBasicsFields';
import { validateBasics, type OfferingBasics } from '@/components/offering/offering-model';
import { StepFooter } from './OnboardingStepper';

interface Suggestion {
  name: string;
  expectedDuration?: number;
  allowAppointments?: boolean;
}

interface Props {
  value: OfferingBasics;
  onChange: (patch: Partial<OfferingBasics>) => void;
  currency: string;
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
