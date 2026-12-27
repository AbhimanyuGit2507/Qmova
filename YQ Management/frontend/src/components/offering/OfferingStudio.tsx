import * as React from 'react';
import Link from 'next/link';
import { Tabs } from '@base-ui/react/tabs';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { cn } from '@/lib/utils';
import { Button, Field, Input, Notice } from '@/components/ui';
import type { JourneyFlow } from '@/types/journey';
import { NativeSelect, SectionHeading } from './controls';
import { OfferingBasicsFields } from './OfferingBasicsFields';
import { OfferingPaymentsPanel } from './OfferingPaymentsPanel';
import { OfferingAvailabilityPanel } from './OfferingAvailabilityPanel';
import { OfferingBookingPanel } from './OfferingBookingPanel';
import { OfferingRulesPanel } from './OfferingRulesPanel';
import { CancellationPolicyFields } from './CancellationPolicyFields';
import { VisitFlowTab } from './VisitFlowTab';
import { useOfferingContext } from './use-offering-context';
import { draftFromFlow, isFlowDirty, toSavePayload, type DraftStep } from './flow-draft';
import {
  draftFromService,
  draftToCapacityPatch,
  draftToPayload,
  inheritPolicy,
  priceTyped,
  isDirty,
  policyDraftFrom,
  policyToPayload,
  tabOfError,
  validateDraft,
  validatePolicy,
  type OfferingDraft,
  type PolicyDraft,
  type PolicyList,
} from './offering-model';

export type StudioTab = 'basics' | 'flow' | 'booking' | 'availability';

export const STUDIO_TABS: { value: StudioTab; label: string }[] = [
  { value: 'basics', label: 'Basics & Payments' },
  { value: 'flow', label: 'Visit Flow' },
  { value: 'booking', label: 'Booking Page & Catalog' },
  { value: 'availability', label: 'Availability & Rules' },
];

/** Which studio tab shows the field behind a validation error key. */
export function studioTabOf(key: string): StudioTab {
  if (key.startsWith('policy')) return 'basics';
  const t = tabOfError(key);
  if (t === 'basics' || t === 'payments') return 'basics';
  if (t === 'booking') return 'booking';
  return 'availability';
}

type Part = 'service' | 'policy' | 'flow';
const PART_LABEL: Record<Part, string> = {
  service: 'Service details',
  policy: 'Deposit & cancellation',
  flow: 'Visit flow',
};

interface Props {
  /** Saved service (with staff and resources), or null to create one. */
  service: AnyFixMe | null;
  flow: JourneyFlow | null;
  policies: PolicyList | null;
  locations: AnyFixMe[];
  tab: StudioTab;
  onTabChange: (tab: StudioTab) => void;
  onDirtyChange: (dirty: boolean) => void;
  /** Called once a new offering exists, after everything else saved. */
  onCreated: (id: string) => void;
}

const errMessage = (e: unknown) => (e instanceof Error && e.message) || 'Something went wrong.';

/** One editor for an offering: details, payments, visit flow, booking page and availability, saved together. */
export function OfferingStudio({
  service,
  flow,
  policies,
  locations,
  tab,
  onTabChange,
  onDirtyChange,
  onCreated,
}: Props) {
  const queryClient = useQueryClient();
  const ctx = useOfferingContext();
  const [serviceId, setServiceId] = React.useState<string | undefined>(service?.id);

  // Service draft: saved values (or defaults) with the user's edits on top.
  const base = React.useMemo(
    () => draftFromService(service, { locationId: locations[0]?.id, currency: ctx.currency }),
    [service, locations, ctx.currency],
  );
  const [edits, setEdits] = React.useState<Partial<OfferingDraft>>({});
  const draft = React.useMemo<OfferingDraft>(() => ({ ...base, ...edits }), [base, edits]);
  const [snapshot, setSnapshot] = React.useState<OfferingDraft | null>(null);
  const patch = React.useCallback((p: Partial<OfferingDraft>) => setEdits((e) => ({ ...e, ...p })), []);

  const [policy, setPolicy] = React.useState<PolicyDraft>(() => policyDraftFrom(policies, service?.id));
  const [policySaved, setPolicySaved] = React.useState<PolicyDraft>(policy);

  const [steps, setSteps] = React.useState<DraftStep[]>(() => draftFromFlow(flow));
  const [stepsSaved, setStepsSaved] = React.useState<DraftStep[]>(steps);
  const [flowMeta, setFlowMeta] = React.useState({ id: flow?.id, updatedAt: flow?.updatedAt });
  const [flowActive, setFlowActive] = React.useState(flow?.isActive !== false);
  const [togglingFlow, setTogglingFlow] = React.useState(false);

  const [attempted, setAttempted] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [failures, setFailures] = React.useState<Partial<Record<Part, string>>>({});
  const [applyingTemplate, setApplyingTemplate] = React.useState(false);
  const [rulesOpen, setRulesOpen] = React.useState(false);

  const dirtyParts: Part[] = [];
  if (!serviceId || isDirty(draft, snapshot ?? base)) dirtyParts.push('service');
  if (JSON.stringify(policy) !== JSON.stringify(policySaved)) dirtyParts.push('policy');
  if (isFlowDirty(steps, stepsSaved)) dirtyParts.push('flow');
  const dirty = dirtyParts.length > 0;
  React.useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  const allErrors = React.useMemo(
    () => ({ ...validateDraft(draft, { onlinePaymentsActive: ctx.onlinePaymentsActive }), ...validatePolicy(policy) }),
    [draft, policy, ctx.onlinePaymentsActive],
  );
  const errors = attempted ? allErrors : {};
  const tabsWithErrors = new Set(Object.keys(errors).map(studioTabOf));

  const { data: staffData } = useQuery<AnyFixMe[] | null>({ queryKey: ['staff'], queryFn: () => fetchApi('/staff') });
  const { data: resourceData } = useQuery<AnyFixMe[] | null>({
    queryKey: ['resources'],
    queryFn: () => fetchApi('/resource'),
  });
  const atBranch = (x: AnyFixMe) => !x.locationId || x.locationId === draft.locationId;
  const staff = (Array.isArray(staffData) ? staffData : []).filter(atBranch);
  const resources = (Array.isArray(resourceData) ? resourceData : []).filter(atBranch);

  const loadFlow = (id: string) => fetchApi(`/service-flows/by-service/${id}`) as Promise<JourneyFlow | null>;
  const resetFlow = (f: JourneyFlow | null) => {
    const fresh = draftFromFlow(f);
    setSteps(fresh);
    setStepsSaved(fresh);
    setFlowMeta({ id: f?.id, updatedAt: f?.updatedAt });
    setFlowActive(f?.isActive !== false);
  };

  // Pause stops new visits from following this flow; Publish turns it back on.
  const toggleFlowActive = async () => {
    if (!flowMeta.id) return;
    setTogglingFlow(true);
    try {
      const f = (await fetchApi(`/service-flows/${flowMeta.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !flowActive }),
      })) as JourneyFlow;
      setFlowActive(f?.isActive !== false);
      // The PATCH bumps the flow's version; keep it so the next stage save is not refused.
      setFlowMeta((m) => ({ ...m, updatedAt: f?.updatedAt ?? m.updatedAt }));
      queryClient.invalidateQueries({ queryKey: ['service-flows'] });
      toast.success(f?.isActive === false ? 'Visit flow paused' : 'Visit flow published');
    } catch (e) {
      toast.error(errMessage(e));
    } finally {
      setTogglingFlow(false);
    }
  };

  const saveFlow = async (id: string) => {
    const res = (await fetchApi(`/service-flows/by-service/${id}/steps`, {
      method: 'PUT',
      body: JSON.stringify(toSavePayload(steps, flowMeta.updatedAt)),
    })) as { flow: JourneyFlow | null };
    resetFlow(res?.flow ?? null);
  };

  const save = async () => {
    setAttempted(true);
    const keys = Object.keys(allErrors);
    if (keys.length > 0) {
      onTabChange(studioTabOf(keys[0]));
      return;
    }
    setSaving(true);
    const failed: Partial<Record<Part, string>> = {};
    const want = new Set(dirtyParts);
    let id = serviceId;

    // Stages go first for a saved offering: saving the service touches the
    // flow's version, and the stage save checks that version.
    if (id && want.has('flow')) {
      try {
        await saveFlow(id);
      } catch (e) {
        failed.flow = errMessage(e);
      }
    }

    if (want.has('service')) {
      try {
        const payload = draftToPayload(draft, {
          onlinePaymentsActive: ctx.onlinePaymentsActive,
          service,
          initial: id ? snapshot ?? base : null,
        });
        const cap = draftToCapacityPatch(draft);
        if (id) {
          await fetchApi(`/service/${id}`, { method: 'PATCH', body: JSON.stringify({ ...payload, ...cap }) });
        } else {
          const created = await fetchApi('/service', { method: 'POST', body: JSON.stringify(payload) });
          id = created?.id as string;
          setServiceId(id);
          if (cap.bufferDuration !== 0 || cap.concurrentSlots !== 1) {
            await fetchApi(`/service/${id}`, { method: 'PATCH', body: JSON.stringify(cap) });
          }
        }
        setSnapshot(draft);
        // Keep a failed stage save's version, so its retry still detects conflicts.
        if (!failed.flow && (flowMeta.id || !want.has('flow'))) {
          const f = await loadFlow(id!).catch(() => null);
          if (f) setFlowMeta({ id: f.id, updatedAt: f.updatedAt });
        }
      } catch (e) {
        failed.service = errMessage(e);
      }
    }

    if (id) {
      if (!serviceId && want.has('flow')) {
        try {
          await saveFlow(id);
        } catch (e) {
          failed.flow = errMessage(e);
        }
      }
      if (want.has('policy')) {
        try {
          await fetchApi(`/cancellation-policies/services/${id}`, policy.custom
            ? { method: 'PUT', body: JSON.stringify(policyToPayload(policy)) }
            : { method: 'DELETE' });
          setPolicySaved(policy);
        } catch (e) {
          failed.policy = errMessage(e);
        }
      }
    }

    ['services', 'service', 'service-flows', 'cancellation-policies', 'queues'].forEach((k) =>
      queryClient.invalidateQueries({ queryKey: [k] }),
    );
    setFailures(failed);
    setSaving(false);
    const failedCount = Object.keys(failed).length;
    if (failedCount === 0) toast.success(serviceId ? 'Service saved' : 'Service created');
    if (!serviceId && id) onCreated(id);
  };

  const applyTemplate = async (key: string, stages: string[]) => {
    if (!serviceId) return;
    setApplyingTemplate(true);
    try {
      await fetchApi(`/service-flows/templates/${key}/apply?serviceId=${serviceId}`, {
        method: 'POST',
        body: JSON.stringify({ includedStepNames: stages }),
      });
      resetFlow(await loadFlow(serviceId));
      queryClient.invalidateQueries({ queryKey: ['service-flows'] });
      toast.success('Stages saved');
    } catch (e) {
      toast.error(errMessage(e));
    } finally {
      setApplyingTemplate(false);
    }
  };

  const toggleId = (key: 'staffIds' | 'resourceIds', id: string) =>
    patch({ [key]: draft[key].includes(id) ? draft[key].filter((x) => x !== id) : [...draft[key], id] });

  const picker = (title: string, hint: string, items: AnyFixMe[], key: 'staffIds' | 'resourceIds', empty: React.ReactNode) => (
    <section className="flex flex-col gap-3">
      <SectionHeading title={title} description={hint} />
      {items.length === 0 ? (
        <p className="text-sm text-on-surface-variant">{empty}</p>
      ) : (
        <div className="flex flex-wrap gap-2" role="group" aria-label={title}>
          {items.map((x) => {
            const on = draft[key].includes(x.id);
            return (
              <button
                key={x.id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleId(key, x.id)}
                className={cn(
                  'min-h-10 rounded-full border px-3.5 text-sm font-medium outline-none transition-colors focus-visible:ring-3 focus-visible:ring-ring/40',
                  on
                    ? 'border-primary bg-primary/10 text-info'
                    : 'border-border bg-card text-on-surface-variant hover:text-on-surface',
                )}
              >
                {x.name || x.user?.name || 'Unnamed'}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <div className="flex min-h-0 flex-col">
      {flowMeta.id && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card px-3 py-2">
          <span className={cn('size-2 rounded-full', flowActive ? 'bg-success' : 'bg-warning')} aria-hidden />
          <span className="min-w-0 flex-1 text-sm text-on-surface">
            {flowActive ? 'Visit flow is live' : 'Visit flow is paused. New visits skip its stages.'}
          </span>
          <Button size="sm" variant="outline" loading={togglingFlow} onClick={toggleFlowActive}>
            {flowActive ? 'Pause' : 'Publish'}
          </Button>
        </div>
      )}
      <Tabs.Root value={tab} onValueChange={(v) => onTabChange(v as StudioTab)}>
        <Tabs.List
          aria-label="Service settings"
          className="flex gap-1 overflow-x-auto border-b border-border"
        >
          {STUDIO_TABS.map((t) => (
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

        <Tabs.Panel value="basics" className="flex flex-col gap-6 py-5 outline-none">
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
            onChange={(p) => patch(p.price === undefined ? p : priceTyped(draft, p.price))}
            errors={errors}
            currency={draft.currency}
            autoFocusName={!serviceId}
          />
          <Field
            label="Department"
            hint="Optional. Larger sites can group services, for example Radiology. Customers see the groups once two departments are in use."
          >
            <Input
              value={draft.department}
              onChange={(e) => patch({ department: e.target.value })}
              list="offering-departments"
              maxLength={80}
              autoComplete="off"
            />
          </Field>
          <datalist id="offering-departments">
            {ctx.departments.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
          <OfferingPaymentsPanel
            draft={draft}
            patch={patch}
            errors={errors}
            onlinePaymentsActive={ctx.onlinePaymentsActive}
            paymentsLoading={ctx.paymentsLoading}
          />
          <CancellationPolicyFields
            value={policy}
            onChange={(p) => setPolicy((cur) => ({ ...cur, ...p }))}
            onUseDefault={() => setPolicy(inheritPolicy(policies))}
            errors={errors}
            currency={draft.currency}
          />
        </Tabs.Panel>

        <Tabs.Panel value="flow" className="py-5 outline-none">
          <VisitFlowTab
            steps={steps}
            onChange={setSteps}
            flowId={flowMeta.id}
            serviceName={draft.name}
            catalogActive={draft.enableCatalog}
            canApplyTemplate={Boolean(serviceId)}
            applyingTemplate={applyingTemplate}
            onApplyTemplate={applyTemplate}
          />
        </Tabs.Panel>

        <Tabs.Panel value="booking" className="flex flex-col gap-4 py-5 outline-none">
          {draft.enableCatalog && serviceId && (
            <Notice tone="info">
              Catalog items and CSV imports save as soon as you add them. Everything else on this page saves with the
              Save bar.
            </Notice>
          )}
          <OfferingBookingPanel draft={draft} patch={patch} errors={errors} serviceId={serviceId} />
        </Tabs.Panel>

        <Tabs.Panel value="availability" className="flex flex-col gap-6 py-5 outline-none">
          <OfferingAvailabilityPanel draft={draft} patch={patch} errors={errors} locations={locations} />
          {picker(
            'Who provides it',
            'Staff who can serve customers for this service.',
            staff,
            'staffIds',
            <>
              No staff at this location yet. <Link className="font-semibold underline" href="/dashboard/settings/team">Add staff</Link>
            </>,
          )}
          {picker(
            'Rooms & equipment',
            'Chairs, rooms or equipment this service uses.',
            resources,
            'resourceIds',
            <>
              No rooms or equipment yet.{' '}
              <Link className="font-semibold underline" href="/dashboard/settings/operations?tab=resources">
                Add one
              </Link>
            </>,
          )}
          <div>
            <button
              type="button"
              aria-expanded={rulesOpen}
              aria-controls="offering-advanced-rules"
              onClick={() => setRulesOpen((o) => !o)}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg px-1 text-sm font-semibold text-primary outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
            >
              <ChevronDown className={cn('size-4 transition-transform', rulesOpen && 'rotate-180')} aria-hidden />
              Advanced rules
              {!rulesOpen &&
                Object.keys(errors).some((k) => tabOfError(k) === 'rules') && (
                  <span className="size-2 rounded-full bg-danger" role="img" aria-label="Has problems" />
                )}
            </button>
            {(rulesOpen || Object.keys(errors).some((k) => tabOfError(k) === 'rules')) && (
              <div id="offering-advanced-rules" className="mt-3 rounded-xl border border-border bg-card p-4">
                <OfferingRulesPanel draft={draft} patch={patch} errors={errors} />
              </div>
            )}
          </div>
        </Tabs.Panel>
      </Tabs.Root>

      <div
        className="sticky bottom-0 z-20 -mx-4 flex flex-col gap-2 border-t border-border bg-surface-container-lowest px-4 py-3 sm:-mx-6 sm:px-6"
        role="region"
        aria-label="Save changes"
      >
        {Object.entries(failures).map(([part, msg]) => (
          <Notice key={part} tone="danger" title={`${PART_LABEL[part as Part]} not saved`}>
            {msg} The rest of your changes were saved; try again to save this part.
          </Notice>
        ))}
        {attempted && Object.keys(errors).length > 0 && (
          <Notice tone="danger" title="Fix the highlighted fields before saving">
            {Object.values(errors).filter(Boolean).slice(0, 2).join(' ')}
          </Notice>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-on-surface-variant" aria-live="polite">
            {dirty
              ? `Unsaved: ${dirtyParts.map((p) => PART_LABEL[p]).join(', ')}`
              : 'All changes saved'}
          </p>
          <Button
            type="button"
            onClick={save}
            loading={saving}
            disabled={!dirty || saving || locations.length === 0}
          >
            {serviceId ? 'Save changes' : 'Create service'}
          </Button>
        </div>
      </div>
    </div>
  );
}
