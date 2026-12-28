import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Clock, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { NEW_WAIT_ALERT, waitAlertErrors, type WaitAlert } from '../../lib/wait-alert';
import { ConfirmModal } from '../modals/ConfirmModal';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Spinner,
} from '@/components/ui';
import { ServicePicker } from './ServicePicker';
import { SwitchRow } from './SwitchRow';
import { WaitAlertFields } from './WaitAlertFields';

interface SavedAlert {
  id: string;
  name: string;
  warningThresholdMins: number;
  breachThresholdMins: number;
  escalationPhones: string[];
  isDefault: boolean;
  repeatMins: number | null;
  services: { id: string; name: string }[];
}

interface Draft extends WaitAlert {
  id?: string;
  name: string;
  serviceIds: string[];
  /** For every service that has no alert of its own, also ones added later. */
  isDefault: boolean;
}

export default function WaitingTimeAlerts() {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [deleting, setDeleting] = useState<SavedAlert | null>(null);

  const { data: services = [] } = useQuery<{ id: string; name: string }[]>({
    queryKey: ['services'],
    queryFn: async () => (await fetchApi('/service')) ?? [],
  });
  const { data: alerts = [], isLoading } = useQuery<SavedAlert[]>({
    queryKey: ['sla-policies'],
    queryFn: async () => (await fetchApi('/sla-policies')) ?? [],
  });
  // The services remember their alert too.
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['sla-policies'] });
    void queryClient.invalidateQueries({ queryKey: ['services'] });
  };

  const save = useMutation({
    mutationFn: (d: Draft) =>
      fetchApi(d.id ? `/sla-policies/${d.id}` : '/sla-policies', {
        method: d.id ? 'PATCH' : 'POST',
        body: JSON.stringify({
          name: d.name.trim(),
          warningThresholdMins: Number(d.warnAfter),
          breachThresholdMins: Number(d.alertAfter),
          escalationPhones: d.phones,
          serviceIds: d.serviceIds,
          isDefault: d.isDefault,
          repeatMins: Number(d.repeatMins) || null,
        }),
      }),
    onSuccess: () => {
      refresh();
      setDraft(null);
      toast.success('Alert saved');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Not saved. Please try again.'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => fetchApi(`/sla-policies/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      refresh();
      setDeleting(null);
      toast.success('Alert deleted');
    },
    onError: (err: AnyFixMe) => toast.error(err?.message || 'Not deleted. Please try again.'),
  });

  const problem = draft && Object.keys(waitAlertErrors(draft)).length > 0;
  // One alert for everything is what most businesses need, so the first one starts like that.
  const first = alerts.length === 0;
  const start = (): Draft => ({
    ...NEW_WAIT_ALERT,
    name: first ? 'Normal visits' : '',
    serviceIds: [],
    isDefault: first,
  });
  const add = (
    <Button type="button" size="sm" onClick={() => setDraft(start())}>
      <Plus className="size-3.5" />
      Add alert
    </Button>
  );

  return (
    <div className="space-y-6">
      {draft && (
        <SectionCard>
          <SectionCardHeader
            icon={<Clock strokeWidth={1.75} />}
            title={draft.id ? 'Change alert' : 'New alert'}
            description="Choose when a wait is too long, and for which services."
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!problem) save.mutate(draft);
            }}
          >
            <SectionCardBody className="space-y-5">
              <Field label="Name" required>
                <Input
                  required
                  maxLength={200}
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                  placeholder="Normal visits"
                  className="max-w-md"
                />
              </Field>
              <SwitchRow
                label="For every service"
                hint="Also for services you add later. A service with an alert of its own keeps that one."
                checked={draft.isDefault}
                onChange={(isDefault) => setDraft({ ...draft, isDefault })}
              />
              <ServicePicker
                label={draft.isDefault ? 'Always for these services (optional)' : 'Services'}
                hint="A service has one alert. Choosing it here replaces the one it had."
                services={services}
                value={draft.serviceIds}
                onChange={(serviceIds) => setDraft({ ...draft, serviceIds })}
              />
              <WaitAlertFields value={draft} onChange={(limits) => setDraft({ ...draft, ...limits })} />
            </SectionCardBody>
            <SectionCardFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setDraft(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" loading={save.isPending} disabled={!draft.name.trim() || (!draft.isDefault && draft.serviceIds.length === 0) || Boolean(problem)}>
                Save alert
              </Button>
            </SectionCardFooter>
          </form>
        </SectionCard>
      )}

      <SectionCard>
        <SectionCardHeader
          icon={<Clock strokeWidth={1.75} />}
          title="Waiting time alerts"
          description="Your team sees it when someone waits too long, so nobody is forgotten. Who gets an email about it is under Alerts and reports."
          actions={draft ? undefined : add}
        />
        <SectionCardBody className="p-0">
          {isLoading ? (
            <div className="flex justify-center py-8">
              <Spinner />
            </div>
          ) : alerts.length === 0 ? (
            <EmptyState
              icon={<Clock />}
              title="No alerts yet"
              description="Add one and choose the services it is for. For example: warn after 15 minutes, alert after 30."
            />
          ) : (
            <ul className="divide-y divide-border">
              {alerts.map((a) => (
                <li key={a.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <p className="text-sm font-semibold text-on-surface">{a.name}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="warning" size="sm">
                        Long wait after {a.warningThresholdMins} min
                      </Badge>
                      <Badge tone="danger" size="sm">
                        Alert after {a.breachThresholdMins} min
                      </Badge>
                    </div>
                    <p className="text-xs text-on-surface-variant">
                      {[
                        a.isDefault && 'Every service without an alert of its own',
                        a.services.map((s) => s.name).join(', '),
                      ]
                        .filter(Boolean)
                        .join(', and ') || 'Not used yet. Choose a service for it.'}
                      {a.repeatMins ? `. Again every ${a.repeatMins} min.` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Change ${a.name}`}
                      onClick={() =>
                        setDraft({
                          id: a.id,
                          name: a.name,
                          warnAfter: String(a.warningThresholdMins),
                          alertAfter: String(a.breachThresholdMins),
                          phones: a.escalationPhones,
                          serviceIds: a.services.map((s) => s.id),
                          isDefault: a.isDefault,
                          repeatMins: a.repeatMins ? String(a.repeatMins) : '',
                        })
                      }
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Delete ${a.name}`}
                      className="text-outline hover:bg-danger-soft hover:text-danger"
                      onClick={() => setDeleting(a)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCardBody>
      </SectionCard>

      <ConfirmModal
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        title="Delete this alert?"
        description={`Your team no longer sees long waits for the services that use "${deleting?.name}".`}
        confirmText="Delete alert"
        variant="danger"
        isLoading={remove.isPending}
      />
    </div>
  );
}
