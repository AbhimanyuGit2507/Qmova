import React, { useEffect, useState } from 'react';
import { useMyDesk } from '../MyDeskContext';
import { fetchApi, ApiError } from '../../../lib/api';
import { useDeskVisits } from '../queries';
import { useNow } from '@/lib/use-now';
import { toast } from 'sonner';
import { Phone, Clock, CheckCircle2, UserCheck, Play, RefreshCw, Megaphone } from 'lucide-react';
import { Badge, Button, EmptyState, Notice, Skeleton, StatusBadge } from '@/components/ui';
import { deskState } from '../../../lib/called';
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
  const { activeVisit, setActiveVisit, hasUnsavedText, refetchVisits } = useMyDesk();
  const [actionLoading, setActionLoading] = useState(false);
  const [confirmingNoShow, setConfirmingNoShow] = useState(false);
  // Set when completing is blocked by an unpaid balance (HTTP 402).
  const [payDue, setPayDue] = useState<{ amountCents: number; currency: string } | null>(null);
  const now = useNow();
  const { data: visits, isLoading: loading, unavailable, refetch } = useDeskVisits();

  // Keep the desk's current ticket in step with the queue: refresh it while
  // it is still active, otherwise pick the one that needs attention first.
  const activeId = activeVisit?.id;
  // A payment prompt belongs to one ticket: drop it when the ticket changes.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset per ticket
    setPayDue(null);
  }, [activeId]);
  useEffect(() => {
    if (!visits) return;
    const current = activeId ? visits.find((v) => v.id === activeId) : undefined;
    if (current) {
      setActiveVisit(current);
      return;
    }
    const next =
      visits.find((v) => v.currentState === 'IN_SERVICE') ||
      visits.find((v) => deskState(v) === 'CALLED') ||
      visits[0] ||
      null;
    setActiveVisit(next, { auto: true });
  }, [visits, activeId, setActiveVisit, hasUnsavedText]);

  /** Sends the action, or keeps it on this device when there is no connection. */
  const act = async (type: 'call' | 'start' | 'complete' | 'no-show', send: () => Promise<unknown>) => {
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

  const skip = () => {
    if (!activeId) return;
    void run(async () => {
      await fetchApi(`/visits/${activeId}/skip`, { method: 'POST' });
      toast.success('Ticket moved to missed / skipped');
      await settle();
    }, 'Failed to skip ticket');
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
      toast.success('Customer called to counter');
      await refetch();
      refetchVisits();
    }, 'Failed to announce call');

  const handleComplete = () =>
    run(async () => {
      if (!activeVisit) return;
      try {
        const sent = await act('complete', () =>
          fetchApi(`/visits/${activeVisit.id}/complete`, { method: 'POST', expectedStatuses: [402] }),
        );
        if (sent !== 'sent') return;
      } catch (err) {
        if (err instanceof ApiError && err.status === 402) {
          // Unpaid: offer to take the payment here instead of a dead end.
          const d = err.details ?? {};
          setPayDue({ amountCents: Number(d.amountDue) || 0, currency: d.currency || 'ZAR' });
          return;
        }
        throw err;
      }
      setPayDue(null);
      toast.success('Ticket completed');
      await settle();
    }, 'Failed to complete ticket');

  const handleRecordPayment = (method: 'CASH' | 'CARD_TERMINAL' | 'EFT') =>
    run(async () => {
      if (!activeVisit || !payDue) return;
      try {
        await fetchApi(`/visit-steps/visits/${activeVisit.id}/record-payment`, {
          method: 'POST',
          body: JSON.stringify({ method, amount: payDue.amountCents || undefined }),
          expectedStatuses: [400],
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 403) {
          toast.error('You cannot record payments. Ask the front desk to take it.');
          return;
        }
        // 400: nothing was chosen at booking (a walk-in), so there is no
        // pending counter payment to settle. Record a new one, as the desk does.
        if (!(err instanceof ApiError && err.status === 400)) throw err;
        await fetchApi('/tenant-payments/manual', {
          method: 'POST',
          body: JSON.stringify({ visitId: activeVisit.id, method, amount: payDue.amountCents }),
        });
      }
      await fetchApi(`/visits/${activeVisit.id}/complete`, { method: 'POST' });
      setPayDue(null);
      toast.success('Payment recorded and ticket completed');
      await settle();
    }, 'Failed to record payment');

  const handleNoShow = () =>
    run(async () => {
      if (!activeVisit) return;
      const sent = await act('no-show', () => fetchApi(`/visits/${activeVisit.id}/no-show`, { method: 'POST' }));
      if (sent !== 'sent') {
        setConfirmingNoShow(false);
        return;
      }
      toast.info('Marked as no-show');
      setConfirmingNoShow(false);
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
          description="No visitors waiting in your assigned queues."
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
  const isServing = activeVisit.currentState === 'IN_SERVICE';
  const isCalled = deskState(activeVisit) === 'CALLED';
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
            <p className="text-body-sm text-on-surface-variant">Customer</p>
            <p className="truncate text-body-lg font-bold">
              {activeVisit.customerName || activeVisit.customer?.name || 'Walk-in guest'}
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
              <dd className="block truncate font-semibold">{activeVisit.service?.name || 'Standard service'}</dd>
            </div>
            <div className="rounded-lg bg-surface-container-low p-2.5">
              <dt className="mb-0.5 flex items-center gap-1 text-on-surface-variant">
                <Clock className="size-3" aria-hidden /> Waited
              </dt>
              <dd className="font-semibold tabular-nums">
                {formatWaitDuration(activeVisit.waitingStart || activeVisit.createdAt, now)}
              </dd>
            </div>
            {(() => {
              const activeStep = Array.isArray(activeVisit.visitSteps)
                ? activeVisit.visitSteps.find((s: { status?: string; id?: string }) => s.status === 'ACTIVE' || s.id === activeVisit.currentStepId)
                : null;
              const stepLabel = activeStep?.templateStep?.name || activeStep?.name || activeVisit.currentStageName;
              if (!stepLabel) return null;
              return (
                <div className="col-span-2 rounded-lg bg-surface-container-low p-2.5">
                  <dt className="mb-0.5 text-on-surface-variant">Current stage</dt>
                  <dd className="block truncate font-semibold text-primary">{stepLabel}</dd>
                </div>
              );
            })()}
          </dl>

          {activeVisit.metadata?.runningLate?.minutes && (
            <Notice tone="info" title="Customer Running Late" role="status">
              Visitor notified the team they are running ~{activeVisit.metadata.runningLate.minutes}m late.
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
        {payDue && (
          <Notice tone="warning" title="Payment due before completing" role="alert">
            <p className="mb-2 text-body-sm">
              {payDue.currency} {(payDue.amountCents / 100).toFixed(2)} is unpaid. Record how the customer paid.
            </p>
            <div className="grid grid-cols-3 gap-2">
              <Button size="sm" variant="secondary" onClick={() => handleRecordPayment('CASH')} loading={actionLoading}>
                Cash
              </Button>
              <Button size="sm" variant="secondary" onClick={() => handleRecordPayment('CARD_TERMINAL')} loading={actionLoading}>
                Card
              </Button>
              <Button size="sm" variant="secondary" onClick={() => handleRecordPayment('EFT')} loading={actionLoading}>
                EFT
              </Button>
            </div>
          </Notice>
        )}
        {isServing ? (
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
              Call visitor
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
            <Button variant="ghost" size="sm" onClick={() => setConfirmingNoShow(false)} disabled={actionLoading}>
              Keep
            </Button>
            <Button variant="destructive" size="sm" onClick={handleNoShow} loading={actionLoading}>
              No-show
            </Button>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button
              variant="destructive-soft"
              size="sm"
              className="flex-1"
              onClick={() => setConfirmingNoShow(true)}
              disabled={actionLoading}
            >
              No-show
            </Button>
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
