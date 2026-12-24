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

const DONE_NOTE = {
  activate: 'Stage started',
  advance: 'Stage finished',
  skip: 'Stage skipped',
  revert: 'Stage brought back',
  redeem: 'Marked as handed over',
};

const isOpen = (s: VisitStepRow) => s.status === 'ACTIVE' || s.status === 'QUEUED';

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
      toast.success(DONE_NOTE[vars.action]);
      setStepNote('');
      invalidate();
    },
    onError: (err: unknown) => {
      toast.error(err instanceof Error ? err.message : 'That did not work. Please try again.');
    },
  });

  if (!visitId) {
    return (
      <SectionCard className="h-full flex flex-col">
        <SectionCardHeader
          icon={<FastForward className="text-primary" />}
          title="Stages"
        />
        <SectionCardBody className="flex-1 flex items-center justify-center text-xs text-on-surface-variant">
          Pick someone from the queue to see their stages.
        </SectionCardBody>
      </SectionCard>
    );
  }

  const needed = steps.filter((s) => s.status !== 'SKIPPED');
  const doneCount = needed.filter((s) => s.status === 'DONE').length;
  // Only a visit that is under way with nothing active needs a stage started by hand.
  const startable =
    activeVisit?.currentState === 'IN_SERVICE' && !steps.some(isOpen)
      ? steps.find((s) => s.status === 'PENDING' || s.status === 'LOCKED')?.id
      : undefined;

  return (
    <SectionCard className="h-full flex flex-col">
      <SectionCardHeader
        icon={<FastForward className="text-primary" />}
        title="Stages"
        description={
needed.length > 0 ? `${doneCount} of ${needed.length} done` : undefined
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
            This service has one stage. Use the buttons on the ticket.
          </p>
        ) : (
          <>
            <div className="space-y-2">
              {steps.map((step) => {
                const name =
                  step.templateStep?.name ||
                  step.templateStep?.label ||
                  step.type.replace(/_/g, ' ');
                // Waiting for a colleague to call them: this stage is next, not under way.
                const isNext = isOpen(step) && activeVisit?.currentState !== 'IN_SERVICE';
                const isActive = isOpen(step) && !isNext;
                const isDone = step.status === 'DONE';
                const isSkipped = step.status === 'SKIPPED';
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
                          <span className={cn('text-sm text-on-surface', isActive && 'font-semibold', isSkipped && 'text-on-surface-variant')}>
                            {step.stepOrder}. {name}
                          </span>
                          {(isActive || isNext || isDone || isSkipped) && (
                            <Badge size="sm" tone={isDone ? 'success' : isActive ? 'info' : 'neutral'}>
                              {isDone ? 'Done' : isActive ? 'Now' : isNext ? 'Next' : 'Skipped'}
                            </Badge>
                          )}
                        </div>
                        {locationBits.length > 0 && (
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-on-surface-variant">
                            <MapPin className="size-3 shrink-0" />
                            {locationBits.join(' · ')}
                          </p>
                        )}
                        {step.templateStep?.staffInstruction && isActive && (
                          <p className="mt-1 text-xs text-on-surface-variant">{step.templateStep.staffInstruction}</p>
                        )}
                        {isDone && step.staffNotes && (
                          <p className="mt-1 whitespace-pre-wrap text-sm text-on-surface">{step.staffNotes}</p>
                        )}
                        {step.deferredUntil && (
                          <p className="mt-1 flex items-center gap-1 text-xs text-warning font-medium">
                            <Clock className="size-3" />
                            Ready around {new Date(step.deferredUntil).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </p>
                        )}
                        {isActive && (step.quantityAllocated ?? 0) > 1 && (
                          <p className="mt-1 text-xs text-on-surface-variant">
                            {step.quantityRedeemed ?? 0} of {step.quantityAllocated} handed over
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
                          placeholder="Note for the next stage (optional)"
                          aria-label="Note for the next stage"
                          className="w-full rounded-lg border border-input bg-background px-2.5 py-2 text-base outline-none sm:text-sm focus:ring-2 focus:ring-ring/30"
                        />
                        <div className="flex flex-wrap gap-1.5">
                          {step.type === 'COLLECTION' && (step.quantityAllocated ?? 0) > 1 && (
                            <Button
                              type="button"
                              size="sm"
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
                              <PackageCheck className="size-3.5" /> Hand over one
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
                                  size="sm"
                                  variant="secondary"
                                  loading={stepAction.isPending}
                                  onClick={() =>
                                    stepAction.mutate({
                                      stepId: step.id,
                                      action: 'advance',
                                      body: { outcome: value, staffNotes: stepNote || undefined },
                                    })
                                  }
                                >
                                  <CheckCircle2 className="size-3.5" /> {label}
                                </Button>
                              );
                            })
                          ) : (
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              loading={stepAction.isPending}
                              onClick={() =>
                                stepAction.mutate({
                                  stepId: step.id,
                                  action: 'advance',
                                  body: { staffNotes: stepNote || undefined },
                                })
                              }
                            >
                              <CheckCircle2 className="size-3.5" /> Finish stage
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            loading={stepAction.isPending}
                            onClick={() =>
                              stepAction.mutate({
                                stepId: step.id,
                                action: 'skip',
                                body: { reason: stepNote || undefined },
                              })
                            }
                          >
                            <SkipForward className="size-3.5" /> Skip
                          </Button>
                        </div>
                      </div>
                    )}

                    {step.id === startable && (
                      <div className="flex gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          loading={stepAction.isPending}
                          onClick={() => stepAction.mutate({ stepId: step.id, action: 'activate' })}
                        >
                          <Play className="size-3.5" /> Start
                        </Button>
                      </div>
                    )}

                    {isSkipped && (
                      <div className="flex gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          loading={stepAction.isPending}
                          onClick={() => stepAction.mutate({ stepId: step.id, action: 'revert' })}
                        >
                          <RotateCcw className="size-3.5" /> Undo skip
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

