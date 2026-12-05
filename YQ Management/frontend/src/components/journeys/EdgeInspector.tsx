import * as React from 'react';
import { Button, Field, Input, Notice } from '@/components/ui';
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
  form,
  errors,
  saving,
  onChange,
  onSave,
  onClose,
}: {
  focusKey: string;
  form: EdgeForm;
  errors: StageErrors;
  saving: boolean;
  onChange: (form: EdgeForm) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  return (
    <InspectorShell
      title="Configure connection"
      subtitle="Set the label and condition for this arrow"
      focusKey={focusKey}
      onClose={onClose}
      footer={
        <Button type="submit" form="edge-inspector-form" block loading={saving}>
          Save connection
        </Button>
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
          <Input
            value={form.conditionOutcome}
            onChange={(e) => onChange({ ...form, conditionOutcome: e.target.value })}
            placeholder="e.g. Abnormal result, Paid, No-show"
          />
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
