import * as React from 'react';
import { Trash2 } from 'lucide-react';
import { Button, Field, Input, Notice, fieldBase } from '@/components/ui';
import { cn } from '@/lib/utils';
import type { StageErrors } from '@/types/journey';
import { InspectorShell } from './InspectorShell';
import { ToggleRow } from './parts';

export interface EdgeForm {
  label: string;
  isDefault: boolean;
  conditionOutcome: string;
}

/** Editor for one arrow between two stages. */
export function EdgeInspector({
  focusKey,
  sourceName,
  targetName,
  form,
  errors,
  saving,
  onChange,
  onSave,
  onDelete,
  onClose,
  outcomeOptions = [],
}: {
  focusKey: string;
  sourceName?: string;
  targetName?: string;
  form: EdgeForm;
  errors: StageErrors;
  saving: boolean;
  onChange: (form: EdgeForm) => void;
  onSave: () => void;
  onDelete?: () => void;
  onClose: () => void;
  /** Outcomes the previous stage offers. With none, the condition is typed. */
  outcomeOptions?: string[];
}) {
  const subtitle =
    sourceName && targetName
      ? `${sourceName} → ${targetName}`
      : 'Set the label and condition for this arrow';

  return (
    <InspectorShell
      title="Configure connection"
      subtitle={subtitle}
      focusKey={focusKey}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <Button type="submit" form="edge-inspector-form" className="flex-1" loading={saving}>
            Save connection
          </Button>
          {onDelete && (
            <Button
              type="button"
              variant="destructive-soft"
              size="icon"
              onClick={onDelete}
              aria-label="Remove connection"
              title="Remove custom connection"
            >
              <Trash2 className="size-4" aria-hidden />
            </Button>
          )}
        </div>
      }
    >
      <form
        id="edge-inspector-form"
        className="space-y-4"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
      >
        <Notice tone="info">
          Connections define where the customer goes next. Add a condition so only certain outcomes follow this path.
        </Notice>
        <Field
          label="Arrow label"
          hint="Short text shown on the arrow, e.g. Approved, Veg, Yes."
          error={errors.label}
        >
          <Input
            value={form.label}
            onChange={(e) => onChange({ ...form, label: e.target.value })}
            placeholder="e.g. Yes, No, Approved, Veg"
          />
        </Field>
        <Field
          label="Trigger condition (optional)"
          hint="If the previous stage records this exact outcome, this path is taken."
          error={errors.conditionOutcome}
        >
          {outcomeOptions.length > 0 ? (
            <select
              value={form.conditionOutcome}
              onChange={(e) => onChange({ ...form, conditionOutcome: e.target.value })}
              className={cn(fieldBase, 'w-full')}
            >
              <option value="">No condition</option>
              {/* A saved condition the stage no longer offers stays visible. */}
              {[...new Set([...outcomeOptions, form.conditionOutcome].filter(Boolean))].map((o) => (
                <option key={o} value={o}>
                  {o}
                </option>
              ))}
            </select>
          ) : (
            <Input
              value={form.conditionOutcome}
              onChange={(e) => onChange({ ...form, conditionOutcome: e.target.value })}
              placeholder="e.g. Abnormal result, Paid, No-show"
            />
          )}
        </Field>
        <ToggleRow
          checked={form.isDefault}
          onChange={(isDefault) => onChange({ ...form, isDefault })}
          label="Default route"
          description="If no other conditions match, use this path."
        />
      </form>
    </InspectorShell>
  );
}
