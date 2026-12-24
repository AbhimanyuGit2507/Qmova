import React, { useCallback, useState } from 'react';
import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { toast } from 'sonner';
import { UserX } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { useAuth } from '@/components/AuthContext';
import { Button, Dialog, DialogDescription, DialogTitle } from '@/components/ui';
import { CancelVisitModal, DEFAULT_CANCELLATION_REASONS } from '@/components/modals/CancelVisitModal';
import { StartServiceModal } from '@/components/modals/StartServiceModal';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import CompleteStageModal from '@/components/modals/CompleteStageModal';
import {
  PaymentPendingAlertModal,
  type PendingPaymentAlertData,
} from '@/components/modals/PaymentPendingAlertModal';
import { RecordPaymentModal, type PaymentMethodType } from '@/components/modals/RecordPaymentModal';
import { InvoiceModal } from '@/components/modals/InvoiceModal';
import {
  formatAppointmentTime,
  formatDuration,
  getAwaitingPayment,
  getPrimaryAction,
  getStepProgression,
  getTicketLabel,
  getVisitPendingPayment,
  isPureAppointment,
} from './helpers';
import { useLocation } from '@/components/LocationContext';
import { locationZone } from '@/lib/branch-time';
import { formatMinorCurrency } from '@/lib/currency';
import { canTakePayments, messageChannels } from '@yq/shared';
import { QUEUED_NOTE, sendOrQueue, type SendResult } from '@/lib/offline/sync';

/**
 * Every visit action (call, start, complete, skip, no-show, cancel, transfer,
 * notes, tags, payments) lives here, once. The Today workbench rows and the
 * VisitSheet both call into the same controller, and the controller owns the
 * confirmation dialogs (render `controller.dialogs` exactly once).
 *
 * Call, start and complete are optimistic: the cached visit changes at once,
 * rolls back on error and a toast explains the failure.
 */

/** Where a receipt for this customer goes, given what the business switched on. */
function receiptTo(tenant: AnyFixMe, customer?: { phone?: string | null; email?: string | null } | null): string {
  const on = messageChannels(tenant?.communicationConfig, 'INVOICE_RECEIPT');
  return [
    on.whatsapp && tenant?.whatsappConnected && customer?.phone,
    on.email && customer?.email,
  ]
    .filter(Boolean)
    .join(' and ');
}

export interface VisitActionsOptions {
  /** A visit finished (completed, cancelled or marked no-show): close any open detail. */
  onVisitClosed?: (visitId: string) => void;
  /** Opens a QR scanner (Today workbench only). */
  onOpenScanner?: () => void;
}

interface RecordPaymentState {
  isOpen: boolean;
  initialMethod: PaymentMethodType;
  amount: number;
  currency: string;
  visit: AnyFixMe | null;
  pendingPaymentId?: string;
  autoCompleteOnSuccess?: boolean;
}

interface CompleteConfirmState {
  id: string;
  isToken?: boolean;
  visit: AnyFixMe | null;
  title: string;
  message: string;
  isEarly: boolean;
}

interface Snapshot {
  id: string;
  lists: [QueryKey, unknown][];
  detail: unknown;
}

const isPaymentRequired = (err: AnyFixMe) =>
  err?.status === 402 || err?.statusCode === 402 || err?.code === 'PAYMENT_REQUIRED';

/** Applies `patch` to the visit with this id inside a cached list (array or `{ data: [] }`). */
function mapList(old: unknown, id: string, patch: (v: AnyFixMe) => AnyFixMe): unknown {
  const apply = (arr: AnyFixMe[]) => arr.map((item) => (item?.id === id ? patch(item) : item));
  if (Array.isArray(old)) return apply(old);
  const wrapped = old as { data?: unknown } | null | undefined;
  if (wrapped && Array.isArray(wrapped.data)) return { ...wrapped, data: apply(wrapped.data as AnyFixMe[]) };
  return old;
}

export function useVisitActions(options: VisitActionsOptions = {}) {
  const { onVisitClosed, onOpenScanner } = options;
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const { data: tenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
  });

  const [startModalVisit, setStartModalVisit] = useState<AnyFixMe | null>(null);
  const { allowedLocations, activeLocationId } = useLocation();
  const [stageModalVisit, setStageModalVisit] = useState<AnyFixMe | null>(null);
  const [stageOpenedAt, setStageOpenedAt] = useState(0);
  const [paymentAlert, setPaymentAlert] = useState<PendingPaymentAlertData | null>(null);
  const [recordPayment, setRecordPayment] = useState<RecordPaymentState>({
    isOpen: false,
    initialMethod: 'CARD_TERMINAL',
    amount: 0,
    currency: 'ZAR',
    visit: null,
  });
  const [invoiceVisitId, setInvoiceVisitId] = useState<string | null>(null);
  const [cancelVisit, setCancelVisit] = useState<AnyFixMe | null>(null);
  const [noShowVisit, setNoShowVisit] = useState<{ visit: AnyFixMe; reason?: string } | null>(null);
  const [completeConfirm, setCompleteConfirm] = useState<CompleteConfirmState | null>(null);

  // ── Cache helpers ──────────────────────────────────────────────────────────

  const invalidateVisit = useCallback(
    (id?: string) => {
      queryClient.invalidateQueries({ queryKey: ['visits'] });
      queryClient.invalidateQueries({ queryKey: ['queues'] });
      queryClient.invalidateQueries({ queryKey: ['service-desk-visits'] });
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      queryClient.invalidateQueries({ queryKey: ['schedule-view'] });
      if (id) queryClient.invalidateQueries({ queryKey: ['visit-detail', id] });
    },
    [queryClient],
  );

  /** Patch the visit in every cached list and its detail, returning what to restore on error. */
  const applyOptimistic = useCallback(
    async (id: string, patch: (v: AnyFixMe) => AnyFixMe): Promise<Snapshot> => {
      await queryClient.cancelQueries({ queryKey: ['visits'] });
      await queryClient.cancelQueries({ queryKey: ['visit-detail', id] });
      const lists = queryClient.getQueriesData({ queryKey: ['visits'] });
      const detail = queryClient.getQueryData(['visit-detail', id]);
      // Keep each list's age: a guess on this screen is not news from the server.
      lists.forEach(([key, old]) =>
        queryClient.setQueryData(key, mapList(old, id, patch), {
          updatedAt: queryClient.getQueryState(key)?.dataUpdatedAt,
        }),
      );
      if (detail) queryClient.setQueryData(['visit-detail', id], patch(detail as AnyFixMe));
      return { id, lists, detail };
    },
    [queryClient],
  );

  const rollback = useCallback(
    (snap?: Snapshot) => {
      if (!snap) return;
      snap.lists.forEach(([key, data]) =>
        queryClient.setQueryData(key, data, { updatedAt: queryClient.getQueryState(key)?.dataUpdatedAt }),
      );
      if (snap.detail !== undefined) queryClient.setQueryData(['visit-detail', snap.id], snap.detail);
    },
    [queryClient],
  );

  /** Kept on the device: the board draws it from the saved line, not from the guess made above. */
  const keptForLater = useCallback(
    (snap?: Snapshot) => {
      rollback(snap);
      toast.info(QUEUED_NOTE);
    },
    [rollback],
  );

  // ── Call (announce) — optimistic ───────────────────────────────────────────

  const callMutation = useMutation<SendResult<AnyFixMe>, AnyFixMe, { visit: AnyFixMe }, Snapshot>({
    mutationFn: ({ visit }) =>
      sendOrQueue('call', visit, getTicketLabel(visit), () =>
        fetchApi(`/visits/${visit.id}/announce`, { method: 'POST' }),
      ),
    onMutate: ({ visit }) =>
      applyOptimistic(visit.id, (v) => ({
        ...v,
        metadata: { ...(v.metadata || {}), lastAnnouncedAt: new Date().toISOString() },
      })),
    onSuccess: (outcome, _vars, snap) => {
      if (outcome.queued) return keptForLater(snap);
      const result = outcome.result;
      const isWaConnected = Boolean(result?.whatsappConnected ?? tenant?.whatsappConnected);
      const label = result?.displayId
        ? `${result.customerName || 'Customer'} (${result.displayId})`
        : 'Customer';
      if (!isWaConnected) {
        toast.warning(`Announcing ${label} on TV display. WhatsApp message not sent, WhatsApp is not connected.`);
      } else if (result?.hasCustomerPhone === false) {
        toast.info(`Announcing ${label} on TV display. WhatsApp message not sent, no customer phone number on file.`);
      } else {
        toast.success(`Announcing ${label}. TV display and WhatsApp notified.`);
      }
    },
    onError: (err, _vars, snap) => {
      rollback(snap);
      toast.error(err?.message || 'Failed to announce');
    },
  });

  // ── Start — optimistic ─────────────────────────────────────────────────────

  const startMutation = useMutation<SendResult<unknown>, AnyFixMe, { visit: AnyFixMe }, Snapshot>({
    mutationFn: ({ visit }) =>
      sendOrQueue('start', visit, getTicketLabel(visit), () =>
        fetchApi(`/visits/${visit.id}/start`, { method: 'POST' }),
      ),
    onMutate: ({ visit }) =>
      applyOptimistic(visit.id, (v) => ({
        ...v,
        currentState: 'IN_SERVICE',
        serviceStart: v.serviceStart || new Date().toISOString(),
      })),
    onSuccess: (outcome, { visit }, snap) => {
      if (outcome.queued) return keptForLater(snap);
      toast.success('Service started');
      invalidateVisit(visit.id);
    },
    onError: (err, { visit }, snap) => {
      rollback(snap);
      toast.error(err?.message || 'Failed to start. Please check your connection.');
      invalidateVisit(visit.id);
    },
  });

  // ── Complete — optimistic ──────────────────────────────────────────────────

  const completeMutation = useMutation<
    SendResult<unknown>,
    AnyFixMe,
    { visit: AnyFixMe; allowUnpaid?: boolean },
    Snapshot | undefined
  >({
    mutationFn: async ({ visit, allowUnpaid = false }) => {
      if (visit.isToken) {
        return { queued: false, result: await fetchApi(`/queue/tokens/${visit.id}/complete`, { method: 'POST' }) };
      }
      const send = () =>
        fetchApi(`/visits/${visit.id}/complete`, {
          method: 'POST',
          body: JSON.stringify({ allowUnpaid, forceComplete: true }),
        });
      // Letting someone go without paying is a decision for the server, not for later.
      if (allowUnpaid) return { queued: false, result: await send() };
      return sendOrQueue('complete', visit, getTicketLabel(visit), send);
    },
    onMutate: ({ visit }) => {
      // Queue tokens live in the queues cache, not the visit lists: no optimistic patch.
      if (visit.isToken) return undefined;
      return applyOptimistic(visit.id, (v) => ({
        ...v,
        currentState: 'COMPLETED',
        completedAt: v.completedAt || new Date().toISOString(),
      }));
    },
    onSuccess: (outcome, { visit }, snap) => {
      if (outcome.queued) keptForLater(snap);
      else invalidateVisit(visit.id);
      onVisitClosed?.(visit.id);
    },
    onError: (err, { visit }, snap) => {
      rollback(snap);
      invalidateVisit(visit.id);
      // A payment gate is handled by the caller with a dialog, not a toast.
      if (!isPaymentRequired(err)) toast.error(err?.message || 'Failed to complete. Please try again.');
    },
  });

  // ── Payment dialogs ────────────────────────────────────────────────────────

  const openRecordPayment = useCallback(
    (
      visit: AnyFixMe,
      opts: {
        method?: PaymentMethodType;
        amountCents: number;
        currency: string;
        pendingPaymentId?: string;
        autoCompleteOnSuccess?: boolean;
      },
    ) => {
      setRecordPayment({
        isOpen: true,
        initialMethod: opts.method || 'CARD_TERMINAL',
        amount: opts.amountCents,
        currency: opts.currency,
        visit,
        pendingPaymentId: opts.pendingPaymentId,
        autoCompleteOnSuccess: opts.autoCompleteOnSuccess,
      });
    },
    [],
  );

  /** Shows the "payment pending" gate for a complete/advance attempt. */
  const openPaymentGate = useCallback(
    (
      visit: AnyFixMe,
      actionType: 'COMPLETE_VISIT' | 'ADVANCE_STAGE',
      err: AnyFixMe | null,
      onProceedUnpaid: () => Promise<void>,
      stepName?: string,
    ) => {
      const pendingPay = getVisitPendingPayment(visit);
      const amount = err?.amountDue ? err.amountDue / 100 : pendingPay?.amount || 0;
      const currency = err?.currency || pendingPay?.currency || 'ZAR';
      const pendingPaymentId = err?.pendingPaymentId || pendingPay?.paymentId;
      setPaymentAlert({
        visit,
        actionType,
        amount,
        currency,
        customerName: err?.customerName || visit?.customer?.name || 'Walk-in',
        ticketNumber: getTicketLabel(visit),
        serviceName: visit?.service?.name || 'Service',
        reason:
          err?.message ||
          pendingPay?.reason ||
          (actionType === 'ADVANCE_STAGE'
            ? 'Payment required before advancing stage'
            : 'Outstanding payment pending before visit completion'),
        stepName: err?.stepName || stepName,
        isToken: visit?.isToken,
        pendingPaymentId,
        onRecordPayment: () =>
          openRecordPayment(visit, {
            method: pendingPay?.isCounter ? 'CASH' : 'CARD_TERMINAL',
            amountCents: err?.amountDue || pendingPay?.amountCents || Math.round(amount * 100),
            currency,
            pendingPaymentId,
            autoCompleteOnSuccess: true,
          }),
        onProceedUnpaid,
        canTake: canTakePayments(user),
        canWaive: canTakePayments(user) || user?.role === 'MANAGER',
        onSendToPay:
          actionType === 'COMPLETE_VISIT'
            ? async () => {
                await fetchApi(`/visits/${visit.id}/complete`, {
                  method: 'POST',
                  body: JSON.stringify({ sendToPay: true }),
                });
                toast.success('Service finished. The visit closes once the front desk takes the payment.');
                invalidateVisit(visit.id);
              }
            : undefined,
      });
    },
    [invalidateVisit, openRecordPayment, user],
  );

  /** The service is done and only the money is missing. The server closes the visit once it is in. */
  const takePayment = useCallback(
    (visit: AnyFixMe) => {
      const due = getAwaitingPayment(visit);
      if (!due) return;
      if (!canTakePayments(user)) {
        toast.info('Ask an owner or admin to turn on "Take payments" for you under Settings, Team.');
        return;
      }
      openRecordPayment(visit, {
        amountCents: due.amount,
        currency: due.currency,
        pendingPaymentId: getVisitPendingPayment(visit)?.paymentId,
      });
    },
    [openRecordPayment, user],
  );

  // ── Complete flow (payment check, confirm, gate) ───────────────────────────

  const finalizeComplete = useCallback(
    (visit: AnyFixMe, allowUnpaid = false) => completeMutation.mutateAsync({ visit, allowUnpaid }),
    [completeMutation],
  );

  /** Asks for confirmation (or shows the payment gate) before completing. */
  const complete = useCallback(
    (visit: AnyFixMe) => {
      if (!visit) return;
      if (getAwaitingPayment(visit)) return takePayment(visit);
      const pendingPay = getVisitPendingPayment(visit);
      if (pendingPay && pendingPay.amount > 0) {
        openPaymentGate(visit, 'COMPLETE_VISIT', null, async () => {
          await finalizeComplete(visit, true);
        });
        return;
      }
      const isEarly = getStepProgression(visit).openSteps > 1;
      setCompleteConfirm({
        id: visit.id,
        isToken: visit.isToken,
        visit,
        isEarly,
        title: isEarly ? 'Complete Visit Early?' : 'Complete Visit?',
        message: isEarly
          ? 'Are you sure you want to complete this entire visit early? Remaining journey stages will be skipped.'
          : 'Are you sure you want to mark this visit as completed?',
      });
    },
    [finalizeComplete, openPaymentGate, takePayment],
  );

  const executeComplete = useCallback(async () => {
    if (!completeConfirm?.visit) return;
    const visit = completeConfirm.visit;
    try {
      await finalizeComplete(visit, false);
      setCompleteConfirm(null);
    } catch (err: AnyFixMe) {
      if (isPaymentRequired(err)) {
        setCompleteConfirm(null);
        openPaymentGate(visit, 'COMPLETE_VISIT', err, async () => {
          await finalizeComplete(visit, true);
        });
      }
      // other errors already toasted by the mutation
    }
  }, [completeConfirm, finalizeComplete, openPaymentGate]);

  // ── Start ──────────────────────────────────────────────────────────────────

  /** Starts straight away (used after a QR scan and by the verification dialog). */
  const checkInMutation = useMutation<unknown, AnyFixMe, { visit: AnyFixMe }>({
    mutationFn: ({ visit }) => fetchApi(`/visits/${visit.id}/checkin`, { method: 'POST' }),
    onSuccess: (_d, { visit }) => {
      toast.success('Checked in');
      invalidateVisit(visit.id);
    },
    onError: (err, { visit }) => {
      toast.error(err?.message || 'Could not check in.');
      invalidateVisit(visit.id);
    },
  });

  const startNow = useCallback((visit: AnyFixMe) => startMutation.mutateAsync({ visit }), [startMutation]);

  /** Opens the verification dialog (scan or start without scan). */
  const start = useCallback(
    (visit: AnyFixMe) => {
      if (!visit) return;
      if (visit.isToken) {
        toast.info('Tokens should be advanced from the queue on the left using Call Next.');
        return;
      }
      setStartModalVisit(visit);
    },
    [],
  );

  const call = useCallback((visit: AnyFixMe) => visit && callMutation.mutate({ visit }), [callMutation]);

  // ── Journey steps ──────────────────────────────────────────────────────────

  const advanceStep = useCallback(
    async function run(visit: AnyFixMe, stepId: string, outcome = 'COMPLETED', allowUnpaid = false): Promise<void> {
      try {
        await fetchApi(`/visit-steps/${stepId}/advance`, {
          method: 'POST',
          body: JSON.stringify({ outcome, allowUnpaid }),
        });
        invalidateVisit(visit.id);
        try {
          const fresh = await fetchApi(`/visits/${visit.id}`);
          if (fresh) {
            queryClient.setQueryData(['visit-detail', visit.id], fresh);
            setStageModalVisit((prev: AnyFixMe) => (prev?.id === visit.id ? fresh : prev));
          }
        } catch {
          /* the invalidation above refreshes it */
        }
        toast.success('Stage marked completed. Customer advanced to next stage!');
      } catch (err: AnyFixMe) {
        if (isPaymentRequired(err)) {
          openPaymentGate(visit, 'ADVANCE_STAGE', err, () => run(visit, stepId, outcome, true));
          return;
        }
        toast.error(err?.message || 'Failed to advance stage');
        throw err;
      }
    },
    [invalidateVisit, openPaymentGate, queryClient],
  );

  /** One click: start (dialog only when the stage asks for a QR scan), next stage, or complete. */
  const runPrimary = useCallback(
    async (visit: AnyFixMe) => {
      const action = getPrimaryAction(visit);
      try {
        if (action.kind === 'checkin') {
          await checkInMutation.mutateAsync({ visit });
        } else if (action.kind === 'start') {
          if (action.needsScan) start(visit);
          else await startNow(visit);
        } else if (action.kind === 'advance' && action.stepId) {
          await advanceStep(visit, action.stepId);
        } else if (action.kind === 'pay') {
          takePayment(visit);
        } else if (action.kind === 'complete') {
          try {
            await finalizeComplete(visit, false);
          } catch (err: AnyFixMe) {
            if (!isPaymentRequired(err)) throw err;
            openPaymentGate(visit, 'COMPLETE_VISIT', err, async () => {
              await finalizeComplete(visit, true);
            });
          }
        }
      } catch {
        /* the mutation already showed the error */
      }
    },
    [start, startNow, advanceStep, finalizeComplete, openPaymentGate, checkInMutation, takePayment],
  );

  const openStageModal = useCallback((visit: AnyFixMe) => {
    setStageOpenedAt(Date.now());
    setStageModalVisit(visit);
  }, []);

  const stepAction = useMutation<unknown, AnyFixMe, { visitId: string; stepId: string; kind: 'skip' | 'revert' }>({
    mutationFn: ({ visitId, stepId, kind }) =>
      fetchApi(`/visit-steps/${stepId}/${kind}`, { method: 'POST', body: JSON.stringify({ visitId }) }),
    onSuccess: (_d, { visitId, kind }) => {
      invalidateVisit(visitId);
      toast.success(kind === 'skip' ? 'Step skipped' : 'Step reverted to active');
    },
    onError: (err, { kind }) =>
      toast.error(err?.response?.data?.message || err?.message || `Failed to ${kind} step`),
  });

  // ── Cancel / no-show ───────────────────────────────────────────────────────

  const [isCancelling, setIsCancelling] = useState(false);
  const [isMarkingNoShow, setIsMarkingNoShow] = useState(false);

  const confirmCancel = useCallback(
    async (payload: {
      visitId: string;
      reasonCategory: string;
      customNotes: string;
      refundApplicable: boolean;
    }) => {
      const visit = cancelVisit;
      if (!visit) return;
      setIsCancelling(true);
      try {
        const label =
          DEFAULT_CANCELLATION_REASONS.find((r) => r.id === payload.reasonCategory)?.label ||
          payload.reasonCategory;
        const fullReason = `${label}: ${payload.customNotes}`;
        if (isPureAppointment(visit)) {
          await fetchApi(`/appointments/${payload.visitId}`, {
            method: 'PATCH',
            body: JSON.stringify({
              status: 'CANCELLED',
              notes: payload.customNotes,
              cancelReason: fullReason,
              refundApplicable: payload.refundApplicable,
            }),
          });
        } else {
          await fetchApi(`/visits/${payload.visitId}/cancel`, {
            method: 'POST',
            body: JSON.stringify({
              cancelledBy: user?.name || 'Receptionist',
              cancelReason: fullReason,
              reasonCategory: payload.reasonCategory,
              notes: payload.customNotes,
              refundApplicable: payload.refundApplicable,
              customMessage: payload.customNotes,
            }),
          });
        }
        toast.success('Visit cancelled successfully. Notification dispatched to customer.');
        invalidateVisit(payload.visitId);
        setCancelVisit(null);
        onVisitClosed?.(payload.visitId);
      } catch (err: AnyFixMe) {
        toast.error(err?.message || 'Failed to cancel visit');
      } finally {
        setIsCancelling(false);
      }
    },
    [cancelVisit, invalidateVisit, onVisitClosed, user],
  );

  const confirmNoShow = useCallback(async () => {
    if (!noShowVisit) return;
    const { visit } = noShowVisit;
    const reason = noShowVisit.reason || 'Customer did not arrive / QR was never scanned (No-Show)';
    setIsMarkingNoShow(true);
    try {
      if (isPureAppointment(visit)) {
        await fetchApi(`/appointments/${visit.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'NO_SHOW', notes: reason, cancelReason: reason }),
        });
      } else {
        const outcome = await sendOrQueue('no-show', visit, getTicketLabel(visit), () =>
          fetchApi(`/visits/${visit.id}/no-show`, { method: 'POST', body: JSON.stringify({ reason }) }),
        );
        if (outcome.queued) {
          toast.info(QUEUED_NOTE);
          setNoShowVisit(null);
          onVisitClosed?.(visit.id);
          return;
        }
      }
      toast.success(`Ticket ${getTicketLabel(visit)} marked as No-Show. Slot released.`);
      invalidateVisit(visit.id);
      setNoShowVisit(null);
      onVisitClosed?.(visit.id);
    } catch (err: AnyFixMe) {
      toast.error(err?.message || 'Failed to mark as No-Show');
    } finally {
      setIsMarkingNoShow(false);
    }
  }, [invalidateVisit, noShowVisit, onVisitClosed]);

  // ── Transfer, notes, tags, provider ────────────────────────────────────────

  const transferMutation = useMutation<unknown, AnyFixMe, { visit: AnyFixMe; nextQueueId: string }>({
    mutationFn: ({ visit, nextQueueId }) =>
      fetchApi(`/visits/${visit.id}/transfer`, { method: 'POST', body: JSON.stringify({ nextQueueId }) }),
    onSuccess: (_d, { visit }) => {
      toast.success('Customer transferred to the other queue');
      invalidateVisit(visit.id);
    },
    onError: (err) => toast.error(err?.message || 'Failed to transfer'),
  });

  const notesMutation = useMutation<unknown, AnyFixMe, { visit: AnyFixMe; notes: string }, Snapshot>({
    mutationFn: ({ visit, notes }) =>
      isPureAppointment(visit)
        ? fetchApi(`/appointments/${visit.id}`, { method: 'PATCH', body: JSON.stringify({ notes }) })
        : fetchApi(`/visits/${visit.id}/notes`, { method: 'PATCH', body: JSON.stringify({ notes }) }),
    onMutate: ({ visit, notes }) => applyOptimistic(visit.id, (v) => ({ ...v, notes })),
    onSuccess: (_d, { visit }) => invalidateVisit(visit.id),
    onError: (err, _vars, snap) => {
      rollback(snap);
      toast.error(err?.message || 'Failed to save notes');
    },
  });

  const tagsMutation = useMutation<unknown, AnyFixMe, { visit: AnyFixMe; tags: string[] }, Snapshot>({
    mutationFn: ({ visit, tags }) =>
      isPureAppointment(visit)
        ? fetchApi(`/appointments/${visit.id}`, { method: 'PATCH', body: JSON.stringify({ tags }) })
        : fetchApi(`/visits/${visit.id}/tags`, { method: 'PATCH', body: JSON.stringify({ tags }) }),
    onMutate: ({ visit, tags }) => applyOptimistic(visit.id, (v) => ({ ...v, tags })),
    onSuccess: (_d, { visit }) => invalidateVisit(visit.id),
    onError: (err, _vars, snap) => {
      rollback(snap);
      toast.error(err?.message || 'Failed to update tags');
    },
  });

  const assignMutation = useMutation<unknown, AnyFixMe, { visit: AnyFixMe; resourceId: string }, Snapshot>({
    mutationFn: ({ visit, resourceId }) =>
      fetchApi(`/visits/${visit.id}`, { method: 'PATCH', body: JSON.stringify({ resourceId }) }),
    onMutate: ({ visit, resourceId }) => applyOptimistic(visit.id, (v) => ({ ...v, resourceId })),
    onSuccess: (_d, { visit }) => invalidateVisit(visit.id),
    onError: (err, _vars, snap) => {
      rollback(snap);
      toast.error(err?.message || 'Failed to assign');
    },
  });

  // ── Record payment ─────────────────────────────────────────────────────────

  const handleRecordPaymentConfirm = useCallback(
    async (data: AnyFixMe) => {
      const visit = recordPayment.visit;
      const visitId = visit?.id;
      const pendingId = recordPayment.pendingPaymentId;
      const effectiveAmount =
        typeof data.amount === 'number' && !isNaN(data.amount) ? data.amount : recordPayment.amount;

      const isCounterPayment = visit?.bookingPayments?.some(
        (p: AnyFixMe) => p.id === pendingId && p.status === 'PENDING_COUNTER',
      );
      // Another amount than the online attempt was for: that is a payment of its own.
      if (pendingId && (isCounterPayment || effectiveAmount === recordPayment.amount)) {
        if (isCounterPayment && visitId) {
          await fetchApi(`/visit-steps/visits/${visitId}/record-payment`, {
            method: 'POST',
            body: JSON.stringify({
              paymentId: pendingId,
              amount: effectiveAmount,
              method: data.method,
              proofUrl: data.proofUrl || null,
              notes: data.description || null,
              sendReceipt: data.sendReceipt,
            }),
          });
        } else {
          // Authenticated staff route: tenant-checked, records the acting user.
          await fetchApi(`/tenant-payments/payment/${pendingId}/complete`, {
            method: 'POST',
            body: JSON.stringify({
              method: data.method,
              proofUrl: data.proofUrl,
              description: data.description,
              sendReceipt: data.sendReceipt,
            }),
          });
        }
      } else if (visitId) {
        await fetchApi(`/tenant-payments/manual`, {
          method: 'POST',
          body: JSON.stringify({
            visitId,
            amount: effectiveAmount,
            method: data.method,
            proofUrl: data.proofUrl,
            description: data.description,
            sendReceipt: data.sendReceipt,
          }),
        });
      }

      const receipt = data.sendReceipt ? ' The receipt is on its way.' : '';
      toast.success(
        `${effectiveAmount > 0 ? `${formatMinorCurrency(effectiveAmount, recordPayment.currency)} recorded.` : 'Recorded as free.'}${receipt}`,
      );

      if (visitId) {
        // Show the payment straight away; the refetch below confirms it.
        await applyOptimistic(visitId, (v) => ({
          ...v,
          currentState: v.currentState === 'PENDING_PAYMENT' ? 'WAITING' : v.currentState,
          bookingPayments: [
            ...(v.bookingPayments || []).filter(
              (p: AnyFixMe) => p.status !== 'PENDING' && p.status !== 'PENDING_COUNTER',
            ),
            {
              id: `temp-${Date.now()}`,
              status: 'SUCCEEDED',
              amount: effectiveAmount,
              currency: recordPayment.currency,
              method: data.method,
              proofUrl: data.proofUrl,
              description: data.description,
              createdAt: new Date().toISOString(),
            },
          ],
        }));
        queryClient.invalidateQueries({ queryKey: ['messages', visitId] });
        invalidateVisit(visitId);
      }

      if (recordPayment.autoCompleteOnSuccess && visit && !getAwaitingPayment(visit)) {
        try {
          await finalizeComplete({ ...visit, isToken: false }, true);
        } catch (err) {
          console.error('Auto-complete visit failed after recording payment:', err);
        }
      }
    },
    [applyOptimistic, finalizeComplete, invalidateVisit, queryClient, recordPayment],
  );

  // ── Dialogs ────────────────────────────────────────────────────────────────

  const stageProgression = stageModalVisit ? getStepProgression(stageModalVisit) : null;
  const stageSeconds =
    stageModalVisit?.serviceStart && stageOpenedAt
      ? Math.max(0, Math.floor((stageOpenedAt - new Date(stageModalVisit.serviceStart).getTime()) / 1000))
      : 0;

  const isDialogOpen = Boolean(
    startModalVisit ||
      stageModalVisit ||
      paymentAlert ||
      recordPayment.isOpen ||
      invoiceVisitId ||
      cancelVisit ||
      noShowVisit ||
      completeConfirm,
  );

  // The dialogs are portal-less fixed overlays (z-50). The wrapper lifts them
  // above the slide-over sheet, which sits at z-[90].
  const dialogs = (
    <div className="relative z-[110]">
      <StartServiceModal
        visit={startModalVisit}
        isOpen={!!startModalVisit}
        onClose={() => setStartModalVisit(null)}
        onOpenScanner={() => {
          if (onOpenScanner) onOpenScanner();
          else toast.info('Open the Today workbench to scan a QR code.');
        }}
        isLoading={startMutation.isPending}
        formatAppointmentTime={(d: string | Date) =>
          formatAppointmentTime(d, locationZone(allowedLocations, startModalVisit?.locationId, activeLocationId)) || ''
        }
        onStartManual={async (v) => {
          try {
            await startNow(v);
            setStartModalVisit(null);
          } catch {
            /* toasted by the mutation; keep the dialog open to retry */
          }
        }}
      />

      <ConfirmModal
        isOpen={!!completeConfirm}
        onClose={() => setCompleteConfirm(null)}
        onConfirm={executeComplete}
        title={completeConfirm?.title || 'Complete Visit'}
        description={completeConfirm?.message || 'Are you sure you want to complete this visit?'}
        confirmText={completeConfirm?.isEarly ? 'Complete Early' : 'Complete Visit'}
        variant={completeConfirm?.isEarly ? 'warning' : 'primary'}
        isLoading={completeMutation.isPending}
      />

      <CompleteStageModal
        isOpen={!!stageModalVisit}
        onClose={() => setStageModalVisit(null)}
        visit={stageModalVisit}
        currentStep={stageProgression?.current ?? null}
        nextStep={stageProgression?.next ?? null}
        timeInService={formatDuration(stageSeconds)}
        pendingPayment={stageModalVisit ? getVisitPendingPayment(stageModalVisit) : null}
        onRecordPayment={(v: AnyFixMe) => {
          const pending = getVisitPendingPayment(v);
          if (pending) {
            openRecordPayment(v, {
              method: pending.isCounter ? 'CASH' : 'CARD_TERMINAL',
              amountCents: pending.amountCents,
              currency: pending.currency,
              pendingPaymentId: pending.paymentId,
            });
          }
        }}
        onRequestPaymentAlert={(alertData: PendingPaymentAlertData) => setPaymentAlert(alertData)}
        onConfirmAdvance={async (outcome?: string, allowUnpaid?: boolean) => {
          if (!stageModalVisit || !stageProgression?.current?.id) return;
          await advanceStep(stageModalVisit, stageProgression.current.id, outcome || 'COMPLETED', allowUnpaid || false);
        }}
        onConfirmCompleteVisit={async (allowUnpaid?: boolean) => {
          if (!stageModalVisit) return;
          await finalizeComplete(stageModalVisit, allowUnpaid || false);
        }}
      />

      <PaymentPendingAlertModal isOpen={!!paymentAlert} data={paymentAlert} onClose={() => setPaymentAlert(null)} />

      <RecordPaymentModal
        receiptTo={receiptTo(tenant, recordPayment.visit?.customer)}
        receiptByDefault={(tenant?.communicationConfig as { autoSendInvoice?: boolean } | null)?.autoSendInvoice !== false}
        isOpen={recordPayment.isOpen}
        onClose={() => setRecordPayment((prev) => ({ ...prev, isOpen: false }))}
        visit={recordPayment.visit}
        amount={recordPayment.amount}
        currency={recordPayment.currency}
        initialMethod={recordPayment.initialMethod}
        onConfirm={handleRecordPaymentConfirm}
      />

      <InvoiceModal isOpen={!!invoiceVisitId} visitId={invoiceVisitId} onClose={() => setInvoiceVisitId(null)} />

      <CancelVisitModal
        visit={cancelVisit}
        isOpen={!!cancelVisit}
        onClose={() => setCancelVisit(null)}
        isCancelling={isCancelling}
        onConfirmCancel={confirmCancel}
      />

      <Dialog
        open={!!noShowVisit}
        onOpenChange={(open) => {
          if (!open && !isMarkingNoShow) setNoShowVisit(null);
        }}
        className="max-w-md"
      >
        <div className="flex items-center gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning">
            <UserX className="size-5" />
          </div>
          <div className="min-w-0">
            <DialogTitle className="text-base">Mark as No-Show?</DialogTitle>
            <DialogDescription className="mt-1 text-xs">
              Ticket <span className="font-mono font-bold text-primary">{noShowVisit ? getTicketLabel(noShowVisit.visit) : ''}</span>
              {' · '}
              {noShowVisit?.visit?.customer?.name || noShowVisit?.visit?.customerName || 'Walk-in'}
            </DialogDescription>
          </div>
        </div>
        <p className="mt-4 text-sm leading-relaxed text-on-surface-variant">
          This customer did not arrive and their ticket QR was never scanned. Marking as No-Show closes the ticket,
          releases the slot and records no-show metrics in analytics.
        </p>
        <div className="mt-5 flex items-center justify-end gap-2 border-t border-border pt-4">
          <Button variant="ghost" size="sm" onClick={() => setNoShowVisit(null)} disabled={isMarkingNoShow}>
            Dismiss
          </Button>
          <Button variant="destructive" size="sm" loading={isMarkingNoShow} onClick={confirmNoShow}>
            <UserX className="size-4" />
            Confirm No-Show
          </Button>
        </div>
      </Dialog>
    </div>
  );

  return {
    // actions
    call,
    start,
    startNow,
    complete,
    finalizeComplete,
    advanceStep,
    openStageModal,
    runPrimary,
    refresh: (visitId: string) => invalidateVisit(visitId),
    skipStep: (visitId: string, stepId: string) => stepAction.mutate({ visitId, stepId, kind: 'skip' }),
    revertStep: (visitId: string, stepId: string) => stepAction.mutate({ visitId, stepId, kind: 'revert' }),
    requestCancel: (visit: AnyFixMe) => setCancelVisit(visit),
    requestNoShow: (visit: AnyFixMe, reason?: string) => setNoShowVisit({ visit, reason }),
    transfer: (visit: AnyFixMe, nextQueueId: string) => transferMutation.mutateAsync({ visit, nextQueueId }),
    saveNotes: (visit: AnyFixMe, notes: string) => notesMutation.mutateAsync({ visit, notes }),
    saveTags: (visit: AnyFixMe, tags: string[]) => tagsMutation.mutateAsync({ visit, tags }),
    assignResource: (visit: AnyFixMe, resourceId: string) => assignMutation.mutate({ visit, resourceId }),
    openRecordPayment,
    showInvoice: (visitId: string) => setInvoiceVisitId(visitId),
    dismissStart: () => setStartModalVisit(null),
    // state
    callingId: callMutation.isPending ? (callMutation.variables?.visit?.id as string | undefined) : undefined,
    startingId: startMutation.isPending ? (startMutation.variables?.visit?.id as string | undefined) : undefined,
    completingId: completeMutation.isPending
      ? (completeMutation.variables?.visit?.id as string | undefined)
      : undefined,
    isTransferring: transferMutation.isPending,
    isDialogOpen,
    tenant: tenant as AnyFixMe,
    dialogs,
  };
}

export type VisitActionsController = ReturnType<typeof useVisitActions>;
