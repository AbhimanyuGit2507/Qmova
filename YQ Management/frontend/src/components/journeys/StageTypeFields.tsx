import * as React from 'react';
import { Plus, X } from 'lucide-react';
import { Badge, Button, ChoiceCard, EmptyState, Field, Input, Notice } from '@/components/ui';
import {
  defaultRuleFor,
  FORMULA_FORM_FIELD_PREFIX,
  newOrderItem,
  ruleUnits,
  sampleMenu,
} from '@/lib/journey-stage';
import type { EntitlementRuleDraft, OrderItemDraft, StageErrors, StageTypeConfig } from '@/types/journey';
import { Section, ToggleRow } from './parts';

type Of<T extends StageTypeConfig['type']> = Extract<StageTypeConfig, { type: T }>;

interface FieldsProps<T extends StageTypeConfig['type']> {
  config: Of<T>;
  errors: StageErrors;
  onChange: (config: Of<T>) => void;
}

const RULE_OPTIONS: { mode: EntitlementRuleDraft['mode']; label: string; desc: string }[] = [
  { mode: 'fixed', label: 'Fixed quantity', desc: 'Same count for every visit' },
  { mode: 'party', label: 'Party size', desc: '1 + accompanying guests' },
  { mode: 'formField', label: 'Form question', desc: 'From a custom booking question' },
  { mode: 'custom', label: 'Custom intake', desc: 'From the registration form' },
  { mode: 'unlimited', label: 'Unlimited passes', desc: 'No quota ceiling' },
];

export function CollectionFields({ config, errors, onChange }: FieldsProps<'COLLECTION'>) {
  const { rule } = config;
  const units = ruleUnits(rule);

  const setRule = (next: EntitlementRuleDraft) => onChange({ ...config, rule: next });
  const setUnits = (value: string) => {
    if (rule.mode === 'fixed') setRule({ ...rule, units: value });
    else if (rule.mode === 'formField' || rule.mode === 'custom') setRule({ ...rule, fallback: value });
  };

  return (
    <Section title="Collection rules">
      <Field label="Item / unit name" hint="What the customer collects, e.g. Meal, Medication, Kit.">
        <Input
          value={config.unit}
          onChange={(e) => onChange({ ...config, unit: e.target.value })}
          placeholder="e.g. Meal, Medication"
        />
      </Field>

      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-sm font-medium text-on-surface">Allocation rule</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {RULE_OPTIONS.map((opt) => (
            <ChoiceCard
              key={opt.mode}
              type="radio"
              name="entitlement-rule"
              checked={rule.mode === opt.mode}
              onChange={() => setRule(defaultRuleFor(opt.mode, units))}
              className="min-h-0 gap-3 rounded-xl border p-3"
            >
              <span className="block text-sm font-semibold text-on-surface">{opt.label}</span>
              <span className="block text-xs text-on-surface-variant">{opt.desc}</span>
            </ChoiceCard>
          ))}
        </div>
      </fieldset>

      {rule.mode === 'fixed' && (
        <Field label="Units per visit" error={errors['config.units']} hint="Fixed number of items each customer receives.">
          <Input type="number" min={1} value={rule.units} onChange={(e) => setUnits(e.target.value)} placeholder="e.g. 1" />
        </Field>
      )}

      {rule.mode === 'party' && (
        <Notice tone="info">
          Each group receives 1 base item plus one per accompanying guest (1 parent + 3 guests = 4 plates).
        </Notice>
      )}

      {rule.mode === 'unlimited' && (
        <Notice tone="info" title="Unlimited quota">
          Attendees can redeem or scan this pass as many times as they want (e.g. all-day wristbands, water refills).
        </Notice>
      )}

      {rule.mode === 'formField' && (
        <div className="space-y-3">
          <Field
            label="Booking question identifier"
            error={errors['config.field']}
            hint="The field ID or label from your custom booking questions, e.g. portions, quantity."
          >
            <Input
              value={rule.field}
              onChange={(e) => setRule({ ...rule, field: e.target.value })}
              placeholder="e.g. portions"
              className="font-mono"
            />
          </Field>
          <Field label="Fallback quantity" error={errors['config.units']} hint="Used when the customer's answer is missing or zero.">
            <Input type="number" min={1} value={rule.fallback} onChange={(e) => setUnits(e.target.value)} />
          </Field>
          <p className="text-xs text-on-surface-variant">
            Saved as <code className="font-mono">{FORMULA_FORM_FIELD_PREFIX}{rule.field.trim() || '…'}</code>.
          </p>
        </div>
      )}

      {rule.mode === 'custom' && (
        <div className="space-y-3">
          <Notice tone="warning">
            Quantity is captured from the registration intake form or booking payment metadata.
          </Notice>
          <Field
            label="Fallback quantity"
            error={errors['config.units'] || errors['config.formula']}
            hint="Used if the custom registration quantity is missing or zero."
          >
            <Input type="number" min={1} value={rule.fallback} onChange={(e) => setUnits(e.target.value)} />
          </Field>
        </div>
      )}

      <div className="space-y-2">
        <ToggleRow
          checked={config.allowPartialRedemption}
          onChange={(v) => onChange({ ...config, allowPartialRedemption: v })}
          label="Allow partial redemption"
          description="Customer can collect less than their full entitlement in one scan (1 plate now, 3 later)."
        />
        <ToggleRow
          checked={rule.mode !== 'unlimited'}
          disabled
          label={
            <span className="flex items-center gap-2">
              Prevent double collection
              <Badge size="sm" tone={rule.mode === 'unlimited' ? 'neutral' : 'success'}>
                {rule.mode === 'unlimited' ? 'Bypassed (unlimited)' : 'Always enforced'}
              </Badge>
            </span>
          }
          description={
            rule.mode === 'unlimited'
              ? 'Unlimited passes allow repeat use without quota blocking.'
              : 'Blocks duplicate portions once the allocated quota has been redeemed.'
          }
        />
      </div>
    </Section>
  );
}

export function OrderFields({
  config,
  errors,
  onChange,
  currency,
  catalogActive,
}: FieldsProps<'ORDER'> & { currency: string; catalogActive: boolean }) {
  const setItem = (idx: number, patch: Partial<OrderItemDraft>) =>
    onChange({ ...config, items: config.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)) });

  return (
    <Section title="Order & menu rules" aside={`${config.items.length} item${config.items.length === 1 ? '' : 's'}`}>
      <Notice
        tone="neutral"
        title="Item catalog source"
        action={catalogActive ? <Badge tone="success" size="sm">Service catalog active</Badge> : undefined}
      >
        {catalogActive
          ? 'Catalog items from this service are available automatically. You can also add stage-specific items below.'
          : "Add dishes or items below. To manage items centrally with CSV import, enable 'Service Catalog' in the service settings."}
      </Notice>

      <div className="flex items-center justify-between">
        <h5 className="text-sm font-medium text-on-surface">Menu dishes &amp; products</h5>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onChange({ ...config, items: [...config.items, newOrderItem(currency)] })}
        >
          <Plus className="size-3.5" aria-hidden /> Add item
        </Button>
      </div>

      {config.items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border">
          <EmptyState
            className="py-6"
            title="No items yet"
            description="Add items one by one, or start from a sample menu."
            action={
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => onChange({ ...config, items: sampleMenu(currency) })}
              >
                Load sample 3-course menu
              </Button>
            }
          />
        </div>
      ) : (
        <ul className="max-h-80 space-y-2.5 overflow-y-auto pr-1">
          {config.items.map((item, idx) => (
            <li key={item.id}>
              <fieldset className="space-y-2 rounded-xl border border-border bg-surface-container-lowest p-3">
                <legend className="sr-only">Menu item {idx + 1}</legend>
                <div className="flex items-start gap-2">
                  <div className="grid flex-1 grid-cols-2 gap-2">
                    <Field label="Item name" error={errors[`config.items.${idx}.name`]}>
                      <Input
                        value={item.name}
                        onChange={(e) => setItem(idx, { name: e.target.value })}
                        placeholder="e.g. Paneer Tikka"
                        className="h-9"
                      />
                    </Field>
                    <Field label="Category">
                      <Input
                        value={item.category}
                        onChange={(e) => setItem(idx, { category: e.target.value })}
                        placeholder="e.g. Starters"
                        className="h-9"
                      />
                    </Field>
                    <Field label={`Price (${item.currency})`} error={errors[`config.items.${idx}.price`]}>
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        value={item.price}
                        onChange={(e) => setItem(idx, { price: e.target.value })}
                        className="h-9"
                      />
                    </Field>
                    <Field label="Max quantity" error={errors[`config.items.${idx}.maxQty`]}>
                      <Input
                        type="number"
                        min={1}
                        value={item.maxQty}
                        onChange={(e) => setItem(idx, { maxQty: e.target.value })}
                        className="h-9"
                      />
                    </Field>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="mt-6 text-on-surface-variant hover:text-danger"
                    aria-label={`Remove item ${idx + 1}${item.name ? `: ${item.name}` : ''}`}
                    onClick={() => onChange({ ...config, items: config.items.filter((_, i) => i !== idx) })}
                  >
                    <X className="size-4" aria-hidden />
                  </Button>
                </div>
              </fieldset>
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-2">
        <ToggleRow
          checked={config.multiSelect}
          onChange={(v) => onChange({ ...config, multiSelect: v })}
          label="Allow multi-select"
          description="Customer can select several items across categories."
        />
        <ToggleRow
          checked={config.showPrices}
          onChange={(v) => onChange({ ...config, showPrices: v })}
          label="Show prices to customer"
          description="Display item prices and a running total while ordering."
        />
      </div>
    </Section>
  );
}
