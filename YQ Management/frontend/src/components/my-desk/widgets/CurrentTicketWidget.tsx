import { partyText } from '@/components/live-board/board-model';
import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../../AuthContext';
import { useMyDesk } from '../MyDeskContext';
import { fetchApi } from '../../../lib/api';
import { DeskAnswers } from '../DeskAnswers';
import { DeskBill } from '../DeskBill';
import { useDeskVisits } from '../queries';
import { useNow } from '@/lib/use-now';
import { toast } from 'sonner';
import { Phone, Clock, CheckCircle2, UserCheck, Play, RefreshCw, Megaphone } from 'lucide-react';
import { Badge, Button, EmptyState, Notice, Skeleton, StatusBadge } from '@/components/ui';
import { useIndustry } from '@/hooks/useIndustry';
import { deskState } from '../../../lib/called';
import { SavedPrescription } from '../../visit-sheet/SavedRecords';
import { getStepProgression, getTriageBadge } from '../../visit-sheet/helpers';
import { LoadProblem } from '../../offline/LoadProblem';
import { pendingState } from '@/lib/offline/action-queue';
import { QUEUED_NOTE, sendOrQueue } from '@/lib/offline/sync';

const errorMessage = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

const formatWaitDuration = (isoString: string | undefined, now: number) => {
  if (!isoString) return '0m';
  const mins = Math.max(0, Math.floor((now - new Date(isoString).getTime()) / 60000));
  return mins < 60 ? `${mins}m` : `${Math.floor(mins / 60)}h ${mins % 60}m`;
};

const PANEL = 'flex h-full flex-col rounded-xl border border-border bg-card p-5 text-card-foreground shadow-sm';

export const CurrentTicketWidget = () => {
  const { activeVisit, setActiveVisit, hasUnsavedText, refetchVisits, completeVisitWithPaymentCheck, finishStage } = useMyDesk();
  const [actionLoading, setActionLoading] = useState(false);
  // Which visit is being asked about, so a question never carries over to the next one.
  const [asking, setAsking] = useState<{ visitId: string; what: 'no-show' | 'finish' } | null>(null);
  const now = useNow();
  const { data: visits, isLoading: loading, unavailable, refetch } = useDeskVisits();

  const { user } = useAuth();
  const industry = useIndustry();
  const myId = user?.id || user?.userId;
  /** The visit this desk proposed itself, as opposed to one picked by hand. */
  const suggested = useRef<string | null>(null);
  const activeId = activeVisit?.id;
  const confirmingNoShow = asking?.what === 'no-show' && asking.visitId === activeId;
  const finishingEarly = asking?.what === 'finish' && asking.visitId === activeId;
  const ask = (what: 'no-show' | 'finish') => activeId && setAsking({ visitId: activeId, what });
  const who = activeVisit?.customerName || activeVisit?.customer?.name;
  const progress = getStepProgression(activeVisit);
  const stage = progress.current;

  // Keep the desk's current ticket in step with the queue: refresh it while
  // it is still active, otherwise pick the one that needs attention first.
  useEffect(() => {
    if (!visits) return;
    const current = activeId ? visits.find((v) => v.id === activeId) : undefined;
    // A suggestion nobody has acted on follows the front of the line.
    const onlySuggested = suggested.current === activeId && current && deskState(current) === 'WAITING';
    if (current && !(onlySuggested && !hasUnsavedText)) {
      setActiveVisit(current);
      return;
    }
    const serving = visits.filter((v) => v.currentState === 'IN_SERVICE');
    const next =
      serving.find((v) => !v.operatorId || v.operatorId === myId) ||
      visits.find((v) => deskState(v) === 'CALLED') ||
      visits.find((v) => v.currentState !== 'IN_SERVICE') ||
      serving[0] ||
      null;
    suggested.current = next?.id ?? null;
    setActiveVisit(next, { auto: true });
  }, [visits, activeId, setActiveVisit, hasUnsavedText, myId]);

  /** Sends the action, or keeps it on this device when there is no connection. */
  const act = async (type: 'call' | 'start' | 'no-show', send: () => Promise<unknown>) => {
    if (!activeVisit) return 'none' as const;
    const label = activeVisit.displayId || activeVisit.ticketNumber || activeVisit.tokenNumber || 'ticket';
    const outcome = await sendOrQueue(type, activeVisit, label, send);
    if (!outcome.queued) return 'sent' as const;
    toast.info(QUEUED_NOTE);
    return 'queued' as const;
  };

  // Re-read the queue first, so the ticket just finished is not picked again.
  const settle = async () => {
    await refetch();
    setActiveVisit(null);
    refetchVisits();
  };

  /** Shows the next person. This one keeps their place in the line. */
  const skip = () => {
    const list = visits ?? [];
    const at = list.findIndex((v) => v.id === activeId);
    const next = [...list.slice(at + 1), ...list.slice(0, Math.max(0, at))][0];
    if (!next) return;
    toast.info(`${who || 'They'} kept their place in the line.`);
    setActiveVisit(next);
  };

  const run = async (action: () => Promise<void>, failure: string) => {
    setActionLoading(true);
    try {
      await action();
    } catch (err) {
      toast.error(errorMessage(err, failure));
    } finally {
      setActionLoading(false);
    }
  };

  const handleStart = () =>
    run(async () => {
      if (!activeVisit) return;
      const sent = await act('start', () => fetchApi(`/visits/${activeVisit.id}/start`, { method: 'POST' }));
      if (sent !== 'sent') return;
      toast.success('Visit started');
      // Re-read the desk queue: a cached row would put the old state back.
      await refetch();
      refetchVisits();
    }, 'Failed to start visit');

  const handleCall = () =>
    run(async () => {
      if (!activeVisit) return;
      const sent = await act('call', () => fetchApi(`/visits/${activeVisit.id}/announce`, { method: 'POST' }));
      if (sent !== 'sent') return;
      toast.success(`${who || 'Customer'} has been called`);
      await refetch();
      refetchVisits();
    }, 'Failed to announce call');

  const handleComplete = () =>
    run(async () => {
      if (activeVisit) await completeVisitWithPaymentCheck(activeVisit);
    }, 'Failed to complete ticket');

  const handleFinishStage = (outcome?: string) =>
    run(async () => {
      if (activeVisit && stage?.id) await finishStage(activeVisit, stage.id, outcome);
    }, 'Could not finish this stage');

  const handleNoShow = () =>
    run(async () => {
      if (!activeVisit) return;
      const sent = await act('no-show', () => fetchApi(`/visits/${activeVisit.id}/no-show`, { method: 'POST' }));
      if (sent !== 'sent') {
        setAsking(null);
        return;
      }
      toast.info('Marked as no-show');
      setAsking(null);
      await settle();
    }, 'Failed to mark as no-show');

  if (loading && !activeVisit) {
    return (
      <div className={PANEL} aria-busy="true">
        <div className="space-y-4">
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-20 w-full" />
        </div>
      </div>
    );
  }

  if (!activeVisit && unavailable) {
    return (
      <div className={PANEL}>
        <LoadProblem what="your queue" onRetry={() => void refetch()} />
      </div>
    );
  }

  if (!activeVisit) {
    return (
      <div className={PANEL}>
        <EmptyState
          icon={<UserCheck aria-hidden />}
          title="Desk ready"
          description="Nobody is waiting for you."
          action={
            <Button variant="secondary" size="sm" onClick={() => refetch()}>
              <RefreshCw className="size-3.5" aria-hidden />
              Check queue
            </Button>
          }
        />
      </div>
    );
  }

  const pending = pendingState(activeVisit);
  const urgent = getTriageBadge(activeVisit);
  const isServing = activeVisit.currentState === 'IN_SERVICE';
  const isCalled = deskState(activeVisit) === 'CALLED';
  const outcomes = ((stage?.templateStep?.outcomeOptions ?? []) as Array<string | { label: string; value?: string }>).map((o) =>
    typeof o === 'string' ? { label: o, value: o } : { label: o.label, value: o.value || o.label },
  );
  const phone = activeVisit.phone || activeVisit.customer?.phone;

  return (
    <div className={PANEL}>
      <div className="flex-1">
        <div className="mb-4 flex items-start justify-between">
          <div>
            <span className="text-label-caps text-on-surface-variant">Current ticket</span>
            <div className="mt-1 flex items-center gap-2">
              <span className="whitespace-nowrap text-headline-lg font-bold tabular-nums tracking-tight">
                {activeVisit.displayId || activeVisit.ticketNumber || activeVisit.tokenNumber || '--'}
              </span>
              <StatusBadge status={deskState(activeVisit)} />
              {urgent && (
                <Badge tone={urgent.tone} variant={urgent.variant}>
                  {urgent.label}
                </Badge>
              )}
              {pending && (
                <Badge tone={pending.refused ? 'danger' : 'warning'}>
                  {pending.refused ? 'Not applied, needs a look' : 'Waiting to send'}
                </Badge>
              )}
            </div>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="Refresh ticket" onClick={() => refetch()}>
            <RefreshCw className="size-4" aria-hidden />
          </Button>
        </div>

        <div className="mb-4 space-y-3">
          <div className="rounded-lg border border-border bg-surface-container-low p-3">
            <p className="text-body-sm text-on-surface-variant">{industry.visitorLabel}</p>
            <p className="truncate text-body-lg font-bold">
              {who || 'Walk-in guest'}
            </p>
            {phone && (
              <p className="mt-1 flex items-center gap-1.5 text-body-sm text-on-surface-variant">
                <Phone className="size-3" aria-hidden />
                {phone}
              </p>
            )}
          </div>

          <dl className="grid grid-cols-2 gap-2 text-body-sm">
            <div className="rounded-lg bg-surface-container-low p-2.5">
              <dt className="mb-0.5 text-on-surface-variant">Service</dt>
              <dd className="block truncate font-semibold">{activeVisit.service?.name || 'Standard service'}{partyText(activeVisit)}</dd>
            </div>
            <div className="rounded-lg bg-surface-container-low p-2.5">
              <dt className="mb-0.5 flex items-center gap-1 text-on-surface-variant">
                <Clock className="size-3" aria-hidden /> {isServing ? 'In service for' : 'Waited'}
              </dt>
              <dd className="font-semibold tabular-nums">
                {formatWaitDuration((isServing && activeVisit.serviceStart) || activeVisit.waitingStart || activeVisit.createdAt, now)}
              </dd>
            </div>
            {(isServing || progress.activeIndex > 0) && progress.totalSteps > 1 && stage && (
              <div className="col-span-2 rounded-lg bg-surface-container-low p-2.5">
                <dt className="mb-0.5 text-on-surface-variant">
                  Stage {progress.activeIndex + 1} of {progress.totalSteps}
                </dt>
                <dd className="font-semibold">{stage.name}</dd>
                {stage.templateStep?.staffInstruction && (
                  <dd className="mt-1 text-on-surface-variant">{stage.templateStep.staffInstruction}</dd>
                )}
              </div>
            )}
          </dl>

          <DeskAnswers key={`answers-${activeVisit.id}`} visitId={activeVisit.id} />
          {isServing && stage?.type === 'COLLECTION' && industry.id === 'healthcare' && (
            <SavedPrescription key={activeVisit.id} visitId={activeVisit.id} />
          )}
          {isServing && <DeskBill key={activeVisit.id} visit={activeVisit} />}

          {activeVisit.metadata?.runningLate?.minutes && (
            <Notice tone="info" title={`They say they are ${activeVisit.metadata.runningLate.minutes} min late`} role="status">
              They told us from their ticket.
            </Notice>
          )}

          {activeVisit.notes && (
            <Notice tone="warning" title="Notes" role="note">
              <span className="line-clamp-2">{activeVisit.notes}</span>
            </Notice>
          )}
        </div>
      </div>

      <div className="space-y-2 border-t border-border pt-3">
        {isServing && stage?.id && (progress.openSteps > 1 || outcomes.length > 0) ? (
          finishingEarly ? (
            <div role="alertdialog" aria-label="Finish the whole visit" className="space-y-2">
              <p className="text-body-sm">
                {progress.openSteps} stages are still open. Finish the whole visit anyway?
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" onClick={() => setAsking(null)} disabled={actionLoading}>
                  Keep going
                </Button>
                <Button onClick={handleComplete} loading={actionLoading}>
                  Finish visit
                </Button>
              </div>
            </div>
          ) : (
            <>
              {outcomes.length > 0 ? (
                <div role="group" aria-label={`Result of ${stage.name}`} className="grid grid-cols-2 gap-2">
                  {outcomes.map((o) => (
                    <Button key={o.value} variant="secondary" onClick={() => handleFinishStage(o.value)} loading={actionLoading}>
                      {o.label}
                    </Button>
                  ))}
                </div>
              ) : (
                <Button block onClick={() => handleFinishStage()} loading={actionLoading}>
                  <CheckCircle2 className="size-4" aria-hidden />
                  Finish this stage
                </Button>
              )}
              {progress.next && (
                <p className="text-center text-body-sm text-on-surface-variant">
                  {outcomes.length > 0 ? 'Usually next' : 'Next'}: {progress.next.name}
                </p>
              )}
            </>
          )
        ) : isServing ? (
          <Button block onClick={handleComplete} loading={actionLoading}>
            <CheckCircle2 className="size-4" aria-hidden />
            Complete service
          </Button>
        ) : isCalled ? (
          <Button block onClick={handleStart} loading={actionLoading}>
            <Play className="size-4" aria-hidden />
            Start service
          </Button>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={handleCall} loading={actionLoading}>
              <Megaphone className="size-4" aria-hidden />
              Call
            </Button>
            <Button onClick={handleStart} loading={actionLoading}>
              <Play className="size-4" aria-hidden />
              Start service
            </Button>
          </div>
        )}

        {confirmingNoShow ? (
          <div role="alertdialog" aria-label="Confirm no-show" className="flex items-center gap-2">
            <span className="flex-1 text-body-sm text-on-surface-variant">Mark as no-show?</span>
            <Button variant="ghost" size="sm" onClick={() => setAsking(null)} disabled={actionLoading}>
              Keep
            </Button>
            <Button variant="destructive" size="sm" onClick={handleNoShow} loading={actionLoading}>
              No-show
            </Button>
          </div>
        ) : (
          <div className="flex gap-2">
            {!isServing && (
              <Button
                variant="destructive-soft"
                size="sm"
                className="flex-1"
                onClick={() => ask('no-show')}
                disabled={actionLoading}
              >
                No-show
              </Button>
            )}
            {isServing && progress.openSteps > 1 && !finishingEarly && (
              <Button variant="ghost" size="sm" className="flex-1" onClick={() => ask('finish')} disabled={actionLoading}>
                Finish whole visit
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="flex-1"
              onClick={skip}
              disabled={actionLoading || (visits?.length ?? 0) < 2}
            >
              Skip for now
            </Button>
          </div>
        )}
      </div>
    </div>
  );
};
