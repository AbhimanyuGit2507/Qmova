import * as React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, EmptyState, Field, Input, Notice, Textarea } from '@/components/ui';
import { ServiceCatalogManager } from '@/components/catalog/ServiceCatalogManager';
import { NativeSelect, SectionHeading, SwitchRow } from './controls';
import type { CustomField, OfferingDraft, OfferingErrors } from './offering-model';

interface Props {
  draft: OfferingDraft;
  patch: (p: Partial<OfferingDraft>) => void;
  errors: OfferingErrors;
  serviceId?: string;
}

const newId = () => Math.random().toString(36).slice(2, 11);

const QUESTION_TYPES: { value: string; label: string }[] = [
  { value: 'text', label: 'Short text' },
  { value: 'textarea', label: 'Long text' },
  { value: 'email', label: 'Email address' },
  { value: 'phone', label: 'Phone number' },
  { value: 'date', label: 'Date' },
  { value: 'number', label: 'Number or quantity' },
  { value: 'dropdown', label: 'Dropdown list' },
  { value: 'radio', label: 'Single choice' },
  { value: 'multiselect', label: 'Multiple choice' },
  { value: 'checkbox', label: 'Yes or no checkbox' },
];

const TEMPLATES: { label: string; field: Omit<CustomField, 'id'> }[] = [
  { label: 'Email', field: { type: 'email', label: 'Email address', required: true, system: false } },
  { label: 'Date of birth', field: { type: 'date', label: 'Date of birth', required: false, system: false } },
  { label: 'ID number', field: { type: 'text', label: 'ID number', required: true, system: false } },
  { label: 'Reason for visit', field: { type: 'textarea', label: 'Reason for visit', required: false, system: false } },
];

/** What customers see and fill in when they book: description, questions, catalog. */
export function OfferingBookingPanel({ draft, patch, errors, serviceId }: Props) {
  const questions = draft.formConfig;
  const setQuestions = (formConfig: CustomField[]) => patch({ formConfig });
  const update = (index: number, change: Partial<CustomField>) =>
    setQuestions(questions.map((q, i) => (i === index ? { ...q, ...change } : q)));

  return (
    <div className="flex flex-col gap-6">
      <section className="grid grid-cols-1 gap-4">
        <Field
          label="Booking URL Slug (optional)"
          hint="Used for direct booking links like /booking/[branch-slug]/[service-slug]. Leave empty to auto-generate."
        >
          <Input
            value={draft.slug}
            onChange={(e) =>
              patch({
                slug: e.target.value
                  .toLowerCase()
                  .replace(/[^a-z0-9-]+/g, '-'),
              })
            }
            placeholder={
              draft.name
                ? draft.name
                    .toLowerCase()
                    .trim()
                    .replace(/[^a-z0-9]+/g, '-')
                    .replace(/^-+|-+$/g, '')
                : 'general-consultation'
            }
            className="font-mono text-xs"
          />
        </Field>
        <Field label="Description" hint="Shown to customers when they pick this offering.">
          <Textarea
            value={draft.description}
            onChange={(e) => patch({ description: e.target.value })}
            placeholder="A short description of what is included"
            rows={3}
          />
        </Field>
      </section>

      <section className="flex flex-col gap-3">
        <SectionHeading
          title="Booking questions"
          description="Name and phone number are always collected. Add anything else you need."
          action={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setQuestions([...questions, { id: newId(), type: 'text', label: '', required: false, system: false }])}
            >
              <Plus className="size-4" aria-hidden /> Add question
            </Button>
          }
        />
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-on-surface-variant">Quick add</span>
          {TEMPLATES.map((t) => (
            <Button
              key={t.label}
              type="button"
              variant="secondary"
              size="xs"
              onClick={() => setQuestions([...questions, { ...t.field, id: newId() }])}
            >
              {t.label}
            </Button>
          ))}
        </div>

        {errors.question && (
          <Notice tone="danger" title="A question is incomplete">
            {errors.question}
          </Notice>
        )}

        {questions.length === 0 ? (
          <EmptyState
            className="rounded-xl border border-dashed border-border py-8"
            title="No extra questions"
            description="Customers will only be asked for their name and phone number."
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {questions.map((q, index) => {
              const hasOptions = q.type === 'dropdown' || q.type === 'radio' || q.type === 'multiselect';
              return (
                <li key={q.id} className="rounded-xl border border-border bg-card p-4">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_12rem_auto]">
                    <Field
                      label={`Question ${index + 1}`}
                      error={!q.label.trim() && errors.question ? 'Add a label.' : undefined}
                    >
                      <Input
                        value={q.label}
                        onChange={(e) => update(index, { label: e.target.value })}
                        placeholder="e.g. Order number"
                      />
                    </Field>
                    <Field label="Answer type">
                      <NativeSelect value={q.type} onChange={(e) => update(index, { type: e.target.value })}>
                        {QUESTION_TYPES.map((t) => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                      </NativeSelect>
                    </Field>
                    <div className="flex items-end">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove question ${index + 1}`}
                        onClick={() => setQuestions(questions.filter((_, i) => i !== index))}
                      >
                        <Trash2 className="size-4" aria-hidden />
                      </Button>
                    </div>
                  </div>

                  {hasOptions && (
                    <Field
                      className="mt-3"
                      label="Choices"
                      hint="Separate the choices with commas."
                    >
                      <Input
                        value={q.options ? q.options.join(', ') : ''}
                        onChange={(e) =>
                          update(index, {
                            options: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                          })
                        }
                        placeholder="Standard, Vegetarian, Vegan"
                      />
                    </Field>
                  )}

                  {q.type === 'number' && (
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <Field label="Minimum">
                        <Input
                          type="number"
                          value={q.min ?? ''}
                          onChange={(e) => update(index, { min: e.target.value ? parseInt(e.target.value, 10) : undefined })}
                        />
                      </Field>
                      <Field label="Maximum">
                        <Input
                          type="number"
                          value={q.max ?? ''}
                          onChange={(e) => update(index, { max: e.target.value ? parseInt(e.target.value, 10) : undefined })}
                        />
                      </Field>
                    </div>
                  )}

                  <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-on-surface">
                    <input
                      type="checkbox"
                      className="size-4"
                      checked={q.required}
                      onChange={(e) => update(index, { required: e.target.checked })}
                    />
                    Customers must answer this
                  </label>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-3">
        <SectionHeading
          title="Item catalog"
          description="Menu items, products or add-ons customers can choose with this offering."
        />
        <SwitchRow
          label="Enable the catalog"
          checked={draft.enableCatalog}
          onCheckedChange={(enableCatalog) => patch({ enableCatalog })}
        />
        {draft.enableCatalog &&
          (serviceId ? (
            <div className="rounded-xl border border-border p-4">
              <ServiceCatalogManager serviceId={serviceId} currency={draft.currency} />
            </div>
          ) : (
            <Notice tone="info">Save the offering first, then add catalog items here.</Notice>
          ))}
      </section>
    </div>
  );
}
