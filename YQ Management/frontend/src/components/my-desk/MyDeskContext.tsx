import React, { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError, fetchApi } from '../../lib/api';
import { useAuth } from '../AuthContext';
import { useSocket } from '../SocketProvider';
import { formatMinorCurrency } from '@/lib/currency';
import { canTakePayments } from '@yq/shared';
import { Button, Dialog, DialogDescription, DialogTitle } from '@/components/ui';
import { getGuards, useUnsavedGuards } from '@/lib/unsaved-guards';
import { QUEUED_NOTE, sendOrQueue } from '@/lib/offline/sync';
import { CreditCard, X } from 'lucide-react';

/** A row from the queue, as the server sends it. */
type DeskVisit = AnyFixMe;

export interface PaymentDueState {
  visit: AnyFixMe;
  amountCents: number;
  currency: string;
  /** Set when a stage waits for this payment, not the whole visit. */
  stage?: { id: string; outcome: string };
}

interface MyDeskContextType {
  activeVisit: DeskVisit | null;
  /**
   * Opens a visit. With unsaved text on the current one it asks first; an
   * automatic change (`auto`) waits quietly until that text is dealt with.
   */
  setActiveVisit: (visit: DeskVisit | null, options?: { auto?: boolean }) => void;
  hasUnsavedText: boolean;
  refetchVisits: () => void;
  isRealtimeConnected: boolean;
  staffId?: string;
  locationId?: string;
  paymentDue: PaymentDueState | null;
  promptPaymentForVisit: (visit: AnyFixMe, amountCents: number, currency: string) => void;
  clearPaymentPrompt: () => void;
  completeVisitWithPaymentCheck: (visit: AnyFixMe) => Promise<boolean>;
  /** Finishes one stage and moves the visit to the next. */
  finishStage: (visit: AnyFixMe, stepId: string, outcome?: string) => Promise<void>;
}

const MyDeskContext = createContext<MyDeskContextType | undefined>(undefined);

const DESK_REALTIME_EVENTS = [
  'queue_status_changed',
  'QUEUE_EMERGENCY_PAUSED',
  'visit_created',
  'VISIT_CREATED',
  'visit_called',
  'VISIT_CALLED',
  'visit_started',
  'VISIT_STARTED',
  'visit_checked_in',
  'VISIT_CHECKED_IN',
  'visit_completed',
  'VISIT_COMPLETED',
  'visit_missed',
  'VISIT_MISSED',
  'visit_cancelled',
  'VISIT_CANCELLED',
  'visit_updated',
  'VISIT_UPDATED',
  'visit_step_activated',
  'visit_step_completed',
  'visit_step_updated',
  'step_activated',
  'appointment_created',
  'APPOINTMENT_CREATED',
  'appointment_updated',
  'appointment_deleted',
  'INTERNAL_MESSAGE',
] as const;

export const MyDeskProvider = ({
  children,
  staffId,
  locationId,
}: {
  children: ReactNode;
  staffId?: string;
  locationId?: string;
}) => {
  const { user } = useAuth();
  const [activeVisit, showVisit] = useState<DeskVisit | null>(null);
  const activeIdRef = useRef<string | null>(null);
  const [leaving, setLeaving] = useState<{ to: DeskVisit | null } | null>(null);
  const [savingFirst, setSavingFirst] = useState(false);
  const guards = useUnsavedGuards();
  const openVisit = useCallback((visit: DeskVisit | null) => {
    activeIdRef.current = visit?.id ?? null;
    showVisit(visit);
  }, []);
  const setActiveVisit = useCallback(
    (visit: DeskVisit | null, options?: { auto?: boolean }) => {
      const sameVisit = (visit?.id ?? null) === activeIdRef.current;
      if (sameVisit || getGuards().length === 0) openVisit(visit);
      else if (!options?.auto) setLeaving({ to: visit });
    },
    [openVisit],
  );
  const saveThenLeave = async () => {
    setSavingFirst(true);
    const results = await Promise.all(getGuards().map((g) => g.save()));
    setSavingFirst(false);
    const target = leaving;
    setLeaving(null);
    // A failed or clashing save keeps this visit open, with the reason on the form.
    if (target && results.every(Boolean)) openVisit(target.to);
    else toast.error('Not everything was saved, so this visit is still open.');
  };
  const discardThenLeave = () => {
    getGuards().forEach((g) => g.discard());
    if (leaving) openVisit(leaving.to);
    setLeaving(null);
  };
  const [paymentDue, setPaymentDue] = useState<PaymentDueState | null>(null);
  const [recordingPay, setRecordingPay] = useState(false);
  const queryClient = useQueryClient();
  const { socket, isConnected } = useSocket();

  const refetchVisits = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['my-desk'] });
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('my-desk-refetch'));
    }
  }, [queryClient]);

  useEffect(() => {
    if (!socket) return;
    const handleEvent = (eventName: string) => {
      if (eventName === 'INTERNAL_MESSAGE') {
        void queryClient.invalidateQueries({ queryKey: ['internal-messages'] });
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ['my-desk'] });
    };

    const listeners = DESK_REALTIME_EVENTS.map((evt) => {
      const fn = () => handleEvent(evt);
      socket.on(evt, fn);
      return { evt, fn };
    });

    return () => {
      for (const { evt, fn } of listeners) {
        socket.off(evt, fn);
      }
    };
  }, [socket, queryClient]);

  const promptPaymentForVisit = useCallback(
    (visit: AnyFixMe, amountCents: number, currency: string) => {
      setPaymentDue({ visit, amountCents, currency: currency || 'ZAR' });
    },
    [],
  );

  const clearPaymentPrompt = useCallback(() => {
    setPaymentDue(null);
  }, []);

  useEffect(() => {
    if (!paymentDue) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !recordingPay) clearPaymentPrompt();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paymentDue, recordingPay, clearPaymentPrompt]);

  /** Reads the queue again first, so the ticket just finished is not picked again. */
  const leaveVisit = useCallback(
    async (visitId: string) => {
      setPaymentDue(null);
      await queryClient.invalidateQueries({ queryKey: ['my-desk', 'visits'] });
      if (activeVisit?.id === visitId) setActiveVisit(null);
      refetchVisits();
    },
    [activeVisit, queryClient, refetchVisits, setActiveVisit],
  );

  /** The service is done; whoever takes payments finishes the visit. */
  const sendToPay = useCallback(
    async (visit: AnyFixMe) => {
      const result = await fetchApi(`/visits/${visit.id}/complete`, {
        method: 'POST',
        body: JSON.stringify({ sendToPay: true }),
      });
      const due = result?.awaitingPayment;
      const who = visit.customerName || visit.customer?.name || 'The customer';
      if (due) toast.success(`Done. ${who} pays ${formatMinorCurrency(due.amount, due.currency)} at the front desk.`);
      else toast.success('Ticket completed');
      await leaveVisit(visit.id);
      return true;
    },
    [leaveVisit],
  );

  const finishStage = useCallback(
    async (visit: AnyFixMe, stepId: string, outcome = 'COMPLETED') => {
      try {
        await fetchApi(`/visit-steps/${stepId}/advance`, {
          method: 'POST',
          body: JSON.stringify({ outcome }),
          expectedStatuses: [402],
        });
      } catch (err) {
        if (!(err instanceof ApiError && err.status === 402)) throw err;
        const amount = Number(err.details?.amountDue) || 0;
        const currency = err.details?.currency || 'ZAR';
        if (canTakePayments(user)) setPaymentDue({ visit, amountCents: amount, currency, stage: { id: stepId, outcome } });
        else toast.info(`${formatMinorCurrency(amount, currency)} must be paid at the front desk before the next stage.`);
        return;
      }
      toast.success('Stage finished');
      await queryClient.invalidateQueries({ queryKey: ['my-desk'] });
      refetchVisits();
    },
    [queryClient, refetchVisits, user],
  );

  const completeVisitWithPaymentCheck = useCallback(
    async (visit: AnyFixMe): Promise<boolean> => {
      if (!visit?.id) return false;
      const label = visit.displayId || visit.ticketNumber || visit.tokenNumber || 'ticket';
      const takesPayments = canTakePayments(user);
      try {
        const outcome = await sendOrQueue('complete', visit, label, () =>
          takesPayments
            ? fetchApi(`/visits/${visit.id}/complete`, { method: 'POST', expectedStatuses: [402] })
            : sendToPay(visit),
        );
        if (outcome.queued) {
          if (activeVisit?.id === visit.id) setActiveVisit(null);
          toast.info(QUEUED_NOTE);
          return true;
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 402) {
          const d = err.details ?? {};
          promptPaymentForVisit(visit, Number(d.amountDue) || 0, d.currency || 'ZAR');
          return false;
        }
        throw err;
      }
      if (takesPayments) {
        toast.success('Ticket completed');
        await leaveVisit(visit.id);
      }
      return true;
    },
    [activeVisit, leaveVisit, promptPaymentForVisit, sendToPay, setActiveVisit, user],
  );

  const handleGlobalPayment = async (method: 'CASH' | 'CARD_TERMINAL' | 'EFT') => {
    if (!paymentDue?.visit?.id) return;
    setRecordingPay(true);
    try {
      const visitId = paymentDue.visit.id;
      try {
        await fetchApi(`/visit-steps/visits/${visitId}/record-payment`, {
          method: 'POST',
          body: JSON.stringify({
            method,
            amount: paymentDue.amountCents || undefined,
          }),
          expectedStatuses: [400],
        });
      } catch (err) {
        if (!(err instanceof ApiError && err.status === 400)) throw err;
        await fetchApi('/tenant-payments/manual', {
          method: 'POST',
          body: JSON.stringify({
            visitId,
            method,
            amount: paymentDue.amountCents,
          }),
        });
      }
      if (paymentDue.stage) {
        setPaymentDue(null);
        await finishStage(paymentDue.visit, paymentDue.stage.id, paymentDue.stage.outcome);
        return;
      }
      await fetchApi(`/visits/${visitId}/complete`, { method: 'POST' });
      toast.success('Payment recorded and ticket completed');
      await leaveVisit(visitId);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'Failed to record payment');
    } finally {
      setRecordingPay(false);
    }
  };

  const handOverPayment = async () => {
    if (!paymentDue?.visit) return;
    setRecordingPay(true);
    try {
      await sendToPay(paymentDue.visit);
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'Could not send this to the front desk');
    } finally {
      setRecordingPay(false);
    }
  };

  return (
    <MyDeskContext.Provider
      value={{
        activeVisit,
        setActiveVisit,
        hasUnsavedText: guards.length > 0,
        refetchVisits,
        isRealtimeConnected: isConnected,
        staffId,
        locationId,
        paymentDue,
        promptPaymentForVisit,
        clearPaymentPrompt,
        completeVisitWithPaymentCheck,
        finishStage,
      }}
    >
      {children}

      <Dialog open={Boolean(leaving)} onOpenChange={(open) => !open && !savingFirst && setLeaving(null)} size="sm">
        <DialogTitle>Save your {guards.map((g) => g.what).join(' and ') || 'text'} first?</DialogTitle>
        <DialogDescription className="mt-1 text-sm">
          You have text on {activeVisit?.displayId || 'this visit'} that is not saved yet.
        </DialogDescription>
        <div className="mt-5 flex flex-col gap-2">
          <Button onClick={() => void saveThenLeave()} loading={savingFirst}>
            Save and continue
          </Button>
          <Button variant="outline" onClick={() => setLeaving(null)} disabled={savingFirst}>
            Stay on this visit
          </Button>
          <Button variant="destructive-soft" onClick={discardThenLeave} disabled={savingFirst}>
            Continue without saving
          </Button>
        </div>
      </Dialog>

      {paymentDue && (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Take payment"
          onClick={(e) => {
            if (e.target === e.currentTarget && !recordingPay) clearPaymentPrompt();
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 items-center justify-center rounded-xl bg-warning/15 text-warning">
                  <CreditCard className="size-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-on-surface">
                    {formatMinorCurrency(paymentDue.amountCents, paymentDue.currency)} to pay
                  </h3>
                  <p className="text-xs text-on-surface-variant">
                    {paymentDue.visit.displayId || paymentDue.visit.ticketNumber || 'Ticket'} ·{' '}
                    {paymentDue.visit.customerName || paymentDue.visit.customer?.name || 'Customer'}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Close"
                onClick={clearPaymentPrompt}
                disabled={recordingPay}
              >
                <X className="size-4" />
              </Button>
            </div>

            <p className="text-sm text-on-surface-variant">
              How did they pay? This also {paymentDue.stage ? 'moves them to the next stage' : 'completes the ticket'}.
            </p>

            <div className="grid grid-cols-3 gap-2">
              <Button
                variant="secondary"
                onClick={() => handleGlobalPayment('CASH')}
                loading={recordingPay}
              >
                Cash
              </Button>
              <Button
                variant="secondary"
                onClick={() => handleGlobalPayment('CARD_TERMINAL')}
                loading={recordingPay}
              >
                Card
              </Button>
              <Button
                variant="secondary"
                onClick={() => handleGlobalPayment('EFT')}
                loading={recordingPay}
              >
                EFT
              </Button>
            </div>
            {!paymentDue.stage && (
              <Button variant="outline" block onClick={handOverPayment} disabled={recordingPay}>
                They pay at the front desk
              </Button>
            )}
          </div>
        </div>
      )}
    </MyDeskContext.Provider>
  );
};

export const useMyDesk = () => {
  const context = useContext(MyDeskContext);
  if (!context) {
    throw new Error('useMyDesk must be used within a MyDeskProvider');
  }
  return context;
};
