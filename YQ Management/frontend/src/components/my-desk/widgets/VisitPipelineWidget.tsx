import React, { useState } from 'react';
import { LoadProblem } from '@/components/offline/LoadProblem';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Clock,
  FastForward,
  Loader2,
  MapPin,
  Play,
  RotateCcw,
  SkipForward,
  PackageCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { useMyDesk } from '../MyDeskContext';
import { fetchApi } from '../../../lib/api';
import { Badge, Button, SectionCard, SectionCardBody, SectionCardHeader } from '@/components/ui';
import { cn } from '@/lib/utils';

interface VisitStepRow {
  id: string;
  stepOrder: number;
  status: string;
  type: string;
  outcome?: string | null;
  staffNotes?: string | null;
  quantityAllocated?: number | null;
  quantityRedeemed?: number | null;
  deferredUntil?: string | null;
  templateStep?: {
    name?: string;
    label?: string;
    type?: string;
    staffInstruction?: string | null;
    floorNumber?: string | null;
    roomNumber?: string | null;
    buildingWing?: string | null;
    isOptional?: boolean;
    outcomeOptions?: Array<string | { label: string; value?: string }> | null;
  } | null;
}

export const VisitPipelineWidget = () => {
  const { activeVisit, refetchVisits } = useMyDesk();
  const queryClient = useQueryClient();
  const visitId = activeVisit?.id as string | undefined;
  const [stepNote, setStepNote] = useState('');

  const { data: steps = [], isLoading, isError, refetch } = useQuery<VisitStepRow[]>({
    queryKey: ['my-desk', 'visit-steps', visitId ?? null],
    queryFn: () =>
      visitId
        ? fetchApi<VisitStepRow[]>(`/visit-steps/by-visit/${visitId}`).then((r) =>
            Array.isArray(r) ? r : [],
          )
        : Promise.resolve([]),
    enabled: Boolean(visitId),
    staleTime: 10_000,
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['my-desk', 'visit-steps', visitId ?? null] });
    refetchVisits();
  };

  const stepAction = useMutation({
    mutationFn: ({
      stepId,
      action,
      body,
    }: {
      stepId: string;
      action: 'activate' | 'advance' | 'skip' | 'revert' | 'redeem';
      body?: Record<string, unknown>;
    }) =>
      fetchApi(`/visit-steps/${stepId}/${action}`, {
        method: 'POST',
        body: body ? JSON.stringify(body) : undefined,
      }),
    onSuccess: (_res, vars) => {
      const label =
        vars.action === 'activate'
          ? 'Stage started'
          : vars.action === 'advance'
            ? 'Stage completed'
            : vars.action === 'skip'
              ? 'Stage skipped'
              : vars.action === 'revert'
                ? 'Stage restored'
                : 'Item redeemed';
      toast.success(label);
      setStepNote('');
      invalidate();
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Action failed';
      toast.error(msg);
    },
  });

  if (!visitId) {
    return (
      <SectionCard className="h-full flex flex-col">
        <SectionCardHeader
          icon={<FastForward className="text-primary" />}
          title="Live Stage Pipeline"
        />
        <SectionCardBody className="flex-1 flex items-center justify-center text-xs text-on-surface-variant">
          Select a visit to view and advance its stages.
        </SectionCardBody>
      </SectionCard>
    );
  }

  const doneCount = steps.filter((s) => s.status === 'DONE').length;
  const pct = steps.length > 0 ? Math.round((doneCount / steps.length) * 100) : 0;

  return (
    <SectionCard className="h-full flex flex-col">
      <SectionCardHeader
        icon={<FastForward className="text-primary" />}
        title="Live Stage Pipeline"
        description={
          steps.length > 0
            ? `${doneCount} of ${steps.length} complete (${pct}%)`
            : isError
              ? undefined
              : 'Single-step visit'
        }
        actions={
          steps.length > 0 ? (
            <Badge tone={pct === 100 ? 'success' : 'info'} size="sm">
              {pct}%
            </Badge>
          ) : undefined
        }
      />
      <SectionCardBody className="flex-1 overflow-y-auto space-y-2.5">
        {isLoading ? (
          <div className="flex items-center justify-center py-8 text-xs text-on-surface-variant gap-2">
            <Loader2 className="size-4 animate-spin" /> Loading stages…
          </div>
        ) : isError && steps.length === 0 ? (
          <LoadProblem what="the stages" onRetry={() => void refetch()} />
        ) : steps.length === 0 ? (
          <p className="py-6 text-center text-xs text-on-surface-variant">
            No multi-stage journey attached to this service. Use the active ticket card to complete or hold.
          </p>
        ) : (
          <>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container">
              <div
                className="h-full rounded-full bg-primary transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>

            <div className="space-y-2">
              {steps.map((step) => {
                const name =
                  step.templateStep?.name ||
                  step.templateStep?.label ||
                  step.type.replace(/_/g, ' ');
                const isActive = step.status === 'ACTIVE' || step.status === 'QUEUED';
                const isDone = step.status === 'DONE';
                const isSkipped = step.status === 'SKIPPED';
                const isPending = step.status === 'PENDING' || step.status === 'LOCKED';
                const locationBits = [
                  step.templateStep?.buildingWing,
                  step.templateStep?.floorNumber ? `Floor ${step.templateStep.floorNumber}` : null,
                  step.templateStep?.roomNumber ? `Room ${step.templateStep.roomNumber}` : null,
                ].filter(Boolean);
                const outcomes = Array.isArray(step.templateStep?.outcomeOptions)
                  ? step.templateStep.outcomeOptions
                  : [];

                return (
                  <div
                    key={step.id}
                    className={cn(
                      'rounded-xl border p-3 transition-colors space-y-2',
                      isActive
                        ? 'border-primary/40 bg-info-soft/40'
                        : isDone
                          ? 'border-border bg-surface-container-low/60'
                          : 'border-border bg-card',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-on-surface truncate">
                            {step.stepOrder}. {name}
                          </span>
                          <Badge
                            size="sm"
                            tone={
                              isDone
                                ? 'success'
                                : isActive
                                  ? 'info'
                                  : isSkipped
                                    ? 'neutral'
                                    : 'warning'
                            }
                          >
                            {step.status}
                          </Badge>
                        </div>
                        {locationBits.length > 0 && (
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-on-surface-variant">
                            <MapPin className="size-3 shrink-0" />
                            {locationBits.join(' · ')}
                          </p>
                        )}
                        {step.templateStep?.staffInstruction && isActive && (
                          <p className="mt-1 rounded-lg bg-card px-2.5 py-1.5 text-xs text-on-surface border border-border">
                            {step.templateStep.staffInstruction}
                          </p>
                        )}
                        {step.deferredUntil && (
                          <p className="mt-1 flex items-center gap-1 text-xs text-warning font-medium">
                            <Clock className="size-3" />
                            Ready around {new Date(step.deferredUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        )}
                        {typeof step.quantityAllocated === 'number' && step.quantityAllocated > 0 && (
                          <p className="mt-1 text-xs font-medium text-on-surface-variant">
                            Redeemed: {step.quantityRedeemed ?? 0} / {step.quantityAllocated}
                          </p>
                        )}
                      </div>
                    </div>

                    {isActive && (
                      <div className="space-y-2 pt-1">
                        <input
                          type="text"
                          value={stepNote}
                          onChange={(e) => setStepNote(e.target.value)}
                          placeholder="Optional handoff note for next stage..."
                          aria-label="Stage handoff note"
                          className="w-full rounded-lg border border-input bg-background px-2.5 py-1.5 text-xs outline-none focus:ring-2 focus:ring-ring/30"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {step.type === 'COLLECTION' && (
                            <Button
                              type="button"
                              size="xs"
                              variant="outline"
                              loading={stepAction.isPending}
                              onClick={() =>
                                stepAction.mutate({
                                  stepId: step.id,
                                  action: 'redeem',
                                  body: { quantity: 1, notes: stepNote || undefined },
                                })
                              }
                            >
                              <PackageCheck className="size-3" /> Redeem 1
                            </Button>
                          )}
                          {outcomes.length > 0 ? (
                            outcomes.map((o) => {
                              const label = typeof o === 'string' ? o : o.label;
                              const value = typeof o === 'string' ? o : o.value || o.label;
                              return (
                                <Button
                                  key={value}
                                  type="button"
                                  size="xs"
                                  loading={stepAction.isPending}
                                  onClick={() =>
                                    stepAction.mutate({
                                      stepId: step.id,
                                      action: 'advance',
                                      body: { outcome: value, staffNotes: stepNote || undefined },
                                    })
                                  }
                                >
                                  <CheckCircle2 className="size-3" /> {label}
                                </Button>
                              );
                            })
                          ) : (
                            <Button
                              type="button"
                              size="xs"
                              loading={stepAction.isPending}
                              onClick={() =>
                                stepAction.mutate({
                                  stepId: step.id,
                                  action: 'advance',
                                  body: { staffNotes: stepNote || undefined },
                                })
                              }
                            >
                              <CheckCircle2 className="size-3" /> Complete Stage
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="xs"
                            variant="outline"
                            loading={stepAction.isPending}
                            onClick={() =>
                              stepAction.mutate({
                                stepId: step.id,
                                action: 'skip',
                                body: { reason: stepNote || 'Skipped at station' },
                              })
                            }
                          >
                            <SkipForward className="size-3" /> Skip
                          </Button>
                        </div>
                      </div>
                    )}

                    {isPending && (
                      <div className="flex gap-1.5">
                        <Button
                          type="button"
                          size="xs"
                          variant="outline"
                          loading={stepAction.isPending}
                          onClick={() => stepAction.mutate({ stepId: step.id, action: 'activate' })}
                        >
                          <Play className="size-3" /> Start Stage
                        </Button>
                      </div>
                    )}

                    {isSkipped && (
                      <div className="flex gap-1.5">
                        <Button
                          type="button"
                          size="xs"
                          variant="ghost"
                          loading={stepAction.isPending}
                          onClick={() => stepAction.mutate({ stepId: step.id, action: 'revert' })}
                        >
                          <RotateCcw className="size-3" /> Restore Stage
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </SectionCardBody>
    </SectionCard>
  );
};

