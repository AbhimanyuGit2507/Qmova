import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Trash2, X } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { Badge, Button, Field, Input, Notice, Textarea } from '@/components/ui';
import {
  STAGE_TYPE_OPTIONS,
  MESSAGE_IDEAS,
  STAGE_DETAILS,
  changeStageType,
} from '@/lib/journey-stage';
import type {
  JourneyStep,
  NotificationChannel,
  StageDraft,
  StageErrors,
} from '@/types/journey';
import { InspectorShell } from './InspectorShell';
import { NativeSelect, Section, ToggleRow } from './parts';
import { CollectionFields, FormFields, OrderFields } from './StageTypeFields';

/** Fields that stay visible in Simple mode. Errors on any other field switch to Advanced. */
const SIMPLE_FIELDS = new Set(['name', 'expectedDuration', 'stepPrice', 'config.formFields']);

const CHANNELS: { key: NotificationChannel; label: string }[] = [
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'email', label: 'Email' },
  { key: 'webPush', label: 'Phone alert' },
];

const WHO_HINT =
  'When someone else does the next stage, the customer waits for them and shows on their desk only.';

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
  const { data: staff } = useQuery<AnyFixMe[] | null>({ queryKey: ['staff'], queryFn: () => fetchApi('/staff') });
  const titles: string[] = [
    ...new Set((staff ?? []).map((s) => String(s.title ?? '').trim()).filter(Boolean)),
  ].sort();
  const inTeam = (who: string) =>
    who.split(', ').some((w) => titles.some((t) => t.toLowerCase().includes(w.toLowerCase())));
  const chosen = draft.allowedStaffRoles.join(', ');
  const whoOptions = [...new Set([...(chosen ? [chosen] : []), ...titles])];
  const wsChannels = matrix?.channelsEnabled ?? {};
  const waConnected = tenant ? Boolean(tenant.whatsappConnected) : true;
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
  // Forms and orders are the customer's own job, so an optional one can always be skipped by them.
  const asksCustomer = type === 'FORM' || type === 'ORDER';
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
  const place = [
    draft.customerView.locationHint?.trim(),
    draft.floorNumber && `Floor ${draft.floorNumber}`,
    draft.roomNumber.trim(),
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <InspectorShell
      title={isNew ? 'New stage' : 'Edit stage'}
      subtitle={step?.name ?? 'What happens and what the customer sees'}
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
              {isNew ? 'Add stage' : 'Done'}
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
          <Notice tone="neutral" title="Every visit has this stage">
            You can change its name and what customers read.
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
            hint="Customers see this name."
            error={errors.name}
          >
            <Input
              value={draft.name}
              onChange={(e) => set({ name: e.target.value })}
              placeholder="e.g. Consultation"
            />
          </Field>
          <Field label="Note for your team" hint="Customers do not see this.">
            <Textarea
              value={draft.description}
              onChange={(e) => set({ description: e.target.value })}
              placeholder="e.g. Confirm the booking details before service starts"
            />
          </Field>
        </Section>

        {!isSystem && (
          <Section title="Stage setup">
            <Field label="What happens here?" hint={typeInfo}>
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
            <Field label="Who does this stage?" hint={WHO_HINT}>
              <NativeSelect
                value={chosen}
                onChange={(e) => set({ allowedStaffRoles: e.target.value ? e.target.value.split(', ') : [] })}
              >
                <option value="">Anyone on the team</option>
                {whoOptions.map((title) => (
                  <option key={title} value={title}>
                    {title}
                    {staff && !inTeam(title) ? ' (nobody has this job title yet)' : ''}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <ToggleRow
              checked={draft.isOptional}
              onChange={(isOptional) => set({ isOptional })}
              label="Optional stage"
              description="Your team can skip it when a customer does not need it."
            />
            {draft.isOptional && !asksCustomer && (
              <ToggleRow
                checked={draft.trigger === 'MANUAL_CUSTOMER'}
                onChange={(on) => set({ trigger: on ? 'MANUAL_CUSTOMER' : 'MANUAL_STAFF' })}
                label="The customer can skip it too"
                description="They get a Skip button on their ticket."
              />
            )}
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

        {!isSystem && draft.config.type === 'COLLECTION' && (
          <CollectionFields
            config={draft.config}
            errors={errors}
            onChange={(config) => set({ config })}
          />
        )}

        {!isSystem && draft.config.type === 'ORDER' && (
          <OrderFields
            config={draft.config}
            errors={errors}
            onChange={(config) => set({ config })}
            currency={draft.stepPriceCurrency}
            catalogActive={catalogActive}
          />
        )}

        {!isSystem && (
          <Section title="Time">
            {num('expectedDuration', 'How long it takes (minutes)', {
              min: 0,
              placeholder: 'e.g. 15',
              hint: 'Used to work out the waiting time.',
            })}
          </Section>
        )}

        <Section title="On the customer's ticket">
          <Field
            label="What should the customer do here?"
          >
            <Textarea
              value={draft.customerInstruction}
              onChange={(e) => set({ customerInstruction: e.target.value })}
              placeholder="e.g. Please take a seat in the waiting room."
            />
          </Field>

          <div aria-label="Example of the ticket" className="space-y-2 rounded-lg border border-border bg-card p-3">
            <p className="text-sm font-bold text-on-surface">{draft.name.trim() || 'Stage name'}</p>
            {draft.customerView.title?.trim() && (
              <p className="text-sm font-semibold text-on-surface">{draft.customerView.title.trim()}</p>
            )}
            {place && <p className="text-xs text-on-surface">{place}</p>}
            <p className="text-xs text-on-surface-variant">
              {draft.customerInstruction.trim() || 'What the customer should do shows here.'}
            </p>
            {draft.customerView.ctaLabel?.trim() && (
              <span className="inline-block rounded-md bg-primary/10 px-2 py-1 text-xs font-semibold text-info">
                {draft.customerView.ctaLabel.trim()}
              </span>
            )}
          </div>
        </Section>

        {advanced && !isSystem && (
          <>
            <Section title="More on the ticket">
              <Field label="Extra line under the stage name">
                <Input
                  value={draft.customerView.title || ''}
                  onChange={(e) => set({ customerView: { ...draft.customerView, title: e.target.value } })}
                  placeholder="e.g. We are preparing your table"
                />
              </Field>
              <Field label="Where to go">
                <Input
                  value={draft.customerView.locationHint || ''}
                  onChange={(e) => set({ customerView: { ...draft.customerView, locationHint: e.target.value } })}
                  placeholder="e.g. Take the lift to the second floor"
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                {num('floorNumber', 'Floor', { min: -20, placeholder: 'e.g. 2' })}
                <Field label="Room">
                  <Input
                    value={draft.roomNumber}
                    onChange={(e) => set({ roomNumber: e.target.value })}
                    placeholder="e.g. 4B"
                  />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Button">
                  <Input
                    value={draft.customerView.ctaLabel || ''}
                    onChange={(e) => set({ customerView: { ...draft.customerView, ctaLabel: e.target.value } })}
                    placeholder="e.g. See the menu"
                  />
                </Field>
                <Field label="The button opens" error={errors['customerView.ctaUrl']}>
                  <Input
                    type="url"
                    value={draft.customerView.ctaUrl || ''}
                    onChange={(e) => set({ customerView: { ...draft.customerView, ctaUrl: e.target.value } })}
                    placeholder="https://…"
                  />
                </Field>
              </div>
            </Section>

            <Section title="For your team">
              <Field label="What to do" hint="Your team sees this while they serve the customer.">
                <Textarea
                  value={draft.staffInstruction}
                  onChange={(e) => set({ staffInstruction: e.target.value })}
                  placeholder="e.g. Check the ID first"
                />
              </Field>
              <ToggleRow
                checked={draft.requiresQrScan}
                onChange={(requiresQrScan) => set({ requiresQrScan })}
                label="Scan the ticket first"
                description="Your team scans the customer's QR code to start this stage."
              />
            </Section>

            <Section title="Results">
              <p className="text-xs text-on-surface-variant">
                Your team picks one when they finish this stage. A result can send the customer to a different stage.
              </p>
              <div className="flex items-end gap-2">
                <Field label="Add a result" className="flex-1" error={errors.outcomeOptions}>
                  <Input
                    value={outcomeInput}
                    onChange={(e) => setOutcomeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addOutcome();
                      }
                    }}
                    placeholder="e.g. Needs an X-ray"
                  />
                </Field>
                <Button type="button" variant="secondary" onClick={addOutcome}>
                  Add
                </Button>
              </div>
              {draft.outcomeOptions.length > 0 && (
                <ul className="flex flex-wrap gap-2" aria-label="Results">
                  {draft.outcomeOptions.map((o) => (
                    <li key={o}>
                      <Badge tone="info" className="gap-1 pr-1">
                        {o}
                        <button
                          type="button"
                          aria-label={`Remove result ${o}`}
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

            <Section title="Message to the customer">
              {type !== 'NOTIFICATION' && <ToggleRow
                checked={draft.notifyCustomerOnActivation}
                onChange={(notifyCustomerOnActivation) => set({ notifyCustomerOnActivation })}
                label="Send a message when this stage starts"
              />}

              {(draft.notifyCustomerOnActivation || type === 'NOTIFICATION') && (
                <div className="space-y-3 rounded-xl border border-border bg-surface-container-low p-3.5">
                  <fieldset className="space-y-2">
                    <legend className="mb-1 text-sm font-medium text-on-surface">Send it by</legend>
                    <div className="grid grid-cols-3 gap-2">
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
                              <span className="flex flex-col">
                                <span>{c.label}</span>
                                {(blockedByWorkspace || disconnected) && (
                                  <span className="text-xs font-medium text-warning">
                                    {blockedByWorkspace ? 'Off for all messages' : 'Not connected'}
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

                  <div className="space-y-2">
                    <div role="group" aria-label="Ideas" className="flex flex-wrap gap-1.5">
                      {MESSAGE_IDEAS.map((p) => (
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
                    <Field
                      label="Message"
                      hint="Leave it empty to send what the customer should do, or a standard message. The ticket link is added for you."
                      error={errors['notification.template']}
                    >
                      <Textarea
                        value={draft.notificationTemplate}
                        onChange={(e) => set({ notificationTemplate: e.target.value })}
                      />
                    </Field>
                    <div role="group" aria-label="Add a detail" className="flex flex-wrap gap-1">
                      {Object.entries(STAGE_DETAILS).map(([token, label]) => (
                        <Button
                          key={token}
                          type="button"
                          size="xs"
                          variant="outline"
                          onClick={() => set({ notificationTemplate: draft.notificationTemplate + token })}
                        >
                          {label}
                        </Button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

            </Section>

            <Section title="Later stages">
              <p className="text-xs text-on-surface-variant">
                For something that comes later, such as results after two days. Counted from the start of the visit.
              </p>
              <div className="grid grid-cols-2 gap-3">
                {num('deferredByDays', 'Opens after (days)', { min: 0 })}
                {num('deferredByHours', 'Opens after (hours)', { min: 0 })}
                {num('expiresAfterDays', 'Closes after (days)', { min: 0 })}
                {num('expiresAfterHours', 'Closes after (hours)', { min: 1 })}
              </div>
            </Section>
          </>
        )}
      </form>
    </InspectorShell>
  );
}
