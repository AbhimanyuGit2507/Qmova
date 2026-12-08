import React, { useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import AdminLayout from '../../../components/AdminLayout';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../../lib/api';
import {
  Plus,
  Copy,
  Edit2,
  Trash2,
  Workflow,
  AlertCircle,
  Link2,
  ChevronRight,
  Layers,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, EmptyState, SectionCard, SectionCardBody, Skeleton } from '../../../components/ui';
import { CreateJourneyModal } from '../../../components/modals/CreateJourneyModal';
import { ConfirmModal } from '../../../components/modals/ConfirmModal';
import { cn } from '../../../lib/utils';

export default function JourneysIndex() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [deleteFlowId, setDeleteFlowId] = useState<string | null>(null);
  const [duplicateFlowId, setDuplicateFlowId] = useState<string | null>(null);

  const { data: flows = [], isLoading: flowsLoading } = useQuery({
    queryKey: ['service-flows'],
    queryFn: () => fetchApi('/service-flows'),
  });

  const { data: services = [], isLoading: servicesLoading } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service'),
  });

  const isLoading = flowsLoading || servicesLoading;

  const deleteMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/service-flows/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Journey deleted');
      queryClient.invalidateQueries({ queryKey: ['service-flows'] });
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/service-flows/${id}/duplicate`, { method: 'POST' }),
    onSuccess: (data) => {
      toast.success('Journey duplicated');
      queryClient.invalidateQueries({ queryKey: ['service-flows'] });
      router.push(`/dashboard/journeys/${data.id}`);
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      fetchApi(`/service-flows/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      }),
    onSuccess: (_, vars) => {
      toast.success(vars.isActive ? 'Journey published' : 'Journey paused');
      queryClient.invalidateQueries({ queryKey: ['service-flows'] });
    },
    onError: (err: Error) => toast.error(err?.message || 'Failed to update status'),
  });

  const getServiceForFlow = (serviceId: string) =>
    (services as AnyFixMe[]).find((s: AnyFixMe) => s.id === serviceId);

  const linkedServiceIds = new Set<string>(
    (flows as AnyFixMe[]).map((f: AnyFixMe) => f.serviceId).filter(Boolean),
  );
  const unlinkedServicesCount = (services as AnyFixMe[]).filter((s: AnyFixMe) => !linkedServiceIds.has(s.id)).length;

  const linkedFlows = (flows as AnyFixMe[]).filter((f: AnyFixMe) => f.serviceId);
  const orphanFlows = (flows as AnyFixMe[]).filter((f: AnyFixMe) => !f.serviceId);

  return (
    <AdminLayout pageTitle="Journeys" pageSubtitle="Define multi-step customer execution flows for your offerings">
      <Head>
        <title>Journeys | Qmova</title>
      </Head>

      <div className="w-full space-y-4">
        <h1 className="sr-only">Journeys</h1>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-on-surface-variant">
            Define multi-step customer execution flows for your offerings.
          </p>
          <Button
            type="button"
            size="sm"
            onClick={() => setIsCreateModalOpen(true)}
            disabled={unlinkedServicesCount === 0 && !isLoading}
            title={unlinkedServicesCount === 0 ? 'All services already have a journey' : 'Create a new journey'}
          >
            <Plus className="size-4" />
            New Journey
          </Button>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-48 w-full rounded-xl" />
            ))}
          </div>
        ) : (flows as AnyFixMe[]).length === 0 ? (
          <EmptyState
            icon={<Workflow className="size-6" />}
            title="No Journeys Yet"
            description="A journey defines the stages a customer moves through from check-in to completion. Each offering can have one journey."
            action={
              (services as AnyFixMe[]).length === 0 ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => router.push('/dashboard/settings/operations?tab=services')}
                >
                  Create an offering first <ChevronRight className="size-4" />
                </Button>
              ) : (
                <Button type="button" size="sm" onClick={() => setIsCreateModalOpen(true)}>
                  Build your first journey <ChevronRight className="size-4" />
                </Button>
              )
            }
          />
        ) : (
          <div className="space-y-8">
            {linkedFlows.length > 0 && (
              <section className="space-y-3">
                <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                  <Link2 className="size-3.5" />
                  Active Journeys ({linkedFlows.length})
                </h2>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {linkedFlows.map((flow: AnyFixMe) => {
                    const service = getServiceForFlow(flow.serviceId);
                    const customStepCount = (flow.steps || []).filter((s: AnyFixMe) => !s.isSystem).length;
                    return (
                      <JourneyCard
                        key={flow.id}
                        flow={flow}
                        service={service}
                        customStepCount={customStepCount}
                        onEdit={() => router.push(`/dashboard/journeys/${flow.id}`)}
                        onToggleActive={() =>
                          toggleActiveMutation.mutate({ id: flow.id, isActive: flow.isActive === false })
                        }
                        onDuplicate={() => setDuplicateFlowId(flow.id)}
                        onDelete={() => setDeleteFlowId(flow.id)}
                      />
                    );
                  })}
                </div>
              </section>
            )}

            {orphanFlows.length > 0 && (
              <section className="space-y-3">
                <div>
                  <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-warning">
                    <AlertCircle className="size-3.5" />
                    Unlinked Drafts ({orphanFlows.length})
                  </h2>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    These journeys are not linked to any service and won&apos;t be triggered for customers. Open them and use Settings to link a service.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {orphanFlows.map((flow: AnyFixMe) => {
                    const customStepCount = (flow.steps || []).filter((s: AnyFixMe) => !s.isSystem).length;
                    return (
                      <JourneyCard
                        key={flow.id}
                        flow={flow}
                        service={null}
                        customStepCount={customStepCount}
                        onEdit={() => router.push(`/dashboard/journeys/${flow.id}`)}
                        onToggleActive={() =>
                          toggleActiveMutation.mutate({ id: flow.id, isActive: flow.isActive === false })
                        }
                        onDuplicate={() => setDuplicateFlowId(flow.id)}
                        onDelete={() => setDeleteFlowId(flow.id)}
                      />
                    );
                  })}
                </div>
              </section>
            )}

            {unlinkedServicesCount > 0 && (
              <section className="space-y-3">
                <h2 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                  <Layers className="size-3.5" />
                  Services Without a Journey ({unlinkedServicesCount})
                </h2>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {(services as AnyFixMe[])
                    .filter((s: AnyFixMe) => !linkedServiceIds.has(s.id))
                    .map((svc: AnyFixMe) => (
                      <button
                        key={svc.id}
                        type="button"
                        onClick={() => setIsCreateModalOpen(true)}
                        className="group flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border bg-card p-4 text-left transition-colors hover:border-primary/50 hover:bg-primary/5"
                      >
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-on-surface-variant transition-colors group-hover:border-primary/30 group-hover:bg-primary/10 group-hover:text-primary">
                          <Plus className="size-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-on-surface">{svc.name}</div>
                          <div className="mt-0.5 text-xs text-on-surface-variant">Add journey →</div>
                        </div>
                      </button>
                    ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      <CreateJourneyModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
      />

      <ConfirmModal
        isOpen={!!deleteFlowId}
        onClose={() => setDeleteFlowId(null)}
        onConfirm={async () => {
          if (!deleteFlowId) return;
          await deleteMutation.mutateAsync(deleteFlowId);
          setDeleteFlowId(null);
        }}
        title="Delete Journey"
        description="Are you sure you want to delete this customer journey? This action cannot be undone."
        confirmText="Delete Journey"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />

      <ConfirmModal
        isOpen={!!duplicateFlowId}
        onClose={() => setDuplicateFlowId(null)}
        onConfirm={async () => {
          if (!duplicateFlowId) return;
          await duplicateMutation.mutateAsync(duplicateFlowId);
          setDuplicateFlowId(null);
        }}
        title="Duplicate Journey"
        description="Create a clone of this journey with all its steps and configuration?"
        confirmText="Duplicate"
        variant="primary"
        isLoading={duplicateMutation.isPending}
      />
    </AdminLayout>
  );
}

function JourneyCard({
  flow,
  service,
  customStepCount,
  onEdit,
  onToggleActive,
  onDuplicate,
  onDelete,
}: {
  flow: AnyFixMe;
  service: AnyFixMe;
  customStepCount: number;
  onEdit: () => void;
  onToggleActive: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const isDraft = !service;
  const isPaused = flow.isActive === false;

  return (
    <SectionCard
      onClick={onEdit}
      className={cn(
        'group relative flex cursor-pointer flex-col overflow-hidden transition-colors hover:border-primary/40',
        isDraft && 'border-warning/40',
      )}
    >
      <SectionCardBody className="flex-1 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-3">
            <div
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-lg border',
                isDraft
                  ? 'border-border bg-muted text-on-surface-variant'
                  : 'border-primary/20 bg-primary/10 text-primary',
              )}
            >
              <Workflow className="size-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h3 className="truncate text-sm font-semibold leading-tight text-on-surface">{flow.name}</h3>
              {flow.description && (
                <p className="mt-0.5 line-clamp-1 text-xs text-on-surface-variant">{flow.description}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {isPaused && (
              <Badge tone="neutral" size="sm">
                Paused
              </Badge>
            )}
            {isDraft && (
              <Badge tone="warning" size="sm">
                <AlertCircle className="size-3" />
                Unlinked
              </Badge>
            )}
          </div>
        </div>

        <div>
          {service ? (
            <Badge tone="info" size="sm">
              <Link2 className="size-3" />
              {service.name}
            </Badge>
          ) : (
            <Badge tone="warning" size="sm">
              <AlertCircle className="size-3" />
              No service linked
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-4 text-xs text-on-surface-variant tabular-nums">
          <span>
            <span className="font-semibold text-on-surface">{customStepCount}</span> custom stage
            {customStepCount !== 1 ? 's' : ''}
          </span>
          <span>
            <span className="font-semibold text-on-surface">{(flow.steps || []).length}</span> total
          </span>
        </div>
      </SectionCardBody>

      <div className="flex items-center justify-between border-t border-border bg-muted/30 px-5 py-2.5">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onEdit();
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-primary transition-colors hover:opacity-80"
        >
          <Edit2 className="size-3.5" />
          Open Editor
        </button>
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={onToggleActive}
            title={isPaused ? 'Publish journey' : 'Pause journey'}
          >
            {isPaused ? 'Publish' : 'Pause'}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onDuplicate}
            title="Duplicate"
            aria-label="Duplicate"
          >
            <Copy className="size-3.5" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            onClick={onDelete}
            title="Delete"
            aria-label="Delete"
            className="hover:bg-danger-soft hover:text-danger"
          >
            <Trash2 className="size-3.5" />
          </Button>
        </div>
      </div>
    </SectionCard>
  );
}
