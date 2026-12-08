import * as React from 'react';
import Link from 'next/link';
import { Tabs } from '@base-ui/react/tabs';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button, Field, Notice, Skeleton } from '@/components/ui';
import { NativeSelect } from './controls';
import { OfferingBasicsFields } from './OfferingBasicsFields';
import { OfferingStagesPanel } from './OfferingStagesPanel';
import { OfferingPaymentsPanel } from './OfferingPaymentsPanel';
import { OfferingAvailabilityPanel } from './OfferingAvailabilityPanel';
import { OfferingBookingPanel } from './OfferingBookingPanel';
import { OfferingRulesPanel } from './OfferingRulesPanel';
import { useOfferingContext } from './use-offering-context';
import {
  draftFromService,
  draftToCapacityPatch,
  draftToPayload,
  isDirty,
  tabOfError,
  validateDraft,
  type OfferingDraft,
  type OfferingTab,
} from './offering-model';

export interface OfferingEditorProps {
  /** Saved service to edit. Omit to create a new offering. */
  service?: AnyFixMe | null;
  /** Alternative to `service`: load the service by id. */
  serviceId?: string;
  /** Location to preselect when creating. */
  locationId?: string;
  /** `modal` fills a dialog body; `page` flows inside a settings page. */
  variant?: 'modal' | 'page';
  /** Pre-open a specific Advanced section inside the editor (e.g. 'availability', 'payments'). */
  initialSection?: OfferingTab | 'basics';
  onSaved?: (saved: AnyFixMe, meta: { created: boolean }) => void;
  onCancel?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}

const TABS: { value: OfferingTab; label: string }[] = [
  { value: 'stages', label: 'Stages' },
  { value: 'payments', label: 'Payments' },
  { value: 'availability', label: 'Availability' },
  { value: 'booking', label: 'Booking page' },
  { value: 'rules', label: 'Rules and alerts' },
];

/**
 * The one editor for an offering (service). Level 0 (name, duration, price and
 * the online / walk-in switches) is always visible; everything else sits under
 * Advanced. Used in a dialog and inline in settings.
 */
export function OfferingEditor(props: OfferingEditorProps) {
  const { service, serviceId, variant = 'modal' } = props;
  const loadById = Boolean(serviceId && !service);

  const serviceQuery = useQuery<AnyFixMe>({
    queryKey: ['service', serviceId],
    queryFn: () => fetchApi(`/service/${serviceId}`),
    enabled: loadById,
  });

  if (loadById && serviceQuery.isLoading) {
    return (
      <div className="flex flex-col gap-4 p-6" aria-busy="true" aria-label="Loading offering">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
        <Skeleton className="h-24" />
      </div>
    );
  }

  if (loadById && (serviceQuery.isError || !serviceQuery.data)) {
    return (
      <div className="p-6">
        <Notice
          tone="danger"
          title="Could not load this offering"
          action={
            <Button type="button" size="sm" variant="outline" onClick={() => serviceQuery.refetch()}>
              Try again
            </Button>
          }
        >
          Check your connection and try again.
        </Notice>
      </div>
    );
  }

  const source = service ?? (loadById ? serviceQuery.data : null);
  // Remount when switching between offerings so the draft starts fresh.
  return (
    <OfferingEditorForm
      key={`${source?.id ?? 'new'}:${props.initialSection ?? 'basics'}`}
      {...props}
      service={source}
      variant={variant}
    />
  );
}

function OfferingEditorForm({
  service,
  locationId,
  variant = 'modal',
  initialSection,
  onSaved,
  onCancel,
  onDirtyChange,
}: OfferingEditorProps) {
  const queryClient = useQueryClient();
  const editingId: string | undefined = service?.id;
  const ctx = useOfferingContext();

  const { data: locationsData, isLoading: locationsLoading } = useQuery<AnyFixMe[] | null>({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
  });
  const locations = React.useMemo(() => (Array.isArray(locationsData) ? locationsData : []), [locationsData]);

  // Defaults come from the saved service, or (when creating) the first
  // location and the business currency once they have loaded. The user's
  // changes sit on top as `edits`, so late-arriving defaults never clobber them.
  const base = React.useMemo(
    () =>
      draftFromService(service, {
        locationId: locationId || locations[0]?.id,
        currency: ctx.currency,
      }),
    [service, locationId, locations, ctx.currency],
  );
  const [edits, setEdits] = React.useState<Partial<OfferingDraft>>({});
  const draft = React.useMemo<OfferingDraft>(() => ({ ...base, ...edits }), [base, edits]);
  const [snapshot, setSnapshot] = React.useState<OfferingDraft | null>(null);
  const initial = snapshot ?? base;

  const patch = React.useCallback((p: Partial<OfferingDraft>) => {
    setEdits((e) => ({ ...e, ...p }));
  }, []);

  const dirty = isDirty(draft, initial);
  React.useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const initialTab: OfferingTab | undefined =
    initialSection && initialSection !== 'basics' ? initialSection : undefined;
  const [advancedOpen, setAdvancedOpen] = React.useState(Boolean(initialTab));
  const [tab, setTab] = React.useState<OfferingTab>(
    initialTab ?? (editingId ? 'stages' : 'payments'),
  );
  const [attempted, setAttempted] = React.useState(false);
  const [confirmDiscard, setConfirmDiscard] = React.useState(false);

  const allErrors = React.useMemo(
    () => validateDraft(draft, { onlinePaymentsActive: ctx.onlinePaymentsActive }),
    [draft, ctx.onlinePaymentsActive],
  );
  const errors = attempted ? allErrors : {};
  const tabsWithErrors = new Set(Object.keys(errors).map(tabOfError));

  const save = useMutation({
    mutationFn: async () => {
      const payload = draftToPayload(draft, {
        onlinePaymentsActive: ctx.onlinePaymentsActive,
        service,
        initial: editingId ? initial : null,
      });
      if (editingId) {
        return fetchApi(`/service/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify({ ...payload, ...draftToCapacityPatch(draft) }),
        });
      }
      const created = await fetchApi('/service', { method: 'POST', body: JSON.stringify(payload) });
      const cap = draftToCapacityPatch(draft);
      if (created?.id && (cap.bufferDuration !== 0 || cap.concurrentSlots !== 1)) {
        try {
          await fetchApi(`/service/${created.id}`, { method: 'PATCH', body: JSON.stringify(cap) });
        } catch {
          toast.warning('The offering was created, but its buffer and capacity could not be saved. Set them again from Availability.');
        }
      }
      return created;
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ['services'] });
      queryClient.invalidateQueries({ queryKey: ['service'] });
      queryClient.invalidateQueries({ queryKey: ['queues'] });
      queryClient.invalidateQueries({ queryKey: ['service-flows'] });
      if (draft.locationId) queryClient.invalidateQueries({ queryKey: ['location', draft.locationId, 'services'] });
      toast.success(editingId ? 'Offering updated' : 'Offering created');
      setSnapshot(draft);
      onSaved?.(saved, { created: !editingId });
    },
  });

  const submit = () => {
    setAttempted(true);
    setConfirmDiscard(false);
    const keys = Object.keys(allErrors);
    if (keys.length > 0) {
      const targets = keys.map(tabOfError);
      if (!targets.includes('basics')) {
        const first = targets.find((t): t is OfferingTab => t !== 'basics');
        if (first) {
          setAdvancedOpen(true);
          setTab(first);
        }
      }
      return;
    }
    save.mutate();
  };

  const cancel = () => {
    if (dirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    onCancel?.();
  };

  const errorCount = Object.keys(errors).length;
  const saveError = save.error as AnyFixMe;

  return (
    <div className={cn('flex min-h-0 flex-col', variant === 'modal' && 'flex-1')}>
      <div className={cn('flex flex-col gap-5', variant === 'modal' ? 'min-h-0 flex-1 overflow-y-auto px-6 py-5' : 'py-2')}>
        {variant === 'page' && (
          <h2 className="text-xl font-semibold text-on-surface">{editingId ? 'Edit offering' : 'New offering'}</h2>
        )}

        {!locationsLoading && locations.length === 0 && (
          <Notice
            tone="warning"
            title="Add a location first"
            action={
              <Link href="/dashboard/settings/operations" className="text-sm font-semibold underline">
                Go to locations
              </Link>
            }
          >
            An offering belongs to a location.
          </Notice>
        )}

        {locations.length > 1 && (
          <Field label="Location" required error={errors.locationId}>
            <NativeSelect value={draft.locationId} onChange={(e) => patch({ locationId: e.target.value })}>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )}

        <OfferingBasicsFields
          value={draft}
          onChange={patch}
          errors={errors}
          currency={draft.currency}
          autoFocusName={variant === 'modal' && !editingId}
          onEnter={submit}
        />

        <div>
          <button
            type="button"
            aria-expanded={advancedOpen}
            aria-controls="offering-advanced"
            onClick={() => setAdvancedOpen((o) => !o)}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg px-1 text-sm font-semibold text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <ChevronDown
              className={cn('size-4 transition-transform', advancedOpen && 'rotate-180')}
              aria-hidden
            />
            Advanced settings
            {!advancedOpen && tabsWithErrors.size > 0 && (
              <span className="size-2 rounded-full bg-danger" role="img" aria-label="Has problems" />
            )}
          </button>

          {advancedOpen && (
            <div id="offering-advanced" className="mt-2 rounded-xl border border-border bg-card">
              <Tabs.Root value={tab} onValueChange={(v) => setTab(v as OfferingTab)}>
                <Tabs.List
                  aria-label="Advanced offering settings"
                  className="flex gap-1 overflow-x-auto border-b border-border px-2"
                >
                  {TABS.map((t) => (
                    <Tabs.Tab
                      key={t.value}
                      value={t.value}
                      className="relative -mb-px flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 border-transparent px-3 text-sm font-medium text-on-surface-variant outline-none transition-colors hover:text-on-surface focus-visible:ring-3 focus-visible:ring-ring/40 data-[active]:border-primary data-[active]:text-on-surface"
                    >
                      {t.label}
                      {tabsWithErrors.has(t.value) && (
                        <span className="size-2 rounded-full bg-danger" role="img" aria-label="Has problems" />
                      )}
                    </Tabs.Tab>
                  ))}
                </Tabs.List>

                <Tabs.Panel value="stages" className="p-4 outline-none">
                  <OfferingStagesPanel serviceId={editingId} serviceName={draft.name} />
                </Tabs.Panel>
                <Tabs.Panel value="payments" className="p-4 outline-none">
                  <OfferingPaymentsPanel
                    draft={draft}
                    patch={patch}
                    errors={errors}
                    onlinePaymentsActive={ctx.onlinePaymentsActive}
                    paymentsLoading={ctx.paymentsLoading}
                  />
                </Tabs.Panel>
                <Tabs.Panel value="availability" className="p-4 outline-none">
                  <OfferingAvailabilityPanel draft={draft} patch={patch} errors={errors} locations={locations} />
                </Tabs.Panel>
                <Tabs.Panel value="booking" className="p-4 outline-none">
                  <OfferingBookingPanel draft={draft} patch={patch} errors={errors} serviceId={editingId} />
                </Tabs.Panel>
                <Tabs.Panel value="rules" className="p-4 outline-none">
                  <OfferingRulesPanel draft={draft} patch={patch} errors={errors} serviceId={editingId} />
                </Tabs.Panel>
              </Tabs.Root>
            </div>
          )}
        </div>
      </div>

      <div
        className={cn(
          'flex shrink-0 flex-col gap-3 border-t border-border bg-surface-container-lowest px-6 py-4',
          variant === 'page' && 'sticky bottom-0 -mx-6 mt-4',
        )}
      >
        {errorCount > 0 && (
          <Notice tone="danger" title={`Fix ${errorCount} ${errorCount === 1 ? 'thing' : 'things'} before saving`}>
            {Object.values(errors).filter(Boolean).slice(0, 3).join(' ')}
          </Notice>
        )}
        {save.isError && (
          <Notice tone="danger" title="Could not save">
            {saveError?.message || 'Something went wrong. Your changes are still here, so you can try again.'}
          </Notice>
        )}
        {confirmDiscard && (
          <Notice
            tone="warning"
            title="Discard your changes?"
            action={
              <div className="flex gap-2">
                <Button type="button" size="sm" variant="outline" onClick={() => setConfirmDiscard(false)}>
                  Keep editing
                </Button>
                <Button type="button" size="sm" variant="destructive-soft" onClick={() => onCancel?.()}>
                  Discard
                </Button>
              </div>
            }
          >
            You have unsaved changes.
          </Notice>
        )}
        <div className="flex justify-end gap-2">
          {onCancel && (
            <Button type="button" variant="ghost" onClick={cancel} disabled={save.isPending}>
              Cancel
            </Button>
          )}
          <Button
            type="button"
            onClick={submit}
            loading={save.isPending}
            disabled={(Boolean(editingId) && !dirty) || (locations.length === 0 && !locationsLoading)}
          >
            {editingId ? 'Save changes' : 'Create offering'}
          </Button>
        </div>
      </div>
    </div>
  );
}
