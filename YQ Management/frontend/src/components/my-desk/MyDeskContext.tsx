import React, { createContext, useCallback, useContext, useEffect, useRef, useState, ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ApiError, fetchApi } from '../../lib/api';
import { useSocket } from '../SocketProvider';
import { Button, Dialog, DialogDescription, DialogTitle, Notice } from '@/components/ui';
import { getGuards, useUnsavedGuards } from '@/lib/unsaved-guards';
import { QUEUED_NOTE, sendOrQueue } from '@/lib/offline/sync';
import { CreditCard, X } from 'lucide-react';

/** A row from the queue, as the server sends it. */
type DeskVisit = AnyFixMe;

export interface PaymentDueState {
  visit: AnyFixMe;
  amountCents: number;
  currency: string;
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

  const completeVisitWithPaymentCheck = useCallback(
    async (visit: AnyFixMe): Promise<boolean> => {
      if (!visit?.id) return false;
      try {
        const outcome = await sendOrQueue('complete', visit, visit.displayId || visit.ticketNumber || 'ticket', () =>
          fetchApi(`/visits/${visit.id}/complete`, { method: 'POST', expectedStatuses: [402] }),
        );
        if (outcome.queued) {
          if (activeVisit?.id === visit.id) setActiveVisit(null);
          toast.info(QUEUED_NOTE);
          return true;
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 402) {
          const d = err.details ?? {};
          promptPaymentForVisit(
            visit,
            Number(d.amountDue) || 0,
            d.currency || 'ZAR',
          );
          return false;
        }
        throw err;
      }
      setPaymentDue(null);
      if (activeVisit?.id === visit.id) {
        setActiveVisit(null);
      }
      toast.success('Ticket completed');
      refetchVisits();
      return true;
    },
    [activeVisit, promptPaymentForVisit, refetchVisits, setActiveVisit],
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
        if (err instanceof ApiError && err.status === 403) {
          toast.error('You cannot record payments. Ask the front desk to take it.');
          return;
        }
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
      await fetchApi(`/visits/${visitId}/complete`, { method: 'POST' });
      setPaymentDue(null);
      if (activeVisit?.id === visitId) setActiveVisit(null);
      toast.success('Payment recorded and ticket completed');
      refetchVisits();
    } catch (err) {
      toast.error(err instanceof Error && err.message ? err.message : 'Failed to record payment');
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
          aria-label="Collect counter payment"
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
                    Payment due before completing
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
                aria-label="Close payment modal"
                onClick={clearPaymentPrompt}
                disabled={recordingPay}
              >
                <X className="size-4" />
              </Button>
            </div>

            <Notice tone="warning" title="Balance due">
              <p className="text-sm font-semibold tabular-nums">
                {paymentDue.currency} {(paymentDue.amountCents / 100).toFixed(2)}
              </p>
              <p className="mt-1 text-xs text-on-surface-variant">
                Select how the customer settled this balance at the counter to complete the ticket.
              </p>
            </Notice>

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
