import * as React from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ExternalLink, Pencil, Plus, Trash2, Workflow } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import { Badge, Button, EmptyState, Field, Input, Notice, Skeleton } from '@/components/ui';
import { NativeSelect, SectionHeading } from './controls';

interface Step {
  id: string;
  name: string;
  type: string;
  stepOrder: number;
  expectedDuration?: number | null;
  isOptional?: boolean;
}

const TYPE_LABEL: Record<string, string> = {
  CHECK_IN: 'Check-in',
  CHECK_OUT: 'Completed',
  SERVICE: 'Service',
  CHECKPOINT: 'Checkpoint',
  COLLECTION: 'Collection',
  WAITING_PERIOD: 'Waiting period',
  NOTIFICATION: 'Notification',
  PAYMENT: 'Payment',
  FORM: 'Form',
  ORDER: 'Order',
};

/** Types that can be added here. Payment is set in the Payments tab instead. */
const ADDABLE: string[] = ['SERVICE', 'CHECKPOINT', 'COLLECTION', 'WAITING_PERIOD', 'NOTIFICATION', 'FORM'];

const isBookend = (s: Step) => s.type === 'CHECK_IN' || s.type === 'CHECK_OUT';

interface Props {
  serviceId?: string;
  serviceName: string;
}

/**
 * The stages a customer moves through for this offering. Uses the service-flow
 * endpoints; the full journey builder stays one click away for branching and
 * the customer-facing wording of each stage.
 */
export function OfferingStagesPanel({ serviceId, serviceName }: Props) {
  const queryClient = useQueryClient();
  const queryKey = React.useMemo(() => ['service-flow-by-service', serviceId], [serviceId]);

  const {
    data: flow,
    isLoading,
    isError,
    refetch,
  } = useQuery<AnyFixMe | null>({
    queryKey,
    queryFn: () => fetchApi(`/service-flows/by-service/${serviceId}`).then((r: AnyFixMe) => r ?? null),
    enabled: Boolean(serviceId),
  });

  const steps: Step[] = React.useMemo(
    () => [...(flow?.steps ?? [])].sort((a: Step, b: Step) => a.stepOrder - b.stepOrder),
    [flow],
  );

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey });
    queryClient.invalidateQueries({ queryKey: ['service-flows'] });
  };
  const fail = (fallback: string) => (err: AnyFixMe) => toast.error(err?.message || fallback);

  const createFlow = useMutation({
    mutationFn: () =>
      fetchApi('/service-flows', {
        method: 'POST',
        body: JSON.stringify({ name: serviceName.trim() || 'Journey', serviceId }),
      }),
    onSuccess: () => {
      refresh();
      toast.success('Stages created');
    },
    onError: fail('Could not create the stages'),
  });

  const addStep = useMutation({
    mutationFn: (dto: { name: string; type: string; expectedDuration?: number }) =>
      fetchApi(`/service-flows/${flow.id}/steps`, {
        method: 'POST',
        body: JSON.stringify({ ...dto, stepOrder: steps.length + 1, trigger: 'MANUAL_STAFF' }),
      }),
    onSuccess: () => {
      refresh();
      toast.success('Stage added');
    },
    onError: fail('Could not add the stage'),
  });

  const updateStep = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: Record<string, unknown> }) =>
      fetchApi(`/service-flows/${flow.id}/steps/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
    onSuccess: () => {
      refresh();
      toast.success('Stage updated');
    },
    onError: fail('Could not update the stage'),
  });

  const removeStep = useMutation({
    mutationFn: (id: string) => fetchApi(`/service-flows/${flow.id}/steps/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      refresh();
      toast.success('Stage removed');
    },
    onError: fail('Could not remove the stage'),
  });

  const reorder = useMutation({
    mutationFn: (orderedStepIds: string[]) =>
      fetchApi(`/service-flows/${flow.id}/steps/reorder`, {
        method: 'POST',
        body: JSON.stringify({ orderedStepIds }),
      }),
    onSuccess: refresh,
    onError: fail('Could not reorder the stages'),
  });

  const move = (index: number, dir: -1 | 1) => {
    const next = [...steps];
    const target = index + dir;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    reorder.mutate(next.map((s) => s.id));
  };

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [editName, setEditName] = React.useState('');
  const [editDuration, setEditDuration] = React.useState('');
  const [editType, setEditType] = React.useState('SERVICE');
  const [editOptional, setEditOptional] = React.useState(false);
  const [confirmRemoveId, setConfirmRemoveId] = React.useState<string | null>(null);

  const [newName, setNewName] = React.useState('');
  const [newType, setNewType] = React.useState('SERVICE');
  const [newDuration, setNewDuration] = React.useState('');
  const [newError, setNewError] = React.useState<string | undefined>();

  const startEdit = (s: Step) => {
    setEditingId(s.id);
    setEditName(s.name);
    setEditDuration(s.expectedDuration ? String(s.expectedDuration) : '');
    setEditType(s.type);
    setEditOptional(Boolean(s.isOptional));
  };

  const saveEdit = (s: Step) => {
    if (!editName.trim()) return;
    const dto: Record<string, unknown> = { name: editName.trim(), isOptional: editOptional };
    if (editDuration.trim() && /^\d+$/.test(editDuration)) dto.expectedDuration = Number(editDuration);
    if (!isBookend(s) && s.type !== 'PAYMENT' && editType !== s.type) dto.type = editType;
    updateStep.mutate({ id: s.id, dto }, { onSuccess: () => setEditingId(null) });
  };

  const submitNew = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      setNewError('Name the stage.');
      return;
    }
    if (newDuration.trim() && !/^\d+$/.test(newDuration)) {
      setNewError('Duration is a whole number of minutes.');
      return;
    }
    setNewError(undefined);
    addStep.mutate(
      {
        name: newName.trim(),
        type: newType,
        ...(newDuration.trim() ? { expectedDuration: Number(newDuration) } : {}),
      },
      {
        onSuccess: () => {
          setNewName('');
          setNewDuration('');
        },
      },
    );
  };

  if (!serviceId) {
    return (
      <EmptyState
        icon={<Workflow />}
        title="Save the offering first"
        description="Stages are the steps a customer moves through, such as check-in, service and completion. You can design them as soon as the offering exists."
      />
    );
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true" aria-label="Loading stages">
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
        <Skeleton className="h-14" />
      </div>
    );
  }

  if (isError) {
    return (
      <Notice
        tone="danger"
        title="Could not load the stages"
        action={
          <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
            Try again
          </Button>
        }
      >
        Check your connection and try again.
      </Notice>
    );
  }

  if (!flow) {
    return (
      <EmptyState
        icon={<Workflow />}
        title="No stages yet"
        description="Without stages, customers go straight from waiting to done. Add stages when they need to pass through several steps, such as triage then consultation."
        action={
          <Button type="button" loading={createFlow.isPending} onClick={() => createFlow.mutate()}>
            <Plus className="size-4" aria-hidden /> Create stages
          </Button>
        }
      />
    );
  }

  const busy = reorder.isPending || removeStep.isPending || updateStep.isPending;

  return (
    <div className="flex flex-col gap-5">
      <SectionHeading
        title="Customer journey"
        description="Customers move through these stages in order. Check-in and Completed are always present."
        action={
          <Link
            href={`/dashboard/journeys/${flow.id}`}
            target="_blank"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
          >
            Full journey builder <ExternalLink className="size-3.5" aria-hidden />
          </Link>
        }
      />

      <ol className="flex flex-col gap-2" aria-label="Stages in order">
        {steps.map((s, index) => {
          const locked = isBookend(s);
          const editing = editingId === s.id;
          return (
            <li key={s.id} className="rounded-xl border border-border bg-card">
              {editing ? (
                <form
                  className="flex flex-col gap-3 p-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveEdit(s);
                  }}
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_9rem]">
                    <Field label="Stage name" required error={!editName.trim() ? 'Name the stage.' : undefined}>
                      <Input value={editName} onChange={(e) => setEditName(e.target.value)} autoFocus />
                    </Field>
                    <Field label="Minutes">
                      <Input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={editDuration}
                        onChange={(e) => setEditDuration(e.target.value)}
                      />
                    </Field>
                  </div>
                  {!locked && s.type !== 'PAYMENT' && (
                    <Field label="Type">
                      <NativeSelect value={editType} onChange={(e) => setEditType(e.target.value)} className="max-w-xs">
                        {Array.from(new Set([s.type, ...ADDABLE])).map((t) => (
                          <option key={t} value={t}>
                            {TYPE_LABEL[t] ?? t}
                          </option>
                        ))}
                      </NativeSelect>
                    </Field>
                  )}
                  {!locked && (
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-on-surface">
                      <input
                        type="checkbox"
                        className="size-4"
                        checked={editOptional}
                        onChange={(e) => setEditOptional(e.target.checked)}
                      />
                      Customers can skip this stage
                    </label>
                  )}
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="ghost" size="sm" onClick={() => setEditingId(null)}>
                      Cancel
                    </Button>
                    <Button type="submit" size="sm" loading={updateStep.isPending} disabled={!editName.trim()}>
                      Save stage
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="flex items-center gap-3 px-4 py-3">
                  <span
                    aria-hidden
                    className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-container text-xs font-semibold text-on-surface-variant"
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-on-surface">{s.name}</p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                      <Badge size="sm" tone={locked ? 'neutral' : 'info'}>
                        {TYPE_LABEL[s.type] ?? s.type}
                      </Badge>
                      {s.expectedDuration ? <span>{s.expectedDuration} min</span> : null}
                      {s.isOptional ? <span>Skippable</span> : null}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    {s.type !== 'CHECK_OUT' && (
                      <>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Move ${s.name} up`}
                          disabled={busy || index === 0}
                          onClick={() => move(index, -1)}
                        >
                          <ArrowUp className="size-4" aria-hidden />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Move ${s.name} down`}
                          disabled={busy || index >= steps.length - 2}
                          onClick={() => move(index, 1)}
                        >
                          <ArrowDown className="size-4" aria-hidden />
                        </Button>
                      </>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Edit ${s.name}`}
                      disabled={busy}
                      onClick={() => startEdit(s)}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </Button>
                    {s.type !== 'CHECK_OUT' &&
                      (confirmRemoveId === s.id ? (
                        <>
                          <Button
                            type="button"
                            variant="destructive-soft"
                            size="sm"
                            loading={removeStep.isPending}
                            onClick={() => removeStep.mutate(s.id, { onSettled: () => setConfirmRemoveId(null) })}
                          >
                            Remove
                          </Button>
                          <Button type="button" variant="ghost" size="sm" onClick={() => setConfirmRemoveId(null)}>
                            Keep
                          </Button>
                        </>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Remove ${s.name}`}
                          disabled={busy}
                          onClick={() => setConfirmRemoveId(s.id)}
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </Button>
                      ))}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <form onSubmit={submitNew} className="flex flex-col gap-3 rounded-xl border border-dashed border-border p-4" noValidate>
        <p className="text-sm font-semibold text-on-surface">Add a stage</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_11rem_7rem]">
          <Field label="Name" error={newError}>
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Triage"
              autoComplete="off"
            />
          </Field>
          <Field label="Type">
            <NativeSelect value={newType} onChange={(e) => setNewType(e.target.value)}>
              {ADDABLE.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Minutes">
            <Input
              type="number"
              inputMode="numeric"
              min={0}
              value={newDuration}
              onChange={(e) => setNewDuration(e.target.value)}
              placeholder="Optional"
            />
          </Field>
        </div>
        <div className="flex justify-end">
          <Button type="submit" variant="secondary" size="sm" loading={addStep.isPending}>
            <Plus className="size-4" aria-hidden /> Add stage
          </Button>
        </div>
      </form>

      <p className="text-xs text-on-surface-variant">
        When payment is collected is set in the Payments tab, not as a stage.
      </p>
    </div>
  );
}
