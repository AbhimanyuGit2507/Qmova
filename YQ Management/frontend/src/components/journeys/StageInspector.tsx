import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Trash2, X } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { Badge, Button, Field, Input, Notice, Textarea } from '@/components/ui';
import {
  STAGE_TYPE_OPTIONS,
  TRIGGER_OPTIONS,
  WA_PRESETS,
  WA_VARS,
  WATERFALL_OPTIONS,
  changeStageType,
} from '@/lib/journey-stage';
import type {
  JourneyStep,
  NotificationChannel,
  StageDraft,
  StageErrors,
  StageTrigger,
  WaterfallCondition,
} from '@/types/journey';
import { InspectorShell } from './InspectorShell';
import { NativeSelect, Section, ToggleRow } from './parts';
import { CollectionFields, FormFields, OrderFields } from './StageTypeFields';

/** Fields that stay visible in Simple mode. Errors on any other field switch to Advanced. */
const SIMPLE_FIELDS = new Set(['name', 'expectedDuration', 'bufferDuration', 'concurrentSlots', 'stepPrice', 'config.formFields']);

const CHANNELS: { key: NotificationChannel; label: string }[] = [
  { key: 'liveSocket', label: 'Live PWA / chime ($0)' },
  { key: 'webPush', label: 'Web push ($0)' },
  { key: 'email', label: 'Email' },
  { key: 'whatsapp', label: 'WhatsApp ($0.0095)' },
];

export interface StageInspectorProps {
  /** The stage being edited, or null when adding a new one. */
  step: JourneyStep | null;
  draft: StageDraft;
  errors: StageErrors;
  /** Bumped on every failed save so focus jumps to the first invalid field. */
  invalidSignal: number;
  advanced: boolean;
  saving: boolean;
  catalogActive: boolean;
  onAdvancedChange: (advanced: boolean) => void;
  onChange: (draft: StageDraft) => void;
  onSave: () => void;
  onDelete?: () => void;
  onClose: () => void;
}

export function StageInspector({
  step,
  draft,
  errors,
  invalidSignal,
  advanced,
  saving,
  catalogActive,
  onAdvancedChange,
  onChange,
  onSave,
  onDelete,
  onClose,
}: StageInspectorProps) {
  const isNew = !step;
  const isSystem = Boolean(step?.isSystem);
  const type = draft.config.type;
  const formRef = React.useRef<HTMLFormElement>(null);
  const [outcomeInput, setOutcomeInput] = React.useState('');

  const { data: matrix } = useQuery<AnyFixMe>({
    queryKey: ['communication', 'matrix'],
    queryFn: () => fetchApi('/communication/matrix'),
    staleTime: 60_000,
  });
  const { data: tenant } = useQuery<AnyFixMe>({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
    staleTime: 60_000,
  });
  const wsChannels = matrix?.channelsEnabled ?? {};
  const waConnected = tenant ? Boolean(tenant.whatsappConnected) : true;
  const hasOnStartRule =
    Array.isArray((step as AnyFixMe)?.notificationRules) &&
    (step as AnyFixMe).notificationRules.some((r: AnyFixMe) => r?.trigger === 'ON_START');

  const set = (patch: Partial<StageDraft>) => onChange({ ...draft, ...patch });
  const errorKeys = Object.keys(errors);

  // After a failed save: reveal Advanced if the error is hidden there, then focus the first invalid field.
  React.useEffect(() => {
    if (invalidSignal === 0 || errorKeys.length === 0) return;
    if (!advanced && !isSystem && errorKeys.some((k) => !SIMPLE_FIELDS.has(k))) onAdvancedChange(true);
    const id = requestAnimationFrame(() => {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    });
    return () => cancelAnimationFrame(id);
    // Only react to a new failed save, not to every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invalidSignal]);

  const addOutcome = () => {
    const v = outcomeInput.trim();
    if (!v || draft.outcomeOptions.includes(v)) return;
    set({ outcomeOptions: [...draft.outcomeOptions, v] });
    setOutcomeInput('');
  };

  const setChannel = (key: NotificationChannel, on: boolean) =>
    set({
      notificationRules: {
        ...draft.notificationRules,
        channelsEnabled: { ...draft.notificationRules.channelsEnabled, [key]: on },
      },
    });

  const typeInfo = STAGE_TYPE_OPTIONS.find((t) => t.value === type)?.info;
  const triggerInfo = TRIGGER_OPTIONS.find((t) => t.value === draft.trigger)?.info;
  // PAYMENT stays out of the picker unless the stage already is one.
  const typeOptions = STAGE_TYPE_OPTIONS.filter((t) => t.value !== 'PAYMENT' || type === 'PAYMENT');

  const num = (key: keyof StageDraft, label: string, props: { min: number; placeholder?: string; hint?: string }) => (
    <Field label={label} hint={props.hint} error={errors[key]}>
      <Input
        type="number"
        min={props.min}
        value={String(draft[key])}
        onChange={(e) => set({ [key]: e.target.value } as Partial<StageDraft>)}
        placeholder={props.placeholder}
      />
    </Field>
  );

  const errorCount = errorKeys.length;

  return (
    <InspectorShell
      title={isNew ? 'New stage' : 'Edit stage'}
      subtitle={isNew ? 'Add a new step to your flow' : `Editing: ${step.name}`}
      focusKey={step?.id ?? 'new-stage'}
      onClose={onClose}
      footer={
        <div className="space-y-2">
          {errorCount > 0 && (
            <Notice tone="danger">
              {errorCount === 1 ? 'Fix 1 field to save this stage.' : `Fix ${errorCount} fields to save this stage.`}
            </Notice>
          )}
          <div className="flex gap-3">
            <Button type="submit" form="stage-inspector-form" className="flex-1" loading={saving}>
              {isNew ? 'Add to flow' : 'Save changes'}
            </Button>
            {step && step.type !== 'CHECK_OUT' && onDelete && (
              <Button
                type="button"
                variant="destructive-soft"
                size="icon"
                onClick={onDelete}
                aria-label={`Remove stage ${step.name}`}
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            )}
          </div>
        </div>
      }
    >
      <form
        id="stage-inspector-form"
        ref={formRef}
        noValidate
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
      >
        {isSystem && (
          <Notice tone="neutral" title="Locked system stage">
            Check-in and check-out are managed automatically. You can only edit display text.
          </Notice>
        )}

        {!isSystem && (
          <div role="group" aria-label="Editing mode" className="mx-auto flex w-max gap-1 rounded-lg border border-border bg-surface-container p-1">
            {[
              { label: 'Simple', value: false },
              { label: 'Advanced', value: true },
            ].map((m) => (
              <Button
                key={m.label}
                type="button"
                size="sm"
                variant={advanced === m.value ? 'outline' : 'ghost'}
                aria-pressed={advanced === m.value}
                onClick={() => onAdvancedChange(m.value)}
              >
                {m.label}
              </Button>
            ))}
          </div>
        )}

        <Section title="Basic info">
          <Field
            label="Stage name"
            required
            hint="What this step is called. Customers will see this."
            error={errors.name}
          >
            <Input
              value={draft.name}
              onChange={(e) => set({ name: e.target.value })}
              placeholder="e.g. Gate check-in, Consultation"
            />
          </Field>
          <Field label="Internal description" hint="Staff-facing notes, not shown to customers.">
            <Textarea
              value={draft.description}
              onChange={(e) => set({ description: e.target.value })}
              placeholder="e.g. Confirm the booking details before service starts"
            />
          </Field>
        </Section>

        {step?.type === 'CHECK_IN' && (
          <Notice
            tone="info"
            title="Arrival QR gate (optional)"
            action={<Badge tone="info" size="sm">Opt-in stage</Badge>}
          >
            This stage scans a customer QR ticket or verifies ID on arrival. If your workflow goes straight to ordering,
            preparation or walk-in service, you can remove this stage with the remove button.
          </Notice>
        )}

        {!isSystem && (
          <Section title="Stage setup">
            <Field label="What type of stage is this?" hint={typeInfo}>
              <NativeSelect
                value={type}
                onChange={(e) => onChange(changeStageType(draft, e.target.value as StageDraft['config']['type']))}
              >
                {typeOptions.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="How does this stage start?" hint={triggerInfo}>
              <NativeSelect value={draft.trigger} onChange={(e) => set({ trigger: e.target.value as StageTrigger })}>
                {TRIGGER_OPTIONS.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <ToggleRow
              checked={draft.isOptional}
              onChange={(isOptional) => set({ isOptional })}
              label="Optional stage"
              description="Can be skipped. The customer does not have to go through here."
            />
          </Section>
        )}

        {!isSystem && type === 'PAYMENT' && (
          <Section title="Payment">
            <Field
              label={`Price (${draft.stepPriceCurrency})`}
              error={errors.stepPrice}
              hint="Leave blank if staff enter the amount."
            >
              <Input
                type="number"
                min={0}
                step="0.01"
                value={draft.stepPrice}
                onChange={(e) => set({ stepPrice: e.target.value })}
                placeholder="e.g. 150"
              />
            </Field>
            <ToggleRow
              checked={draft.isPriceVariable}
              onChange={(isPriceVariable) => set({ isPriceVariable })}
              label="Staff enter the amount"
              description="The price varies per customer and is entered at the counter."
            />
          </Section>
        )}

        {!isSystem && draft.config.type === 'FORM' && (
          <FormFields
            config={draft.config}
            errors={errors}
            onChange={(config) => set({ config })}
          />
        )}

        {!isSystem && (
          <Section title="Timings & capacity">
            <div className="grid grid-cols-2 gap-3">
              {num('expectedDuration', 'Expected duration (mins)', {
                min: 0,
                placeholder: 'e.g. 15',
                hint: 'How long this stage typically takes.',
              })}
              {num('bufferDuration', 'Buffer duration (mins)', {
                min: 0,
                placeholder: 'e.g. 5',
                hint: 'Extra time added after this stage.',
              })}
            </div>
            {num('concurrentSlots', 'Concurrent slots', {
              min: 1,
              placeholder: 'e.g. 3',
              hint: 'How many customers can be at this stage at once.',
            })}
          </Section>
        )}

            <Section title="Customer instructions">
          <Field
            label="What should the customer do here?"
            hint="Shown on the customer's phone while they are at this stage."
          >
            <Textarea
              value={draft.customerInstruction}
              onChange={(e) => set({ customerInstruction: e.target.value })}
              placeholder="e.g. Please proceed to Room 3 and wait for the nurse to call you."
            />
          </Field>
        </Section>

        {advanced && !isSystem && (
          <>
            <Section title="Customer ticket screen" aside="What customers see on mobile">
              <Field label="Custom stage headline" hint="Optional title shown instead of internal stage name.">
                <Input
                  value={draft.customerView.title || ''}
                  onChange={(e) =>
                    set({ customerView: { ...draft.customerView, title: e.target.value } })
                  }
                  placeholder="e.g. Preparing your table"
                />
              </Field>
              <Field label="Wayfinding directions" hint="Shown clearly with map/floor hints on their ticket.">
                <Input
                  value={draft.customerView.locationHint || ''}
                  onChange={(e) =>
                    set({
                      customerView: {
                        ...draft.customerView,
                        locationHint: e.target.value,
                        showLocationHint: Boolean(e.target.value.trim()) || draft.customerView.showLocationHint,
                      },
                    })
                  }
                  placeholder="e.g. Take elevator to 2nd Floor, Counter B"
                />
              </Field>
              <div className="space-y-2">
                <ToggleRow
                  checked={draft.customerView.showEta !== false}
                  onChange={(showEta) =>
                    set({ customerView: { ...draft.customerView, showEta } })
                  }
                  label="Show live ETA countdown"
                  description="Display dynamic remaining minutes while in this stage."
                />
                <ToggleRow
                  checked={draft.customerView.showQueuePosition !== false}
                  onChange={(showQueuePosition) =>
                    set({ customerView: { ...draft.customerView, showQueuePosition } })
                  }
                  label="Show queue position"
                  description="Show customer's live spot ahead count."
                />
                <ToggleRow
                  checked={Boolean(draft.customerView.showStaffName)}
                  onChange={(showStaffName) =>
                    set({ customerView: { ...draft.customerView, showStaffName } })
                  }
                  label="Show assigned staff name"
                  description="Displays the name of the specialist handling this stage."
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Action button label">
                  <Input
                    value={draft.customerView.ctaLabel || ''}
                    onChange={(e) =>
                      set({ customerView: { ...draft.customerView, ctaLabel: e.target.value } })
                    }
                    placeholder="e.g. View Menu"
                  />
                </Field>
                <Field label="Action button URL">
                  <Input
                    value={draft.customerView.ctaUrl || ''}
                    onChange={(e) =>
                      set({ customerView: { ...draft.customerView, ctaUrl: e.target.value } })
                    }
                    placeholder="https://..."
                  />
                </Field>
              </div>
            </Section>
            <Section title="Location">
              <div className="grid grid-cols-2 gap-3">
                {num('floorNumber', 'Floor number', { min: -20, placeholder: 'e.g. 2' })}
                <Field label="Room / bay">
                  <Input
                    value={draft.roomNumber}
                    onChange={(e) => set({ roomNumber: e.target.value })}
                    placeholder="e.g. Room 4B"
                  />
                </Field>
              </div>
            </Section>

            <Section title="Staff instructions">
              <Field label="Staff note" hint="Internal instructions visible only to staff on the dashboard.">
                <Textarea
                  value={draft.staffInstruction}
                  onChange={(e) => set({ staffInstruction: e.target.value })}
                  placeholder="e.g. Check passport before stamping"
                />
              </Field>
              <ToggleRow
                checked={draft.requiresQrScan}
                onChange={(requiresQrScan) => set({ requiresQrScan })}
                label="Requires QR scan"
                description="Staff must scan the customer's QR to advance."
              />
              <ToggleRow
                checked={draft.requiresStaffAction}
                onChange={(requiresStaffAction) => set({ requiresStaffAction })}
                label="Requires staff action"
                description="Staff must explicitly mark this stage complete."
              />
            </Section>

            <Section title="Outcome options">
              <p className="text-xs text-on-surface-variant">
                The possible outcomes for this stage. Staff pick one when completing it, and it can drive conditional
                routing.
              </p>
              <div className="flex items-end gap-2">
                <Field label="Add an outcome" className="flex-1" error={errors.outcomeOptions}>
                  <Input
                    value={outcomeInput}
                    onChange={(e) => setOutcomeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addOutcome();
                      }
                    }}
                    placeholder="e.g. Pass, Fail, Veg, Non-Veg"
                  />
                </Field>
                <Button type="button" variant="secondary" onClick={addOutcome}>
                  Add
                </Button>
              </div>
              {draft.outcomeOptions.length > 0 && (
                <ul className="flex flex-wrap gap-2" aria-label="Outcome options">
                  {draft.outcomeOptions.map((o) => (
                    <li key={o}>
                      <Badge tone="info" className="gap-1 pr-1">
                        {o}
                        <button
                          type="button"
                          aria-label={`Remove outcome ${o}`}
                          onClick={() => set({ outcomeOptions: draft.outcomeOptions.filter((x) => x !== o) })}
                          className="rounded-full p-0.5 outline-none hover:bg-info/15 focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <X className="size-3" aria-hidden />
                        </button>
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Section>

            <Section title="Stage communication policy" aside="Cascades over location / service">
              <ToggleRow
                checked={draft.notifyCustomerOnActivation}
                onChange={(notifyCustomerOnActivation) => set({ notifyCustomerOnActivation })}
                label="Notify customer when this stage activates"
                description="Send multi-channel alerts and real-time screen updates when the customer enters this stage."
              />

              {draft.notifyCustomerOnActivation && (
                <div className="space-y-3 rounded-xl border border-border bg-surface-container-low p-3.5">
                  {hasOnStartRule && (
                    <Notice tone="info">
                      This stage also has a custom <code>ON_START</code> notification rule — Qmova deduplicates stage entry so the customer receives your rule once rather than two messages.
                    </Notice>
                  )}
                  <fieldset className="space-y-2">
                    <legend className="mb-1 text-sm font-medium text-on-surface">Delivery channels for this stage</legend>
                    <div className="grid grid-cols-2 gap-2">
                      {CHANNELS.map((c) => {
                        const blockedByWorkspace =
                          c.key === 'webPush'
                            ? wsChannels.webPush === false
                            : c.key === 'email'
                              ? wsChannels.email === false
                              : c.key === 'whatsapp'
                                ? wsChannels.whatsapp === false
                                : false;
                        const disconnected = c.key === 'whatsapp' && !waConnected;
                        return (
                          <ToggleRow
                            key={c.key}
                            checked={draft.notificationRules.channelsEnabled[c.key]}
                            onChange={(on) => setChannel(c.key, on)}
                            label={
                              <span className="flex flex-col text-xs">
                                <span>{c.label}</span>
                                {(blockedByWorkspace || disconnected) && (
                                  <span className="text-[10px] font-medium text-warning">
                                    {blockedByWorkspace ? 'Blocked by workspace' : 'WhatsApp not connected'}
                                  </span>
                                )}
                              </span>
                            }
                            className="p-2"
                          />
                        );
                      })}
                    </div>
                    {errors['notification.channels'] && (
                      <p role="alert" className="text-xs font-medium text-danger">
                        {errors['notification.channels']}
                      </p>
                    )}
                  </fieldset>

                  <Field label="Smart waterfall rule">
                    <NativeSelect
                      value={draft.notificationRules.waterfallCondition}
                      onChange={(e) =>
                        set({
                          notificationRules: {
                            ...draft.notificationRules,
                            waterfallCondition: e.target.value as WaterfallCondition,
                          },
                        })
                      }
                    >
                      {WATERFALL_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>

                  <div className="space-y-2">
                    <div role="group" aria-label="Message presets" className="flex flex-wrap gap-1.5">
                      {WA_PRESETS.map((p) => (
                        <Button
                          key={p.label}
                          type="button"
                          size="xs"
                          variant="secondary"
                          onClick={() => set({ notificationTemplate: p.value })}
                        >
                          {p.label}
                        </Button>
                      ))}
                    </div>
                    <Field label="Message body" error={errors['notification.template']}>
                      <Textarea
                        value={draft.notificationTemplate}
                        onChange={(e) => set({ notificationTemplate: e.target.value })}
                        placeholder="Message template..."
                        className="font-mono text-xs"
                      />
                    </Field>
                    <div role="group" aria-label="Insert a variable" className="flex flex-wrap gap-1">
                      {WA_VARS.map((v) => (
                        <Button
                          key={v}
                          type="button"
                          size="xs"
                          variant="outline"
                          className="font-mono text-[11px]"
                          onClick={() => set({ notificationTemplate: draft.notificationTemplate + v })}
                        >
                          {v}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <ToggleRow
                checked={draft.notifyStaffOnActivation}
                onChange={(notifyStaffOnActivation) => set({ notifyStaffOnActivation })}
                label="Alert staff when customer arrives"
                description="The staff dashboard shows an alert notification."
              />
            </Section>

            {draft.config.type === 'COLLECTION' && (
              <CollectionFields
                config={draft.config}
                errors={errors}
                onChange={(config) => set({ config })}
              />
            )}

            {draft.config.type === 'ORDER' && (
              <OrderFields
                config={draft.config}
                errors={errors}
                onChange={(config) => set({ config })}
                currency={draft.stepPriceCurrency}
                catalogActive={catalogActive}
              />
            )}

            <Section title="Scheduling">
              <div className="grid grid-cols-2 gap-3">
                {num('deferredByDays', 'Defer by (days)', { min: 0, placeholder: 'e.g. 1' })}
                {num('deferredByHours', 'Defer by (hours)', { min: 0, placeholder: 'e.g. 24' })}
                {num('expiresAfterDays', 'Expires after (days)', { min: 0, placeholder: 'e.g. 7' })}
                {num('expiresAfterHours', 'Expires after (hours)', { min: 1, placeholder: 'e.g. 24' })}
              </div>
            </Section>
          </>
        )}
      </form>
    </InspectorShell>
  );
}
