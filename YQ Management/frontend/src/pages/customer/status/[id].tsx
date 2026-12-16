import { isRecentlyCalled } from '../../../lib/called';
import { toast } from 'sonner';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import { getBackendUrl } from '../../../lib/api';
import {
  Clock,
  XCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  MapPin,
  Stethoscope,
  CreditCard,
  Star,
  FileText,
  Check,
  SkipForward,
  Send,
  Sparkles,
  Download,
  Receipt,
  Share2,
  CalendarPlus,
  QrCode,
  ExternalLink,
  ArrowRight,
  ShoppingBag,
  Plus,
  Minus,
  Info,
  Calendar,
} from 'lucide-react';
import Link from 'next/link';
import { TicketPass } from '@/components/ticket/TicketPass';
import { CustomerPortalShell } from '@/components/customer/CustomerPortalShell';
import { LiveStageTracker } from '@/components/customer/LiveStageTracker';
import { useResilientVisitSync } from '@/hooks/useResilientVisitSync';
import { DEFAULT_BRAND_COLOR } from '@/lib/brand-theme';
import { formatMinorCurrency, ticketTotalCents } from '@/lib/currency';
import { formatBranchTime } from '@/lib/branch-time';
import { useTheme } from '../../../components/ThemeProvider';
import { PaymentStep } from '../../../components/booking/PaymentStep';
import { ConfirmModal } from '../../../components/modals/ConfirmModal';
import { RescheduleModal } from '../../../components/customer/RescheduleModal';
import { trackPortalEvent } from '../../../lib/portal-telemetry';
import { downloadInvoicePdf, formatMoney } from '../../../lib/invoicePdf';
import { downloadIcsCalendar } from '../../../lib/calendarExport';
import { CustomerLiveAlertsBar } from '../../../components/CustomerLiveAlertsBar';
import { Dialog, DialogBody, DialogHeader, DialogTitle } from '@/components/ui';
import { stageProgress } from '../../../lib/stage-progress';

function getStepFieldKey(field: AnyFixMe, idx: number): string {
  return String(field?.id || field?.name || `field_${idx}`);
}

interface TemplateStep {
  type: string;
  isOptional?: boolean;
  customerInstruction?: string | null;
  locationDescription?: string | null;
  floorNumber?: number | null;
  roomNumber?: string | null;
  buildingWing?: string | null;
  stepPrice?: number | null;
  stepPriceCurrency?: string | null;
  isPriceVariable?: boolean;
  formConfig?: {
    fields?: Array<{
      id: string;
      label: string;
      type?: 'text' | 'textarea' | 'select' | 'dropdown' | 'radio' | 'multiselect' | 'checkbox' | 'number' | 'date';
      placeholder?: string;
      required?: boolean;
      options?: string[];
    }>;
  } | null;
  customerView?: {
    title?: string;
    message?: string;
    showEta?: boolean;
    showQueuePosition?: boolean;
    showLocationHint?: boolean;
    locationHint?: string;
    showStaffName?: boolean;
    ctaLabel?: string;
    ctaUrl?: string;
    icon?: string;
    fields?: Array<{
      id: string;
      label: string;
      type?: 'text' | 'textarea' | 'select' | 'dropdown' | 'radio' | 'multiselect' | 'checkbox' | 'number' | 'date';
      placeholder?: string;
      required?: boolean;
      options?: string[];
    }>;
  } | null;
  notifyCustomerOnActivation?: boolean;
  orderItems?: AnyFixMe;
  orderMultiSelect?: boolean;
  orderShowPrices?: boolean;
  orderCatalogId?: string | null;
}

interface VisitStepItem {
  id: string;
  stepOrder: number;
  name: string;
  type?: string;
  status: 'LOCKED' | 'PENDING' | 'QUEUED' | 'ACTIVE' | 'UNLOCKED' | 'DONE' | 'SKIPPED' | 'EXPIRED' | 'DEFERRED';
  formData?: Record<string, unknown>;
  selectedItems?: AnyFixMe;
  amountCharged?: number | null;
  paymentStatus?: string | null;
  templateStep?: TemplateStep;
  deferredUntil?: string | Date | null;
}

async function fetchVisitStatus(accessToken: string) {
  const baseUrl = getBackendUrl();

  const res = await fetch(`${baseUrl}/public-visit/${accessToken}`, {
    headers: { 'Content-Type': 'application/json' },
  });

  if (!res.ok) {
    if (res.status === 404) throw new Error('Visit not found');
    const errBody = await res.json().catch(() => null);
    throw new Error(errBody?.message || 'Failed to fetch visit status');
  }
  return res.json();
}

export default function CustomerLiveStatus() {
  const router = useRouter();
  const { id: accessToken } = router.query;

  // Theme & Modal states
  const { resolvedTheme: theme } = useTheme();
  const [showQrModal, setShowQrModal] = useState<boolean>(false);
  const [showRescheduleModal, setShowRescheduleModal] = useState<boolean>(false);
  const [showConvertModal, setShowConvertModal] = useState<boolean>(false);
  const [isSendingLate, setIsSendingLate] = useState(false);
  const [isConfirmingCheckIn, setIsConfirmingCheckIn] = useState<boolean>(false);
  const [checkInError, setCheckInError] = useState<string>('');
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [countdownSecs, setCountdownSecs] = useState<number | null>(null);

  // CSAT Rating state
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [feedbackText, setFeedbackText] = useState<string>('');
  const [feedbackAnswers, setFeedbackAnswers] = useState<Record<string, string>>({});
  const [isSubmittingRating, setIsSubmittingRating] = useState<boolean>(false);
  const [ratingSubmittedLocally, setRatingSubmittedLocally] = useState<boolean>(false);

  // Form Step state
  const [formResponses, setFormResponses] = useState<Record<string, AnyFixMe>>({});
  const [isSubmittingForm, setIsSubmittingForm] = useState<boolean>(false);

  // Skip Step state
  const [isSkippingStep, setIsSkippingStep] = useState<boolean>(false);
  const [confirmSkipStepId, setConfirmSkipStepId] = useState<string | null>(null);

  // Cancel Appointment state
  const [showCancelAppointmentConfirm, setShowCancelAppointmentConfirm] = useState(false);
  const [isCancellingAppointment, setIsCancellingAppointment] = useState(false);

  // Order Catalog Step state
  const [orderSelections, setOrderSelections] = useState<Record<string, number>>({});
  const [isSubmittingOrder, setIsSubmittingOrder] = useState<boolean>(false);

  const handleCancelAppointment = async () => {
    setIsCancellingAppointment(true);
    try {
      const res = await fetch(`${getBackendUrl()}/public-visit/${accessToken}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cancelReason: 'Cancelled by customer' }),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || 'Failed to cancel appointment');
      }
      trackPortalEvent({ tenantId: data?.token?.tenant?.id, eventType: 'CANCEL_VISIT' });
      toast.success('Appointment cancelled');
      setShowCancelAppointmentConfirm(false);
      refetchRef.current();
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Failed to cancel appointment. Please try again.');
    } finally {
      setIsCancellingAppointment(false);
    }
  };

  const handleRunningLate = async (minutes: number) => {
    if (!accessToken || isSendingLate) return;
    setIsSendingLate(true);
    try {
      const res = await fetch(`${getBackendUrl()}/public-visit/${accessToken}/running-late`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ minutes }),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || 'Could not send your update');
      }
      toast.success(`Thanks — the team knows you're about ${minutes} min late.`);
      triggerRefetch();
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Could not send your update');
    } finally {
      setIsSendingLate(false);
    }
  };

  const handleConfirmArrival = async () => {
    if (!accessToken || isConfirmingCheckIn) return;
    setIsConfirmingCheckIn(true);
    setCheckInError('');
    try {
      const enforceRadius = Boolean(data?.token?.tenant?.customerExperience?.geolocation?.enforceCheckinRadius);
      let coords: { latitude?: number; longitude?: number } = {};
      if (enforceRadius && typeof navigator !== 'undefined' && navigator.geolocation) {
        coords = await new Promise((resolve) => {
          navigator.geolocation.getCurrentPosition(
            (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
            () => resolve({}),
            { enableHighAccuracy: true, timeout: 6000, maximumAge: 30000 },
          );
        });
      }
      const res = await fetch(`${getBackendUrl()}/public-visit/${accessToken}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(coords),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || 'Unable to check in yet');
      }
      trackPortalEvent({
        tenantId: data?.token?.tenant?.id,
        eventType: 'CHECKIN_CONFIRMED',
        hasGeolocation: coords.latitude !== undefined,
      });
      toast.success('Arrival confirmed! Staff have been notified.');
      triggerRefetch();
    } catch (err: unknown) {
      const msg = (err as Error).message || 'Could not confirm check-in';
      setCheckInError(msg);
      toast.error(msg);
    } finally {
      setIsConfirmingCheckIn(false);
    }
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['visit-status', accessToken],
    queryFn: () => fetchVisitStatus(accessToken as string),
    enabled: !!accessToken && typeof accessToken === 'string',
    retry: 1,
    staleTime: 5000,
  });

  const refetchRef = useRef(refetch);
  useEffect(() => {
    refetchRef.current = refetch;
  }, [refetch]);

  const triggerRefetch = useCallback(() => {
    refetchRef.current();
  }, []);

  // Auto-verify Paystack if returning from payment redirect
  const paystackRef = (router.query.paystack_ref || router.query.reference || router.query.trxref) as string | undefined;
  const paystackVerifiedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!paystackRef || paystackVerifiedRef.current === paystackRef) return;
    paystackVerifiedRef.current = paystackRef;

    const baseUrl = getBackendUrl();

    fetch(`${baseUrl}/tenant-payments/public/paystack/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reference: paystackRef }),
    })
      .then((res) => res.json())
      .then((payload) => {
        if (payload?.isSuccessful || payload?.status === 'SUCCEEDED') {
          toast.success('Payment verified successfully!');
          triggerRefetch();
        }
      })
      .catch((err) => {
        console.warn('Paystack redirect verify notice:', err);
      });
  }, [paystackRef, triggerRefetch]);

  const actionHandledRef = useRef<string | null>(null);
  useEffect(() => {
    if (!router.isReady || !data?.token) return;
    const act = typeof router.query.action === 'string' ? router.query.action : '';
    if (!act || actionHandledRef.current === act) return;
    actionHandledRef.current = act;
    const state = data.token.currentState;
    if (act === 'reschedule' && ['SCHEDULED', 'CREATED'].includes(state)) {
      queueMicrotask(() => setShowRescheduleModal(true));
    } else if (act === 'confirm' && ['SCHEDULED', 'CREATED'].includes(state)) {
      queueMicrotask(() => {
        void handleConfirmArrival();
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, router.query.action, data?.token?.id]);

  // Live countdown ticker for waiting ETA
  useEffect(() => {
    const ewtMins = typeof data?.estimatedWaitTime === 'number' ? data.estimatedWaitTime : null;
    const st = data?.token?.currentState;
    if (ewtMins === null || !['WAITING', 'CHECKED_IN'].includes(st)) {
      queueMicrotask(() => setCountdownSecs(null));
      return;
    }
    queueMicrotask(() => setCountdownSecs(Math.max(0, Math.round(ewtMins * 60))));
    const interval = setInterval(() => {
      setCountdownSecs((s) => (s !== null ? Math.max(0, s - 1) : null));
    }, 1000);
    return () => clearInterval(interval);
  }, [data?.estimatedWaitTime, data?.token?.currentState]);

  const visitId = data?.token?.id || data?.id;
  const currentVisitState = (data?.token?.currentState || '').toUpperCase();
  const isTerminalState = ['COMPLETED', 'MISSED', 'NO_SHOW', 'CANCELLED', 'ABANDONED'].includes(currentVisitState);

  const fetchVisitSnapshot = useCallback(async () => {
    await refetchRef.current();
  }, []);

  const {
    connectionState,
    secondsAgo,
    isRefreshing,
    manualRefresh,
  } = useResilientVisitSync({
    isTerminal: !data?.token || isTerminalState,
    onFetchSnapshot: fetchVisitSnapshot,
    socketJoin:
      visitId && typeof accessToken === 'string'
        ? {
            visitId,
            accessToken,
            queueId: data?.token?.queueId,
            tenantId: data?.token?.tenant?.id,
          }
        : null,
    pollIntervalMs: 25000,
  });

  // Loading State
  if (isLoading) {
    return (
      <CustomerPortalShell title="Loading Ticket Status" mode="compact" maxWidth="sm">
        <div className="flex flex-col items-center justify-center py-20 text-on-surface">
          <Loader2 className="w-10 h-10 text-primary motion-safe:animate-spin" />
          <p className="mt-4 font-medium text-on-surface-variant">Loading your status...</p>
        </div>
      </CustomerPortalShell>
    );
  }

  // Error State
  if (error && !data) {
    return (
      <CustomerPortalShell title="Visit Not Found" lookupHref="/customer/lookup" mode="compact" maxWidth="sm">
        <div className="bg-card p-8 rounded-xl shadow-sm max-w-sm w-full mx-auto text-center border border-border">
          <XCircle className="w-12 h-12 text-danger mx-auto mb-4" />
          <h1 className="text-xl font-bold mb-2 text-on-surface">Visit Not Found</h1>
          <p className="text-on-surface-variant text-sm mb-6">
            {(error as Error)?.message && (error as Error).message !== 'Visit not found'
              ? (error as Error).message
              : 'This link may have expired or is invalid. Please re-scan the QR code or look up your bookings.'}
          </p>
          <div className="flex flex-col gap-2">
            <Link
              href="/customer/lookup"
              className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary text-primary-foreground px-4 text-sm font-bold"
            >
              Find My Bookings
            </Link>
            <button
              type="button"
              onClick={() => router.back()}
              className="text-xs text-on-surface-variant hover:underline font-medium py-2 cursor-pointer"
            >
              Go Back
            </button>
          </div>
        </div>
      </CustomerPortalShell>
    );
  }

  if (!data) return null;

  // Variables mapping
  const { position, estimatedWaitTime: ewt } = data;
  const {
    displayId,
    currentState,
    customer,
    service,
    location,
    tenant,
    scheduledTime,
    visitSteps = [],
    rating: savedRating,
    feedbackText: savedFeedbackText,
  } = data.token || {};

  const customerName = customer?.name || 'Guest';
  const serviceName = service?.name || 'Service';
  const locationName = location?.name || '';
  const tenantName = tenant?.name || '';

  const isCalled = isRecentlyCalled(currentState, (data.token as AnyFixMe)?.metadata);
  const isServing = currentState === 'IN_SERVICE';
  const isPendingPayment = currentState === 'PENDING_PAYMENT';
  const isCompleted = currentState === 'COMPLETED';
  const isDone = ['COMPLETED', 'MISSED', 'NO_SHOW', 'CANCELLED', 'ABANDONED'].includes(currentState);
  const isScheduled = currentState === 'SCHEDULED' || currentState === 'CREATED';
  const brandPrimary =
    tenant?.planFeatures?.customBranding !== false && tenant?.branding?.primaryColor
      ? tenant.branding.primaryColor
      : DEFAULT_BRAND_COLOR;
  const isOnlineGatewayEnabled = Boolean(
    tenant?.paymentAccount?.accountStatus === 'ENABLED' &&
      (tenant?.paymentAccount?.chargesEnabled ||
        tenant?.paymentAccount?.paystackSubaccountCode ||
        tenant?.paymentAccount?.connectedAccountId),
  );
  const isQueuePaused = Boolean(
    data.isQueuePaused ||
      data.token?.queue?.status === 'PAUSED' ||
      data.token?.queue?.status === 'PAUSED_FOR_EMERGENCY'
  );

  const handleAddToCalendar = () => {
    if (!scheduledTime) return;
    const startDate = new Date(scheduledTime);
    downloadIcsCalendar({
      title: `${serviceName} - ${tenantName || 'Appointment'}`,
      description: `Appointment reference ${displayId || 'Queue Ticket'} for ${customerName}${tenantName ? ` at ${tenantName}` : ''}.`,
      location: locationName || tenantName || '',
      startDate,
      durationMinutes: 30,
    });
    toast.success('Calendar event (.ics) downloaded');
  };

  const handleShare = async () => {
    if (typeof window === 'undefined') return;
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Live Status: ${customerName}`,
          text: `Track live visit status for ${customerName}${tenantName ? ` at ${tenantName}` : ''}`,
          url,
        });
        return;
      } catch {
        // Fall back to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setIsCopied(true);
      toast.success('Live tracking link copied to clipboard!');
      setTimeout(() => setIsCopied(false), 2500);
    } catch {
      toast.error('Could not copy link');
    }
  };

  // Active step in the journey
  const activeStep: VisitStepItem | undefined = visitSteps.find(
    (s: VisitStepItem) => s.status === 'ACTIVE' || s.status === 'UNLOCKED'
  );

  const isPaymentRequired =
    (activeStep?.templateStep?.type === 'PAYMENT' || activeStep?.type === 'PAYMENT') &&
    (!activeStep.paymentStatus || activeStep.paymentStatus === 'PENDING');
  const stripeAccountId = tenant?.paymentAccount?.connectedAccountId;

  const isFormStep =
    (activeStep?.templateStep?.type === 'FORM' || activeStep?.type === 'FORM') &&
    activeStep.status === 'ACTIVE';

  const isSkippable = Boolean(activeStep?.templateStep?.isOptional && activeStep?.status === 'ACTIVE');

  // Submit Form Handler
  const handleSubmitForm = async (stepId: string, stepFields: AnyFixMe[] = []) => {
    if (!accessToken) return;
    const missingField = stepFields.find((field, idx) => {
      if (!field?.required) return false;
      const key = getStepFieldKey(field, idx);
      const val = formResponses[key];
      if (Array.isArray(val)) return val.length === 0;
      if (field.type === 'checkbox') return !val;
      return val === undefined || val === null || String(val).trim() === '';
    });
    if (missingField) {
      toast.error(`Please complete "${missingField.label || 'required field'}" before submitting.`);
      return;
    }

    setIsSubmittingForm(true);
    try {
      const baseUrl = getBackendUrl();

      const res = await fetch(`${baseUrl}/public-visit/${accessToken}/submit-form/${stepId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ formData: formResponses }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || 'Failed to submit form');
      }

      toast.success('Information submitted successfully!');
      setFormResponses({});
      triggerRefetch();
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Error submitting form. Please try again.');
    } finally {
      setIsSubmittingForm(false);
    }
  };

  const isOrderStep =
    (activeStep?.templateStep?.type === 'ORDER' || activeStep?.type === 'ORDER') &&
    activeStep.status === 'ACTIVE';

  const handleSubmitOrder = async (stepId: string) => {
    if (!accessToken) return;
    setIsSubmittingOrder(true);
    try {
      const baseUrl = getBackendUrl();

      const items = (activeStep?.templateStep?.orderItems as AnyFixMe[]) || [];
      const selectedList = Object.entries(orderSelections)
        .filter(([_, qty]) => qty > 0)
        .map(([itemId, qty]) => {
          const item = items.find((i) => (i.id || i.itemId) === itemId);
          return {
            itemId,
            name: item?.name || 'Item',
            category: item?.category,
            qty,
            unitPrice: item?.unitPrice || 0,
            lineTotal: (item?.unitPrice || 0) * qty,
          };
        });

      if (selectedList.length === 0) {
        toast.error('Please select at least one item before continuing');
        setIsSubmittingOrder(false);
        return;
      }

      const res = await fetch(`${baseUrl}/public-visit/${accessToken}/submit-order/${stepId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectedItems: selectedList }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || 'Failed to submit order');
      }

      toast.success('Order submitted successfully!');
      setOrderSelections({});
      triggerRefetch();
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Error submitting order. Please try again.');
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  // Skip Step Handler
  const handleSkipStep = async (stepId: string) => {
    if (!accessToken) return;
    setIsSkippingStep(true);
    try {
      const baseUrl = getBackendUrl();

      const res = await fetch(`${baseUrl}/public-visit/${accessToken}/skip-step/${stepId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.message || 'Failed to skip step');
      }

      toast.success('Step skipped successfully');
      setConfirmSkipStepId(null);
      triggerRefetch();
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Error skipping step');
    } finally {
      setIsSkippingStep(false);
    }
  };

  // Submit CSAT Rating Handler
  const handleSubmitRating = async () => {
    if (!accessToken || rating < 1) return;
    setIsSubmittingRating(true);
    try {
      const baseUrl = getBackendUrl();

      const res = await fetch(`${baseUrl}/public-visit/${accessToken}/rate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating,
          feedbackText: feedbackText.trim() || undefined,
          feedbackAnswers:
            Object.keys(feedbackAnswers).length > 0 ? feedbackAnswers : undefined,
        }),
      });

      if (!res.ok) {
        throw new Error('Failed to submit rating');
      }

      toast.success('Thank you for your feedback!');
      setRatingSubmittedLocally(true);
      triggerRefetch();
    } catch (err: unknown) {
      toast.error((err as Error).message || 'Failed to submit feedback');
    } finally {
      setIsSubmittingRating(false);
    }
  };

  // Completed visit turnaround duration
  const completedDurationMins = (() => {
    if (!isCompleted || !data.token?.completedAt) return null;
    const start = data.token?.checkInTime || data.token?.createdAt;
    if (!start) return null;
    const diff =
      (new Date(data.token.completedAt).getTime() - new Date(start).getTime()) /
      60000;
    return Math.max(1, Math.round(diff));
  })();

  const {
    total: totalSteps,
    done: completedStepsCount,
    fulfilled: fulfilledStepsCount,
  } = stageProgress<VisitStepItem>(visitSteps);
  // A closed ticket must not present skipped stages as work that happened.
  const shownStepsCount = isDone ? fulfilledStepsCount : completedStepsCount;
  const progressPercent = isCompleted
    ? 100
    : totalSteps > 0
      ? Math.round((shownStepsCount / totalSteps) * 100)
      : 0;

  return (
    <CustomerPortalShell
      tenant={tenant}
      title={`Live Queue Status | ${customerName}`}
      subtitle={locationName || serviceName}
      lookupHref="/customer/lookup"
      maxWidth="sm"
    >
      <div className="max-w-md mx-auto w-full flex flex-col bg-card border border-border rounded-xl shadow-sm relative overflow-hidden">

        <div className="p-4 sm:p-5 flex-1 flex flex-col z-10 space-y-4 sm:space-y-5 pb-[max(env(safe-area-inset-bottom),1.5rem)]">
          {/* Greeting & Customer Subheading */}
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-[10px] sm:text-xs font-semibold text-slate-400 dark:text-zinc-400 uppercase tracking-wider">
                Live Status & Journey
              </p>
              <h1 className="text-base sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
                Hi, {customerName}
              </h1>
            </div>
            <button
              onClick={() => setShowQrModal(true)}
              className="shrink-0 flex items-center gap-1.5 min-h-9 px-3 py-1.5 rounded-xl border text-xs font-bold transition-opacity hover:opacity-90 shadow-xs cursor-pointer"
              style={{
                backgroundColor: 'var(--brand-soft)',
                borderColor: 'var(--brand-border)',
                color: 'var(--brand-ink)',
              }}
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Show QR</span>
            </button>
          </div>

          {!isDone && (
            <CustomerLiveAlertsBar
              ticketId={visitId}
              tenantId={tenant?.id}
              customerPhone={customer?.phone}
              hasEmail={Boolean(customer?.email)}
              stageName={activeStep?.name}
              isServing={isServing || isCalled}
              isCompleted={isDone}
              whatsappConnected={(tenant as AnyFixMe)?.whatsappConnected}
              pwaEnabled={(tenant as AnyFixMe)?.customerExperience?.pwa?.enabled !== false}
              webPushEnabled={(tenant as AnyFixMe)?.communicationChannels?.webPush !== false}
              emailEnabled={(tenant as AnyFixMe)?.communicationChannels?.email !== false}
              pwaPromptMessage={(tenant as AnyFixMe)?.customerExperience?.pwa?.promptMessage}
              connectionState={connectionState}
              secondsAgo={secondsAgo}
              onAddToCalendar={isScheduled && scheduledTime ? handleAddToCalendar : undefined}
              compact
            />
          )}

          {/* ── Main Status Card ── */}
          <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
            {/* Ticket & Badge header */}
            <div className="flex justify-between items-start gap-2">
              <div className="min-w-0 flex-1">
                <span className="text-[11px] font-bold text-on-surface-variant uppercase tracking-widest block mb-0.5">
                  Ticket Number
                </span>
                <span className="text-2xl sm:text-4xl font-black font-mono tracking-tight truncate block" style={{ color: 'var(--brand-ink)' }}>
                  {displayId || (data.id as string)?.substring(0, 8).toUpperCase() || '—'}
                </span>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0 max-w-[50%]">
                <span
                  className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold truncate max-w-full"
                  style={{ backgroundColor: 'var(--brand-soft)', color: 'var(--brand-ink)' }}
                >
                  {serviceName}
                </span>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase border truncate max-w-full ${
                    currentState === 'WAITING' || currentState === 'CHECKED_IN'
                      ? 'bg-info-soft text-info border-info/30'
                      : currentState === 'IN_SERVICE' || currentState === 'CALLED'
                      ? 'bg-success-soft text-success border-success/30'
                      : currentState === 'SCHEDULED'
                      ? 'bg-surface-container text-on-surface border-border'
                      : ['CANCELLED', 'MISSED', 'NO_SHOW'].includes(currentState)
                      ? 'bg-danger-soft text-danger border-danger/30'
                      : 'bg-surface-container text-on-surface-variant border-border'
                  }`}
                >
                  {currentState?.replace(/_/g, ' ')}
                </span>
              </div>
            </div>

            {!isDone && (
              <LiveStageTracker
                currentState={isCalled ? 'CALLED' : currentState}
                position={typeof position === 'number' ? position : 0}
                estimatedWaitTime={typeof ewt === 'number' ? ewt : undefined}
                ewtSeconds={countdownSecs}
                counterName={data?.token?.counter?.name}
                staffName={data?.token?.assignedStaff?.name}
                isQueuePaused={isQueuePaused}
                scheduledTime={scheduledTime}
                timezone={location?.timezone}
                visitSteps={visitSteps}
                connectionState={connectionState}
                secondsAgo={secondsAgo}
                isRefreshing={isRefreshing}
                onManualRefresh={manualRefresh}
                onConfirmCheckIn={
                  isScheduled || (currentState === 'WAITING' && Boolean(scheduledTime))
                    ? handleConfirmArrival
                    : undefined
                }
                isCheckingIn={isConfirmingCheckIn}
                onRunningLate={isScheduled || currentState === 'WAITING' ? handleRunningLate : undefined}
                runningLateMinutes={(data?.token as AnyFixMe)?.metadata?.runningLate?.minutes ?? null}
                isSendingLate={isSendingLate}
                onConvertToBooking={
                  currentState === 'WAITING' &&
                  !scheduledTime &&
                  (service as AnyFixMe)?.allowAppointments !== false
                    ? () => setShowConvertModal(true)
                    : undefined
                }
                checkInError={checkInError}
                geofenceRequired={Boolean((tenant as AnyFixMe)?.customerExperience?.geolocation?.enforceCheckinRadius)}
                bookNewHref={
                  tenant?.subdomain
                    ? `/t/${encodeURIComponent(tenant.subdomain)}/booking`
                    : tenant?.id
                      ? `/book/${encodeURIComponent(tenant.id)}`
                      : '/customer/lookup'
                }
                lookupHref="/customer/lookup"
              />
            )}

            {/* ── Pending Online Payment Banner ── */}
            {isPendingPayment && (
              <div className="bg-warning-soft/60 border border-warning/30 rounded-2xl p-4 text-center space-y-1.5">
                <CreditCard className="size-7 text-warning mx-auto" />
                <h3 className="text-sm font-bold text-on-surface">
                  Payment Pending Confirmation
                </h3>
                <p className="text-xs text-on-surface-variant">
                  Complete your payment step below (or at the counter) to activate your queue spot.
                </p>
              </div>
            )}

            {/* ── Scheduled Reschedule & Cancel Actions ── */}
            {isScheduled && (
              <div className="flex items-center justify-center gap-4 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowRescheduleModal(true)}
                  className="inline-flex min-h-11 items-center gap-1.5 px-3 text-xs font-semibold text-primary hover:underline cursor-pointer"
                >
                  <Calendar className="size-3.5" />
                  <span>Reschedule</span>
                </button>
                <span className="text-on-surface-variant/40">•</span>
                <button
                  type="button"
                  onClick={() => setShowCancelAppointmentConfirm(true)}
                  className="inline-flex min-h-11 items-center px-3 text-xs font-semibold text-danger hover:underline cursor-pointer"
                >
                  Cancel Appointment
                </button>
              </div>
            )}

            {/* ── Completed Turnaround Stats ── */}
            {isCompleted && (
              <div className="grid grid-cols-2 gap-2 sm:gap-3">
                <div className="bg-emerald-50/60 dark:bg-emerald-950/20 rounded-xl sm:rounded-2xl p-3 sm:p-4 border border-emerald-200/80 dark:border-emerald-800/60 flex flex-col justify-center min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5 sm:mb-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="text-[10px] sm:text-[11px] font-bold text-emerald-800 dark:text-emerald-300 uppercase tracking-wider truncate">
                      Status
                    </span>
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-emerald-700 dark:text-emerald-300 truncate">
                    Fulfilled ✓
                  </div>
                  <span className="text-[10px] sm:text-[11px] text-emerald-700/80 dark:text-emerald-400/80 mt-0.5 truncate block">
                    All stages completed
                  </span>
                </div>

                <div className="bg-slate-50 dark:bg-zinc-900 rounded-xl sm:rounded-2xl p-3 sm:p-4 border border-slate-100 dark:border-zinc-800 flex flex-col justify-center min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5 sm:mb-1">
                    <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 dark:text-zinc-400 uppercase tracking-wider truncate">
                      Turnaround
                    </span>
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white truncate">
                    {completedDurationMins ? `~${completedDurationMins} min` : 'Completed'}
                  </div>
                  <span className="text-[10px] sm:text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 truncate block">
                    Total duration
                  </span>
                </div>
              </div>
            )}

            {/* ── Done State Notice ── */}
            {isDone && !isCompleted && (
              <div className="bg-rose-50/80 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/40 rounded-xl sm:rounded-2xl p-4 sm:p-5 text-left space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-900/50 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                    {currentState === 'NO_SHOW' ? (
                      <Clock className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                    ) : (
                      <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <h3 className="text-sm sm:text-base font-bold text-rose-950 dark:text-rose-200">
                        {currentState === 'NO_SHOW'
                          ? 'Visit Closed — Marked as No-Show'
                          : currentState === 'MISSED'
                          ? 'Calling Window Expired — Ticket Missed'
                          : 'Booking Cancelled'}
                      </h3>
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300">
                        {currentState?.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-rose-900/80 dark:text-rose-300/80 leading-relaxed">
                      {(data.token as AnyFixMe)?.cancelReason ||
                        (data.token as AnyFixMe)?.metadata?.noShow?.reason ||
                        (data.token as AnyFixMe)?.metadata?.cancellation?.reason ||
                        (currentState === 'NO_SHOW'
                          ? 'Wait time exceeded maximum allowable threshold without arrival.'
                          : 'This ticket was closed and is no longer active in the live queue.')}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-rose-200/60 dark:border-rose-900/40 flex items-center justify-between text-[11px] text-rose-800/80 dark:text-rose-400">
                  <span>
                    Closed at:{' '}
                    {(data.token as AnyFixMe)?.completedAt
                      ? formatBranchTime((data.token as AnyFixMe).completedAt, location?.timezone, {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Recently'}
                  </span>
                  <Link
                    href={
                      tenant?.subdomain
                        ? `/t/${encodeURIComponent(tenant.subdomain)}/booking`
                        : tenant?.id
                          ? `/book/${encodeURIComponent(tenant.id)}`
                          : '/customer/lookup'
                    }
                    className="inline-flex min-h-11 items-center gap-1 font-bold text-danger underline"
                  >
                    <span>Book a New Appointment</span> &rarr;
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* Quick Action Toolbar */}
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            <button
              onClick={() => setShowQrModal(true)}
              className="flex min-h-14 flex-col items-center justify-center gap-1 p-2 sm:p-2.5 rounded-xl sm:rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200/80 dark:border-zinc-800/80 hover:border-indigo-500/40 text-slate-700 dark:text-zinc-300 transition-all shadow-xs active:scale-95"
            >
              <QrCode className="w-4 h-4 text-indigo-500 shrink-0" />
              <span className="text-xs font-semibold truncate block w-full text-center">QR Pass</span>
            </button>

            {isScheduled && scheduledTime ? (
              <button
                onClick={handleAddToCalendar}
                className="flex min-h-14 flex-col items-center justify-center gap-1 p-2 sm:p-2.5 rounded-xl sm:rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200/80 dark:border-zinc-800/80 hover:border-purple-500/40 text-slate-700 dark:text-zinc-300 transition-all shadow-xs active:scale-95"
              >
                <CalendarPlus className="w-4 h-4 text-purple-500 shrink-0" />
                <span className="text-xs font-semibold truncate block w-full text-center">Calendar</span>
              </button>
            ) : (
              <Link
                href={`/public/ticket/${accessToken || visitId}`}
                className="flex min-h-14 flex-col items-center justify-center gap-1 p-2 sm:p-2.5 rounded-xl sm:rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200/80 dark:border-zinc-800/80 hover:border-indigo-500/40 text-slate-700 dark:text-zinc-300 transition-all shadow-xs active:scale-95 text-center"
              >
                <ExternalLink className="w-4 h-4 text-indigo-500 shrink-0" />
                <span className="text-xs font-semibold truncate block w-full text-center">Digital Pass</span>
              </Link>
            )}

            <button
              onClick={handleShare}
              className="flex min-h-14 flex-col items-center justify-center gap-1 p-2 sm:p-2.5 rounded-xl sm:rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200/80 dark:border-zinc-800/80 hover:border-emerald-500/40 text-slate-700 dark:text-zinc-300 transition-all shadow-xs active:scale-95"
            >
              {isCopied ? <Check className="w-4 h-4 text-emerald-500 shrink-0" /> : <Share2 className="w-4 h-4 text-emerald-500 shrink-0" />}
              <span className="text-xs font-semibold truncate block w-full text-center">{isCopied ? 'Copied!' : 'Share'}</span>
            </button>
          </div>

          {/* ── Active Step Highlight Card (Location Guidance, Instructions, Skip, Form, Payment) ── */}
          {activeStep && !isDone && (
            <div className="bg-gradient-to-b from-indigo-50/50 to-white dark:from-indigo-950/20 dark:to-zinc-900 border-2 border-indigo-500/30 dark:border-indigo-500/20 rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-sm space-y-3.5 sm:space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-indigo-600 animate-ping" />
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    Current Stage: Step {activeStep.stepOrder}
                  </span>
                </div>
                {activeStep.templateStep?.isOptional && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-400">
                    OPTIONAL
                  </span>
                )}
              </div>

              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                  {activeStep.name}
                </h3>
                {activeStep.templateStep?.customerView?.title && (
                  <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 mt-0.5">
                    {activeStep.templateStep.customerView.title}
                  </p>
                )}
              </div>

              {/* Location Guidance */}
              {(activeStep.templateStep?.locationDescription ||
                activeStep.templateStep?.roomNumber ||
                activeStep.templateStep?.floorNumber ||
                activeStep.templateStep?.buildingWing ||
                activeStep.templateStep?.customerView?.locationHint) && (
                <div className="p-3 sm:p-3.5 rounded-xl sm:rounded-2xl bg-white dark:bg-zinc-950 border border-slate-200/80 dark:border-zinc-800 flex items-start gap-2.5 sm:gap-3 shadow-xs">
                  <MapPin className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-500 shrink-0 mt-0.5" />
                  <div className="text-xs min-w-0">
                    <span className="font-bold text-slate-800 dark:text-zinc-200 block mb-0.5">
                      Where to go:
                    </span>
                    <p className="text-slate-600 dark:text-zinc-400 leading-relaxed break-words">
                      {activeStep.templateStep?.customerView?.locationHint ||
                        activeStep.templateStep?.locationDescription}
                      {(activeStep.templateStep?.roomNumber || activeStep.templateStep?.floorNumber) && (
                        <span className="block mt-1 font-medium text-indigo-600 dark:text-indigo-400">
                          {activeStep.templateStep.buildingWing && `${activeStep.templateStep.buildingWing} Wing • `}
                          {activeStep.templateStep.floorNumber && `Floor ${activeStep.templateStep.floorNumber} `}
                          {activeStep.templateStep.roomNumber && `• Room ${activeStep.templateStep.roomNumber}`}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
              )}

              {/* Customer Instruction */}
              {(activeStep.templateStep?.customerInstruction ||
                activeStep.templateStep?.customerView?.message) && (
                <div className="p-3 sm:p-3.5 rounded-xl sm:rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-900 dark:text-indigo-200 flex items-start gap-2.5 sm:gap-3">
                  <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                  <div className="text-xs leading-relaxed min-w-0">
                    <span className="font-bold block mb-0.5">Instructions:</span>
                    <p className="break-words">
                      {activeStep.templateStep.customerInstruction ||
                        activeStep.templateStep.customerView?.message}
                    </p>
                  </div>
                </div>
              )}

              {/* Form Step Submission UI */}
              {isFormStep && (
                <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 space-y-3">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-zinc-200">
                    <FileText className="w-4 h-4 text-indigo-500" />
                    Please fill out this form
                  </div>

                  {(() => {
                    const formFields =
                      activeStep.templateStep?.formConfig?.fields ||
                      activeStep.templateStep?.customerView?.fields ||
                      [];
                    return formFields.length > 0 ? (
                    <div className="space-y-3">
                      {formFields.map((field: AnyFixMe, idx: number) => {
                        const fieldKey = getStepFieldKey(field, idx);
                        const val = formResponses[fieldKey];
                        return (
                        <div key={fieldKey} className="space-y-1.5">
                          <label className="text-xs font-medium text-on-surface block">
                            {field.label} {field.required && <span className="text-danger">*</span>}
                          </label>
                          {field.type === 'textarea' ? (
                            <textarea
                              rows={3}
                              placeholder={field.placeholder || ''}
                              value={val || ''}
                              onChange={(e) =>
                                setFormResponses({ ...formResponses, [fieldKey]: e.target.value })
                              }
                              className="w-full text-base sm:text-sm p-2.5 rounded-xl border border-border bg-surface-container-lowest focus:outline-none focus:ring-2 focus:ring-primary/30"
                            />
                          ) : field.type === 'select' || field.type === 'dropdown' ? (
                            <select
                              value={val || ''}
                              onChange={(e) =>
                                setFormResponses({ ...formResponses, [fieldKey]: e.target.value })
                              }
                              className="w-full min-h-11 text-base sm:text-sm px-3 py-2 rounded-xl border border-border bg-surface-container-lowest focus:outline-none focus:ring-2 focus:ring-primary/30"
                            >
                              <option value="">Select an option</option>
                              {(field.options || []).map((opt: string) => (
                                <option key={opt} value={opt}>{opt}</option>
                              ))}
                            </select>
                          ) : field.type === 'radio' ? (
                            <div className="space-y-1.5 rounded-xl border border-border bg-surface-container-lowest p-2.5">
                              {(field.options || []).map((opt: string) => (
                                <label key={opt} className="flex min-h-11 items-center gap-2.5 px-2 text-xs text-on-surface cursor-pointer">
                                  <input
                                    type="radio"
                                    name={`step-form-${fieldKey}`}
                                    value={opt}
                                    checked={val === opt}
                                    onChange={() =>
                                      setFormResponses({ ...formResponses, [fieldKey]: opt })
                                    }
                                    style={{ accentColor: brandPrimary }}
                                  />
                                  <span>{opt}</span>
                                </label>
                              ))}
                            </div>
                          ) : field.type === 'multiselect' ? (
                            <div className="space-y-1.5 rounded-xl border border-border bg-surface-container-lowest p-2.5">
                              {(field.options || []).map((opt: string) => {
                                const arr: string[] = Array.isArray(val) ? val : [];
                                return (
                                  <label key={opt} className="flex min-h-11 items-center gap-2.5 px-2 text-xs text-on-surface cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={arr.includes(opt)}
                                      onChange={(e) => {
                                        const next = e.target.checked
                                          ? [...arr, opt]
                                          : arr.filter((x) => x !== opt);
                                        setFormResponses({ ...formResponses, [fieldKey]: next });
                                      }}
                                      className="size-4 rounded"
                                      style={{ accentColor: brandPrimary }}
                                    />
                                    <span>{opt}</span>
                                  </label>
                                );
                              })}
                            </div>
                          ) : field.type === 'checkbox' ? (
                            <label className="flex min-h-11 items-center gap-2.5 text-xs text-on-surface cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(val)}
                                onChange={(e) =>
                                  setFormResponses({ ...formResponses, [fieldKey]: e.target.checked })
                                }
                                className="size-4 rounded"
                                style={{ accentColor: brandPrimary }}
                              />
                              <span>{field.placeholder || 'Yes, I confirm'}</span>
                            </label>
                          ) : (
                            <input
                              type={field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text'}
                              placeholder={field.placeholder || ''}
                              value={val || ''}
                              onChange={(e) =>
                                setFormResponses({ ...formResponses, [fieldKey]: e.target.value })
                              }
                              className="w-full min-h-11 text-base sm:text-sm p-2.5 rounded-xl border border-border bg-surface-container-lowest focus:outline-none focus:ring-2 focus:ring-primary/30"
                            />
                          )}
                        </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <label className="text-xs font-medium text-on-surface block">
                        Your response / Notes:
                      </label>
                      <textarea
                        rows={3}
                        placeholder="Enter requested information..."
                        value={formResponses['response'] || ''}
                        onChange={(e) =>
                          setFormResponses({ ...formResponses, response: e.target.value })
                        }
                        className="w-full text-base sm:text-sm p-2.5 rounded-xl border border-border bg-surface-container-lowest focus:outline-none focus:ring-2 focus:ring-primary/30"
                      />
                    </div>
                  );
                  })()}

                  <button
                    type="button"
                    onClick={() =>
                      handleSubmitForm(
                        activeStep.id,
                        activeStep.templateStep?.formConfig?.fields ||
                          activeStep.templateStep?.customerView?.fields ||
                          [],
                      )
                    }
                    disabled={isSubmittingForm}
                    className="w-full min-h-11 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl font-bold text-xs transition-opacity hover:opacity-90 shadow-xs disabled:opacity-50 cursor-pointer"
                    style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                  >
                    {isSubmittingForm ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    Submit Form & Continue
                  </button>
                </div>
              )}

              {/* Order / Menu Selection Step UI */}
              {isOrderStep && (
                <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ShoppingBag className="w-4 h-4 text-indigo-500" />
                      <h4 className="font-bold text-xs text-slate-900 dark:text-white">
                        {activeStep.name || "Select Your Items / Menu"}
                      </h4>
                    </div>
                    {activeStep.templateStep?.orderShowPrices !== false && (
                      <span className="text-xs font-mono font-bold text-primary">
                        Total:{' '}
                        {formatMinorCurrency(
                          Object.entries(orderSelections).reduce((acc, [id, qty]) => {
                            const item = ((activeStep.templateStep?.orderItems as AnyFixMe[]) || []).find((i) => (i.id || i.itemId) === id);
                            return acc + ((item?.unitPrice || 0) * qty);
                          }, 0),
                          activeStep.templateStep?.stepPriceCurrency || service?.priceCurrency || 'ZAR',
                        )}
                      </span>
                    )}
                  </div>

                  {/* Items list */}
                  {(() => {
                    const items = (activeStep.templateStep?.orderItems as AnyFixMe[]) || [];
                    if (items.length === 0) {
                      return (
                        <div className="p-4 bg-slate-50 dark:bg-zinc-900 rounded-xl text-center text-xs text-slate-500">
                          No items available for selection on this step.
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {items.map((item: AnyFixMe, idx: number) => {
                          const itemId = item.id || item.itemId || `item_${idx}`;
                          const currentQty = orderSelections[itemId] || 0;
                          const showPrice = activeStep.templateStep?.orderShowPrices !== false;

                          return (
                            <div
                              key={itemId}
                              className="p-3 bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-xl flex items-center justify-between gap-3 shadow-xs"
                            >
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                                    {item.name}
                                  </span>
                                  {item.category && (
                                    <span className="text-[10px] px-1.5 py-0.2 rounded-md bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-medium">
                                      {item.category}
                                    </span>
                                  )}
                                </div>
                                {item.description && (
                                  <p className="text-[10px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                                    {item.description}
                                  </p>
                                )}
                                {showPrice && item.unitPrice > 0 && (
                                  <span className="text-xs font-mono font-semibold text-on-surface block mt-0.5">
                                    {formatMinorCurrency(
                                      item.unitPrice,
                                      item.currency || activeStep.templateStep?.stepPriceCurrency || service?.priceCurrency || 'ZAR',
                                    )}
                                  </span>
                                )}
                              </div>

                              {/* Stepper */}
                              <div className="flex items-center gap-1.5 bg-surface-container rounded-lg p-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (currentQty > 0) {
                                      setOrderSelections({
                                        ...orderSelections,
                                        [itemId]: currentQty - 1,
                                      });
                                    }
                                  }}
                                  disabled={currentQty === 0}
                                  aria-label={`Decrease quantity of ${item.name}`}
                                  className="size-11 rounded-lg flex items-center justify-center text-on-surface hover:bg-card disabled:opacity-30 transition-colors cursor-pointer"
                                >
                                  <Minus className="size-4" aria-hidden="true" />
                                </button>
                                <span className="w-5 text-center text-xs font-bold font-mono text-slate-900 dark:text-white">
                                  {currentQty}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const max = item.maxQty || 10;
                                    if (currentQty < max) {
                                      setOrderSelections({
                                        ...orderSelections,
                                        [itemId]: currentQty + 1,
                                      });
                                    }
                                  }}
                                  disabled={currentQty >= (item.maxQty || 10)}
                                  aria-label={`Increase quantity of ${item.name}`}
                                  className="size-11 rounded-lg flex items-center justify-center text-on-surface hover:bg-card disabled:opacity-30 transition-colors cursor-pointer"
                                >
                                  <Plus className="size-4" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}

                  <button
                    onClick={() => handleSubmitOrder(activeStep.id)}
                    disabled={isSubmittingOrder || Object.values(orderSelections).every((q) => q === 0)}
                    className="w-full min-h-11 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl font-bold text-xs transition-opacity hover:opacity-90 shadow-xs disabled:opacity-50 cursor-pointer"
                    style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                  >
                    {isSubmittingOrder ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    Confirm & Place Order
                  </button>
                </div>
              )}

              {/* Payment Step UI */}
              {isPaymentRequired && (
                <div className="pt-2 border-t border-slate-100 dark:border-zinc-800">
                  <div className="flex items-center gap-2 mb-3">
                    <CreditCard className="w-4 h-4 text-indigo-500" />
                    <h4 className="font-bold text-xs text-slate-900 dark:text-white">
                      Payment Required to Proceed
                    </h4>
                  </div>
                  {isOnlineGatewayEnabled ? (
                    <PaymentStep
                      tenantId={tenant?.id}
                      amount={activeStep.templateStep?.stepPrice || data.token?.visitInvoice?.total || service?.basePrice || 0}
                      currency={activeStep.templateStep?.stepPriceCurrency || service?.priceCurrency || 'ZAR'}
                      stripeAccountId={stripeAccountId}
                      isDark={theme === 'dark'}
                      customerName={data.token?.customer?.name || undefined}
                      customerEmail={data.token?.customer?.email || undefined}
                      customerPhone={data.token?.customer?.phone || undefined}
                      onSuccess={() => {
                        toast.success('Payment Successful!');
                        triggerRefetch();
                      }}
                      onBack={() => {}}
                      primaryColor={brandPrimary}
                      visitId={data.token?.id}
                      visitAccessToken={data.token?.accessToken || String(accessToken)}
                      visitStepId={activeStep.id}
                    />
                  ) : (
                    <div className="p-3 bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 rounded-xl text-xs font-medium border border-amber-200 dark:border-amber-800">
                      Payment gateway is being prepared. You can pay at the reception desk.
                    </div>
                  )}
                </div>
              )}

              {/* Optional Skip Action */}
              {isSkippable && (
                <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 flex justify-end">
                  {confirmSkipStepId === activeStep.id ? (
                    <div className="flex items-center gap-2 w-full justify-between bg-slate-50 dark:bg-zinc-950 p-2 rounded-xl border border-slate-200 dark:border-zinc-800">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                        Skip this step?
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          onClick={() => setConfirmSkipStepId(null)}
                          className="px-2.5 py-1 text-xs font-semibold text-slate-500 hover:text-slate-700 dark:text-zinc-400"
                        >
                          Cancel
                        </button>
                        <button
                          onClick={() => handleSkipStep(activeStep.id)}
                          disabled={isSkippingStep}
                          className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-lg flex items-center gap-1 shadow-xs"
                        >
                          {isSkippingStep ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                          Confirm Skip
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmSkipStepId(activeStep.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors py-1 px-2.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                      Skip this step (Optional)
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ── Journey Progress Timeline (Multi-Step Execution Flow) ── */}
          {visitSteps.length > 0 && (
            <div className="bg-white dark:bg-zinc-950 border border-slate-100 dark:border-zinc-800 rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-3.5 sm:space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    {isDone && !isCompleted ? (
                      <>
                        <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                        <span>Journey Terminated ({currentState?.replace(/_/g, ' ')})</span>
                      </>
                    ) : (
                      'Your Journey Itinerary'
                    )}
                  </h3>
                  <span className="text-[10px] sm:text-[11px] text-slate-400 dark:text-zinc-500">
                    {isDone && !isCompleted
                      ? `${fulfilledStepsCount} of ${totalSteps} stages fulfilled before closure`
                      : `${completedStepsCount} of ${totalSteps} stages completed`}
                  </span>
                </div>
                <span className={`text-xs font-black font-mono ${isDone && !isCompleted ? 'text-slate-400 dark:text-zinc-500' : 'text-indigo-600 dark:text-indigo-400'}`}>
                  {progressPercent}%
                </span>
              </div>

              {/* Progress bar */}
              <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 rounded-full ${
                    isDone && !isCompleted
                      ? 'bg-rose-400/60 dark:bg-rose-900/60'
                      : 'bg-gradient-to-r from-indigo-500 to-emerald-500'
                  }`}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              {/* Step List Timeline */}
              <div className="space-y-2 pt-1">
                {visitSteps.map((step: VisitStepItem, idx: number) => {
                  const isStepDone = step.status === 'DONE';
                  const isStepActive = step.status === 'ACTIVE' || step.status === 'UNLOCKED';
                  const isStepSkipped = step.status === 'SKIPPED';
                  const isOptional = step.templateStep?.isOptional;

                  return (
                    <div
                      key={step.id || idx}
                      className={`flex items-start gap-2.5 sm:gap-3 p-2.5 sm:p-3 rounded-xl sm:rounded-2xl transition-all border ${
                        isStepActive && !isDone
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800/80 shadow-xs'
                          : isStepDone
                          ? 'bg-emerald-50/30 dark:bg-emerald-950/10 border-emerald-100/60 dark:border-emerald-900/30'
                          : isDone && !isCompleted
                          ? 'bg-slate-50/40 dark:bg-zinc-900/40 border-slate-100 dark:border-zinc-800/60 opacity-70'
                          : isStepSkipped
                          ? 'bg-slate-50/60 dark:bg-zinc-900/40 border-slate-100 dark:border-zinc-800/60 opacity-60'
                          : 'bg-white dark:bg-zinc-900 border-slate-100 dark:border-zinc-800'
                      }`}
                    >
                      {/* Step Indicator */}
                      <div className="mt-0.5 shrink-0">
                        {isStepDone ? (
                          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center shadow-xs">
                            <Check className="w-3 h-3 sm:w-3.5 sm:h-3.5 stroke-[3]" />
                          </div>
                        ) : isDone && !isCompleted ? (
                          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-rose-100 dark:bg-rose-950 text-rose-500 flex items-center justify-center text-[10px] font-bold">
                            ✕
                          </div>
                        ) : isStepActive ? (
                          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center font-bold text-[11px] sm:text-xs shadow-sm ring-4 ring-indigo-500/20 animate-pulse">
                            {step.stepOrder}
                          </div>
                        ) : isStepSkipped ? (
                          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-slate-200 dark:bg-zinc-800 text-slate-500 flex items-center justify-center text-[11px] sm:text-xs font-semibold line-through">
                            {step.stepOrder}
                          </div>
                        ) : (
                          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full border border-slate-300 dark:border-zinc-700 text-slate-400 dark:text-zinc-500 flex items-center justify-center text-[11px] sm:text-xs font-semibold">
                            {step.stepOrder}
                          </div>
                        )}
                      </div>

                      {/* Step Details */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <p
                            className={`text-xs font-bold truncate ${
                              isStepActive && !isDone
                                ? 'text-indigo-900 dark:text-indigo-200'
                                : isDone && !isCompleted && !isStepDone
                                ? 'line-through text-slate-400 dark:text-zinc-500'
                                : isStepSkipped
                                ? 'line-through text-slate-400 dark:text-zinc-500'
                                : 'text-slate-800 dark:text-zinc-200'
                            }`}
                          >
                            {step.name}
                          </p>

                          <div className="flex items-center gap-1 shrink-0">
                            {isOptional && (
                              <span className="text-[10px] text-slate-400 dark:text-zinc-500 font-medium hidden sm:inline">
                                Optional
                              </span>
                            )}
                            <span
                              className={`text-[9px] sm:text-[10px] font-bold px-1.5 sm:px-2 py-0.5 rounded-full ${
                                isStepActive && !isDone
                                  ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300'
                                  : isStepDone
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                                  : isDone && !isCompleted
                                  ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-400 border border-rose-200/60 dark:border-rose-900/40'
                                  : isStepSkipped
                                  ? 'bg-slate-200 text-slate-600 dark:bg-zinc-800 dark:text-zinc-400'
                                  : 'bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400'
                              }`}
                            >
                              {isStepActive && !isDone
                                ? 'Active'
                                : isStepDone
                                ? 'Done'
                                : isDone && !isCompleted
                                ? (currentState === 'NO_SHOW' ? 'No Show' : 'Cancelled')
                                : isStepSkipped
                                ? 'Skipped'
                                : 'Pending'}
                            </span>
                          </div>
                        </div>

                        {step.templateStep?.locationDescription && (
                          <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 flex items-center gap-1 truncate">
                            <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{step.templateStep.locationDescription}</span>
                          </p>
                        )}

                        {/* Waiting Period / Food Prep Stage Live Details */}
                        {step.type === 'WAITING_PERIOD' && isStepActive && !isDone && (
                          <div className="mt-2.5 p-3 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800/60 space-y-2">
                            <div className="flex items-center gap-2 text-indigo-950 dark:text-indigo-200 font-bold text-xs">
                              <span className="text-base animate-bounce">🍳</span>
                              <span>{step.templateStep?.customerInstruction || "Your order is being freshly prepared"}</span>
                            </div>
                            <p className="text-[11px] text-indigo-800/80 dark:text-indigo-300/80 leading-relaxed">
                              {step.templateStep?.locationDescription || "Our team is preparing your order. You will be called as soon as it's ready for collection."}
                            </p>
                            {step.deferredUntil && (
                              <div className="flex items-center justify-between text-[10px] font-bold text-indigo-700 dark:text-indigo-300 pt-1 border-t border-indigo-200/50 dark:border-indigo-800/40">
                                <span>Est. Ready Time:</span>
                                <span>{formatBranchTime(step.deferredUntil, location?.timezone, { hour: '2-digit', minute: '2-digit' })}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── Payment & Tax Invoice Card ── */}
          {((data.token?.bookingPayments && data.token.bookingPayments.length > 0) ||
            data.token?.visitInvoice ||
            (service?.basePrice && service.basePrice > 0)) && (() => {
            const payments = data.token?.bookingPayments || [];
            const invoice = data.token?.visitInvoice;
            const latestPayment = payments[0];
            const isPaid = latestPayment?.status === 'SUCCEEDED' || invoice?.status === 'PAID';
            const isPaymentVoided = isDone && !isCompleted && !isPaid;
            const amountCents = ticketTotalCents(latestPayment, invoice, service?.basePrice);
            const currency = latestPayment?.currency || invoice?.currency || service?.priceCurrency || 'ZAR';

            const methodLabels: Record<string, string> = {
              CARD_TERMINAL: 'Card Machine (POS)',
              CASH: 'Cash at Counter',
              EFT: 'EFT / Bank Transfer',
              STRIPE: 'Online Card (Stripe)',
              OTHER: 'Counter Payment',
            };
            const methodLabel =
              methodLabels[latestPayment?.method] ||
              latestPayment?.method ||
              (isPaid ? 'Paid' : 'Pay at Counter');

            const defaultTaxRate = currency.toUpperCase() === 'ZAR' ? 15 : currency.toUpperCase() === 'GBP' ? 20 : currency.toUpperCase() === 'EUR' ? 20 : currency.toUpperCase() === 'INR' ? 18 : 0;
            const taxRate = tenant?.taxConfig?.defaultTaxRatePercent !== undefined ? Number(tenant.taxConfig.defaultTaxRatePercent) : defaultTaxRate;
            const isTaxInclusive = tenant?.taxConfig?.taxInclusive !== undefined ? Boolean(tenant.taxConfig.taxInclusive) : (currency.toUpperCase() === 'ZAR');
            const computedSubtotal = invoice?.subtotal ?? (taxRate > 0 ? (isTaxInclusive ? Math.round(amountCents / (1 + taxRate / 100)) : amountCents) : amountCents);
            const computedTax = invoice?.totalTax ?? (taxRate > 0 ? (isTaxInclusive ? (amountCents - computedSubtotal) : Math.round(amountCents * (taxRate / 100))) : 0);

            const handleDownloadPdf = () => {
              const invoiceNumber =
                invoice?.invoiceNumber ||
                `REC-${(displayId || 'Q').replace(/[^a-zA-Z0-9]/g, '')}-${(visitId || '001').substring(0, 4).toUpperCase()}`;
              const subtotal = computedSubtotal;
              const totalTax = computedTax;
              const invoiceData = {
                id: invoice?.id || visitId || 'inv',
                invoiceNumber,
                status: isPaid ? 'PAID' : 'PENDING',
                createdAt: invoice?.createdAt || data.token?.createdAt || new Date().toISOString(),
                currency,
                subtotal,
                totalTax,
                total: amountCents,
                taxLines: invoice?.taxLines || (totalTax > 0 ? [
                  { label: `${currency.toUpperCase() === 'ZAR' ? 'VAT' : 'Tax'} (${taxRate}%)`, rate: taxRate, amount: totalTax },
                ] : []),
                lineItemsSnap: invoice?.lineItemsSnap || [
                  { name: serviceName, qty: 1, unitPrice: amountCents },
                ],
                customer: {
                  name: customerName,
                },
                tenant: {
                  name: tenantName,
                },
              };
              const ok = downloadInvoicePdf(invoiceData);
              if (ok) {
                toast.success(`Tax Invoice / Receipt downloaded`);
              } else {
                toast.error('Could not generate PDF. Please ask reception.');
              }
            };

            return (
              <div className="bg-white dark:bg-zinc-950 border border-slate-100 dark:border-zinc-800 rounded-2xl sm:rounded-3xl p-4 sm:p-5 shadow-[0_4px_20px_rgb(0,0,0,0.02)] space-y-3.5 sm:space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                      <Receipt className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight truncate">
                        {isPaid
                          ? 'Tax Invoice & Receipt'
                          : isPaymentVoided
                          ? 'Order Summary (Voided)'
                          : 'Order & Estimated Bill'}
                      </h3>
                      <p className="text-[10px] sm:text-[11px] font-mono text-slate-400 dark:text-zinc-500 truncate">
                        {invoice?.invoiceNumber || `Ref: ${displayId || 'Queue Ticket'}`}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full shrink-0 ${
                      isPaid
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400'
                        : isPaymentVoided
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-400'
                        : 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-400'
                    }`}
                  >
                    {isPaid ? 'Paid' : isPaymentVoided ? 'Voided / Unpaid' : 'Pay at Counter'}
                  </span>
                </div>

                <div className="bg-slate-50 dark:bg-zinc-900/60 rounded-xl sm:rounded-2xl p-3 sm:p-3.5 space-y-2 border border-slate-100 dark:border-zinc-800/80">
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-500 dark:text-zinc-400 truncate pr-2">Base Services (1 person):</span>
                    <span className={`font-medium shrink-0 ${isPaymentVoided ? 'line-through text-slate-400' : 'text-slate-700 dark:text-zinc-300'}`}>
                      {formatMoney(computedSubtotal, currency)}
                    </span>
                  </div>
                  {taxRate > 0 && (
                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-500 dark:text-zinc-400 truncate pr-2">
                        {currency.toUpperCase() === 'ZAR' ? 'VAT' : 'Tax'} ({taxRate}%{isTaxInclusive ? ' Included' : ''}):
                      </span>
                      <span className={`font-medium shrink-0 ${isPaymentVoided ? 'line-through text-slate-400' : 'text-slate-700 dark:text-zinc-300'}`}>
                        {formatMoney(computedTax, currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-500 dark:text-zinc-400 truncate pr-2">Payment Method:</span>
                    <span className="font-medium text-slate-700 dark:text-zinc-300 shrink-0">
                      {isPaymentVoided ? 'None (Voided)' : methodLabel}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200/60 dark:border-zinc-800 flex justify-between items-center">
                    <span className="text-xs font-bold text-slate-800 dark:text-zinc-200">
                      {isPaid ? 'Total Paid:' : isPaymentVoided ? 'Amount Voided:' : 'Total Due at Counter:'}
                    </span>
                    <span className={`font-black text-sm font-mono ${isPaid ? 'text-emerald-600 dark:text-emerald-400' : isPaymentVoided ? 'text-slate-400 line-through' : 'text-amber-600 dark:text-amber-400'}`}>
                      {formatMoney(amountCents, currency)}
                    </span>
                  </div>
                </div>

                {/* Conditional Actions based on Payment State */}
                {isPaid ? (
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    className="w-full py-2.5 px-3 sm:px-4 rounded-xl text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition-colors flex items-center justify-center gap-1.5 shadow-xs"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Tax Invoice / Receipt (PDF)</span>
                  </button>
                ) : isPaymentVoided ? (
                  <div className="p-3 bg-slate-100 dark:bg-zinc-900 rounded-xl text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-2 border border-slate-200/60 dark:border-zinc-800">
                    <XCircle className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>No payment was collected for this ticket. Tax invoice was not issued.</span>
                  </div>
                ) : (
                  <div className="p-3 bg-amber-50 dark:bg-amber-950/30 rounded-xl text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2 border border-amber-200/70 dark:border-amber-900/50">
                    <Info className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Tax invoice & official receipt will be available for download once payment is settled at the counter or completed online.</span>
                  </div>
                )}
              </div>
            );
          })()}

          {/* ── Post-Visit CSAT Feedback / Rating Section ── */}
          {isCompleted && (
            <div className="bg-gradient-to-b from-indigo-50/50 via-white to-white dark:from-zinc-900 dark:to-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-2xl sm:rounded-3xl p-4 sm:p-6 shadow-sm text-center space-y-3.5 sm:space-y-4 animate-in zoom-in-95 duration-400">
              {savedRating || ratingSubmittedLocally ? (
                <div className="space-y-2 py-2">
                  <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-500 flex items-center justify-center mx-auto">
                    <Star className="w-5 h-5 sm:w-6 sm:h-6 fill-amber-400" />
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    Thank You for Your Feedback!
                  </h3>
                  <div className="flex justify-center gap-1 text-amber-400">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-4 h-4 sm:w-5 sm:h-5 ${
                          star <= (savedRating || rating)
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-300 dark:text-zinc-700'
                        }`}
                      />
                    ))}
                  </div>
                  {(savedFeedbackText || feedbackText) && (
                    <p className="text-xs italic text-slate-600 dark:text-zinc-400 max-w-xs mx-auto bg-slate-50 dark:bg-zinc-900 p-2.5 sm:p-3 rounded-xl border border-slate-100 dark:border-zinc-800">
                      &ldquo;{savedFeedbackText || feedbackText}&rdquo;
                    </p>
                  )}
                  {(savedRating || rating) >= 4 &&
                    tenant?.enableSmartReviews !== false &&
                    tenant?.emailSettings?.googleReviewUrl && (
                      <div className="pt-2">
                        <a
                          href={tenant.emailSettings.googleReviewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold shadow-xs transition-opacity hover:opacity-90"
                          style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                        >
                          <span>Share a Quick Google Review</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    )}
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="space-y-1">
                    <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      Rate Your Experience
                    </span>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                      How was your visit today?
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      Your feedback helps {tenantName || 'us'} serve you better.
                    </p>
                  </div>

                  {/* 5-Star Rating Buttons */}
                  <div className="flex justify-center items-center gap-1.5 sm:gap-2 py-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setRating(star)}
                        onMouseEnter={() => setHoverRating(star)}
                        onMouseLeave={() => setHoverRating(0)}
                        aria-label={`Rate ${star} out of 5`}
                        aria-pressed={rating === star}
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-lg transition-transform hover:scale-125 active:scale-95 focus:outline-none cursor-pointer"
                      >
                        <Star
                          className={`w-6 h-6 sm:w-7 sm:h-7 transition-colors ${
                            star <= (hoverRating || rating)
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-slate-300 dark:text-zinc-700'
                          }`}
                        />
                      </button>
                    ))}
                  </div>

                  {rating > 0 && (
                    <div className="space-y-3 pt-1 animate-in fade-in duration-200">
                      <span className="text-xs font-semibold text-slate-600 dark:text-zinc-300 block">
                        {rating === 5 && '🌟 Outstanding!'}
                        {rating === 4 && '😊 Very Good!'}
                        {rating === 3 && '🙂 Good'}
                        {rating === 2 && '😐 Could Be Better'}
                        {rating === 1 && '🙁 Disappointed'}
                      </span>

                      {Array.isArray(tenant?.customerExperience?.feedback?.questions) &&
                        tenant.customerExperience.feedback.questions.length > 0 && (
                          <div className="space-y-2 text-left">
                            {tenant.customerExperience.feedback.questions.map((q: AnyFixMe) => {
                              const qKey = q.id || q.question || q.label;
                              return (
                                <div key={qKey} className="space-y-1">
                                  <label className="text-[11px] font-medium text-slate-600 dark:text-zinc-400 block">
                                    {q.question || q.label}
                                  </label>
                                  <input
                                    type="text"
                                    value={feedbackAnswers[qKey] || ''}
                                    onChange={(e) =>
                                      setFeedbackAnswers((prev) => ({
                                        ...prev,
                                        [qKey]: e.target.value,
                                      }))
                                    }
                                    placeholder="Your answer..."
                                    className="w-full text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 outline-none focus:ring-2 focus:ring-indigo-500/30"
                                  />
                                </div>
                              );
                            })}
                          </div>
                        )}

                      <textarea
                        rows={2}
                        placeholder="Tell us what you loved or how we can improve (optional)..."
                        value={feedbackText}
                        onChange={(e) => setFeedbackText(e.target.value)}
                        className="w-full text-base sm:text-sm p-3 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                      />

                      <button
                        onClick={handleSubmitRating}
                        disabled={isSubmittingRating}
                        className="w-full min-h-11 py-2.5 px-4 rounded-xl font-bold text-xs transition-opacity hover:opacity-90 shadow-xs disabled:opacity-50 flex items-center justify-center gap-1.5 cursor-pointer"
                        style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
                      >
                        {isSubmittingRating ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        Submit Feedback
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Location Details Footer Pill */}
          {locationName && (
            <div className="flex items-center gap-2 px-3.5 py-2.5 sm:px-4 sm:py-3 rounded-xl sm:rounded-2xl bg-slate-50 dark:bg-zinc-900 border border-slate-100 dark:border-zinc-800">
              <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 shrink-0" />
              <span className="text-xs text-slate-600 dark:text-zinc-400 font-medium truncate">
                {locationName}
              </span>
              {serviceName && (
                <>
                  <span className="text-slate-300 dark:text-zinc-700">·</span>
                  <Stethoscope className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 shrink-0" />
                  <span className="text-xs text-slate-600 dark:text-zinc-400 font-medium truncate">
                    {serviceName}
                  </span>
                </>
              )}
            </div>
          )}

          {/* ── Bottom Navigation & Actions ── */}
          <div className="mt-auto pt-4 sm:pt-6 space-y-2.5">
            <Link
              href={`/public/ticket/${accessToken || visitId}`}
              className="w-full min-h-12 flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-bold text-xs tracking-wide transition-opacity hover:opacity-90 shadow-xs"
              style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span className="truncate">Open Digital Pass & Receipt</span>
              <ArrowRight className="w-3.5 h-3.5 ml-1 opacity-75 shrink-0" />
            </Link>

            {/* Manual Refresh Button */}
            <button
              type="button"
              onClick={manualRefresh}
              disabled={isRefreshing}
              className="w-full min-h-11 flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-on-surface-variant hover:text-on-surface disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw className={`size-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              {isRefreshing ? 'Refreshing live status…' : 'Tap to refresh live status'}
            </button>
          </div>
        </div>
      </div>

      {/* ── Accessible In-Place Digital Pass / QR Dialog ── */}
      <Dialog open={showQrModal} onOpenChange={setShowQrModal} size="sm">
        <DialogHeader>
          <DialogTitle>{serviceName || 'Digital Queue Pass'}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <TicketPass
            compact
            className="shadow-none"
            data={{
              displayId: displayId || String(visitId || '').slice(0, 8).toUpperCase() || 'PASS',
              state: currentState,
              tenantName,
              serviceName,
              customerName,
              qrValue:
                typeof window !== 'undefined'
                  ? `${window.location.origin}/customer/status/${accessToken}`
                  : String(accessToken),
            }}
          />

          <div className="space-y-2 pt-1">
            <Link
              href={`/public/ticket/${accessToken || visitId}`}
              className="w-full min-h-11 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl font-bold text-xs transition-opacity hover:opacity-90 shadow-xs"
              style={{ backgroundColor: 'var(--brand)', color: 'var(--brand-fg)' }}
            >
              <span>Open Full Pass</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              className="w-full min-h-11 text-xs font-semibold text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
            >
              Done / Close
            </button>
          </div>
        </DialogBody>
      </Dialog>

      <ConfirmModal
        isOpen={showCancelAppointmentConfirm}
        onClose={() => setShowCancelAppointmentConfirm(false)}
        onConfirm={handleCancelAppointment}
        title="Cancel Appointment"
        description="Are you sure you want to cancel this appointment? This action cannot be undone."
        confirmText="Yes, Cancel Appointment"
        variant="danger"
        isLoading={isCancellingAppointment}
      />

      {accessToken && typeof accessToken === 'string' && (
        <RescheduleModal
          open={showRescheduleModal}
          onOpenChange={setShowRescheduleModal}
          accessToken={accessToken}
          currentScheduledTime={scheduledTime}
          maxDaysInAdvance={service?.maxDaysInAdvance}
          timezone={location?.timezone}
          onSuccess={() => {
            trackPortalEvent({ tenantId: tenant?.id, eventType: 'RESCHEDULE_VISIT' });
            toast.success('Appointment rescheduled! Your updated pass is ready.');
            triggerRefetch();
          }}
        />
      )}
      {typeof accessToken === 'string' && (
        <RescheduleModal
          mode="convert"
          open={showConvertModal}
          onOpenChange={setShowConvertModal}
          accessToken={accessToken}
          maxDaysInAdvance={service?.maxDaysInAdvance}
          timezone={location?.timezone}
          onSuccess={() => {
            trackPortalEvent({ tenantId: tenant?.id, eventType: 'CONVERT_TO_BOOKING' });
            toast.success('Booked! Your pass now shows your new time.');
            triggerRefetch();
          }}
        />
      )}
    </CustomerPortalShell>
  );
}
