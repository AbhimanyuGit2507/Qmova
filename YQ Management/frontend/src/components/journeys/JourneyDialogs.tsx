import * as React from 'react';
import { AlertCircle, Search } from 'lucide-react';
import {
  Button,
  ChoiceCard,
  Dialog,
  DialogDescription,
  DialogTitle,
  EmptyState,
  Field,
  Input,
  Notice,
  Textarea,
} from '@/components/ui';
import { NativeSelect } from './parts';

export interface JourneyDetailsForm {
  name: string;
  description: string;
  serviceId: string;
}

/** Edit the journey's name, description and linked service. */
export function JourneySettingsDialog({
  open,
  form,
  error,
  services,
  saving,
  onChange,
  onSave,
  onClose,
}: {
  open: boolean;
  form: JourneyDetailsForm;
  error?: string;
  services: { id: string; name: string }[];
  saving: boolean;
  onChange: (form: JourneyDetailsForm) => void;
  onSave: () => void;
  onClose: () => void;
}) {
  const titleId = React.useId();
  const descId = React.useId();
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      aria-labelledby={titleId}
      aria-describedby={descId}
      className="max-w-md"
    >
      <form
        noValidate
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
      >
        <div className="space-y-1">
          <DialogTitle id={titleId}>Journey settings</DialogTitle>
          <DialogDescription id={descId}>Edit name, description and service link.</DialogDescription>
        </div>
        <Field label="Journey name" required error={error}>
          <Input
            value={form.name}
            onChange={(e) => onChange({ ...form, name: e.target.value })}
            placeholder="e.g. Standard check-up"
            autoFocus
          />
        </Field>
        <Field label="Description (optional)">
          <Textarea
            value={form.description}
            onChange={(e) => onChange({ ...form, description: e.target.value })}
            placeholder="Briefly describe what this flow is for..."
          />
        </Field>
        <Field label="Linked service" hint="Which service this journey belongs to. Required for customers to use it.">
          <NativeSelect value={form.serviceId} onChange={(e) => onChange({ ...form, serviceId: e.target.value })}>
            <option value="">-- No service (draft) --</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </NativeSelect>
        </Field>
        {!form.serviceId && (
          <Notice tone="warning" icon={<AlertCircle />}>
            An unlinked journey won&apos;t be triggered for any customers.
          </Notice>
        )}
        <div className="flex gap-3">
          <Button type="button" variant="secondary" className="flex-1" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className="flex-1" loading={saving}>
            Save changes
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

export interface BlueprintIndustry {
  key: string;
  name: string;
  subTypes: { key: string; name: string; description?: string; flowTemplateKey: string }[];
}

/** Pick an industry template to replace the journey's stages. */
export function ApplyTemplateDialog({
  open,
  catalog,
  templates,
  selectedSubType,
  applying,
  onSelect,
  onApply,
  onClose,
}: {
  open: boolean;
  catalog: BlueprintIndustry[];
  templates: { key: string; name: string }[];
  selectedSubType: string;
  applying: boolean;
  onSelect: (subTypeKey: string, templateKey: string) => void;
  onApply: () => void;
  onClose: () => void;
}) {
  const titleId = React.useId();
  const [query, setQuery] = React.useState('');
  const q = query.toLowerCase();

  const groups = catalog
    .map((industry) => ({
      industry,
      subTypes: industry.subTypes.filter(
        (sub) => sub.name.toLowerCase().includes(q) || industry.name.toLowerCase().includes(q),
      ),
    }))
    .filter((g) => g.subTypes.length > 0);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      aria-labelledby={titleId}
      className="flex max-h-[85vh] max-w-2xl flex-col gap-4"
    >
      <div className="space-y-2">
        <DialogTitle id={titleId}>Apply industry template</DialogTitle>
        <Notice tone="warning" icon={<AlertCircle />}>
          This will replace your current journey stages.
        </Notice>
      </div>

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-outline" aria-hidden />
        <Input
          type="search"
          aria-label="Search business types"
          placeholder="Search for your business type (e.g. Dental, Cafe, Salon)..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-10"
        />
      </div>

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto pr-1">
        {groups.length === 0 && <EmptyState title="No matching business types" description="Try a different search." />}
        {groups.map(({ industry, subTypes }) => (
          <fieldset key={industry.key} className="space-y-2">
            <legend className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">{industry.name}</legend>
            <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
              {subTypes.map((sub) => (
                <ChoiceCard
                  key={sub.key}
                  type="radio"
                  name="template"
                  checked={selectedSubType === sub.key}
                  onChange={() => onSelect(sub.key, sub.flowTemplateKey)}
                  className="min-h-0 gap-3 rounded-xl border p-3"
                >
                  <span className="block text-sm font-semibold text-on-surface">{sub.name}</span>
                  <span className="block text-[11px] font-semibold uppercase tracking-wide text-primary">
                    Uses {templates.find((t) => t.key === sub.flowTemplateKey)?.name || sub.flowTemplateKey} template
                  </span>
                  {sub.description && (
                    <span className="mt-1 line-clamp-2 block text-xs text-on-surface-variant">{sub.description}</span>
                  )}
                </ChoiceCard>
              ))}
            </div>
          </fieldset>
        ))}
      </div>

      <div className="flex justify-end gap-3 border-t border-border pt-4">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="button" onClick={onApply} disabled={!selectedSubType} loading={applying}>
          {applying ? 'Applying...' : 'Apply template'}
        </Button>
      </div>
    </Dialog>
  );
}
