import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  CheckCircle2,
  AlertCircle,
  Zap,
  ArrowRight,
  Sparkles,
  Crown,
  CreditCard,
  Shield,
  Ban,
  Clock,
  Printer,
  FileText,
  X,
  Layers,
  Briefcase,
  MapPin,
  Ticket,
  Landmark,
  Lock,
  Info,
  Building2,
  Send,
  Users,
} from 'lucide-react';
import { fetchApi } from '../../lib/api';
import { useRouter } from 'next/router';
import { toast } from 'sonner';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { usePlan } from '../../hooks/usePlan';
import { PlanSelectModal } from '../billing/PlanSelectModal';
import { useAuth } from '../AuthContext';
import { parseSignupPlan } from '@yq/shared';
import { DowngradeWarningModal } from '../billing/DowngradeWarningModal';
import { ConfirmModal } from '../modals/ConfirmModal';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Field,
  Input,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Spinner,
  Tabs,
  Textarea,
} from '@/components/ui';
import { cn } from '@/lib/utils';

interface OzowPaymentData {
  url?: string;
  paymentUrl?: string;
  checkoutUrl?: string;
  siteCode?: string;
  countryCode?: string;
  currencyCode?: string;
  amount?: string;
  transactionReference?: string;
  bankReference?: string;
  cancelUrl?: string;
  errorUrl?: string;
  successUrl?: string;
  notifyUrl?: string;
  isTest?: string;
  hashCheck?: string;
}

const billingDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

function formatBillingDate(value?: string | Date | null): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return billingDateFormatter.format(date);
}

function QuotaProgressCard({
  icon,
  label,
  sublabel,
  current,
  max,
  pct,
  footnote,
  tone = 'primary',
}: {
  icon: React.ReactNode;
  label: string;
  sublabel: string;
  current: number;
  max: number;
  pct: number;
  footnote?: string;
  tone?: 'primary' | 'success' | 'warning' | 'neutral';
}) {
  const barTone =
    tone === 'success'
      ? 'bg-emerald-500'
      : tone === 'warning'
        ? 'bg-amber-500'
        : 'bg-primary';
  const clamped = Math.min(100, Math.max(0, Math.round(pct || 0)));

  return (
    <div className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium text-on-surface-variant">{label}</p>
          <p className="mt-0.5 text-[11px] text-outline truncate">{sublabel}</p>
        </div>
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-container text-on-surface-variant [&_svg]:size-4">
          {icon}
        </span>
      </div>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-1 tabular-nums">
            <span className="text-2xl font-semibold tracking-tight text-on-surface">
              {current.toLocaleString()}
            </span>
            <span className="text-xs font-medium text-outline">
              / {max > 0 ? max.toLocaleString() : '∞'}
            </span>
          </div>
          <span className="font-mono text-xs font-medium text-on-surface-variant tabular-nums">
            {clamped}%
          </span>
        </div>

        <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container">
          <div
            className={cn('h-full rounded-full transition-all duration-500', barTone)}
            style={{ width: `${clamped}%` }}
          />
        </div>

        {footnote && <p className="text-[11px] text-outline truncate">{footnote}</p>}
      </div>
    </div>
  );
}

export default function BillingSettings() {
  const { user } = useAuth();
  // Plan picked on /pricing before sign-up, saved when onboarding finished.
  const signupPlan = parseSignupPlan(user?.personalSettings?.signupPlan);
  const router = useRouter();
  const queryClient = useQueryClient();
  const paymentFormRef = useRef<HTMLFormElement | null>(null);
  const [paymentData, setPaymentData] = useState<OzowPaymentData | null>(null);
  const [billingInterval, setBillingInterval] = useState('monthly');
  const [showEnterpriseModal, setShowEnterpriseModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyTab, setHistoryTab] = useState<'invoices' | 'all'>('invoices');
  const [selectedReceiptTx, setSelectedReceiptTx] = useState<AnyFixMe>(null);
  const [checkoutPlan, setCheckoutPlan] = useState<AnyFixMe>(null);
  const [checkoutProvider, setCheckoutProvider] = useState<'OZOW' | 'STRIPE'>('OZOW');
  const [checkoutCountryCode, setCheckoutCountryCode] = useState<string>('ZA');
  const [enterpriseForm, setEnterpriseForm] = useState({
    name: '',
    companyName: '',
    email: '',
    phone: '',
    message: '',
  });
  const ozowFields = useMemo<Array<keyof OzowPaymentData>>(
    () => [
      'siteCode',
      'countryCode',
      'currencyCode',
      'amount',
      'transactionReference',
      'bankReference',
      'cancelUrl',
      'errorUrl',
      'successUrl',
      'notifyUrl',
      'isTest',
      'hashCheck',
    ],
    [],
  );
  const paymentStatus = useMemo(() => {
    if (Array.isArray(router.query.status)) return router.query.status[0];
    return router.query.status;
  }, [router.query.status]);

  const { data: currentSub, isLoading: isSubLoading } = useQuery({
    queryKey: ['current-subscription'],
    queryFn: () => fetchApi('/billing/subscriptions/current'),
  });

  const { data: workspaceBilling, isLoading: isWorkspaceBillingLoading } = useQuery({
    queryKey: ['workspace-billing'],
    queryFn: () => fetchApi('/billing/workspace'),
    enabled: showHistoryModal,
  });

  const { data: plans = [], isLoading: isPlansLoading } = useQuery({
    queryKey: ['active-plans'],
    queryFn: () => fetchApi('/billing/plans?status=ACTIVE'),
  });

  const subscribeMutation = useMutation({
    mutationFn: (data: {
      planId: string;
      billingInterval: string;
      provider?: 'OZOW' | 'STRIPE';
      countryCode?: string;
    }) =>
      fetchApi('/payments/generate-link', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: (data: AnyFixMe) => {
      if (data?.url && typeof data.url === 'string' && data.url.startsWith('http')) {
        window.location.href = data.url;
        return;
      }
      setPaymentData(data);
    },
    onError: () => {
      toast.error('Error generating payment link');
    },
  });

  const trialMutation = useMutation({
    mutationFn: (data: { planId: string }) =>
      fetchApi('/billing/subscriptions/trial', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['billing-subscription'] });
      await queryClient.invalidateQueries({ queryKey: ['current-subscription'] });
      toast.success('Plan started successfully!');
      setCheckoutPlan(null);
    },
    onError: () => {
      toast.error('Error starting plan');
    },
  });

  const [isPlanModalOpen, setIsPlanModalOpen] = useState(false);
  const [isDowngradeModalOpen, setIsDowngradeModalOpen] = useState(false);
  const [cancelConfirmModal, setCancelConfirmModal] = useState<{
    isOpen: boolean;
    immediate: boolean;
    title: string;
    description: string;
    confirmText: string;
  } | null>(null);
  const [selectedPlanForDowngrade, setSelectedPlanForDowngrade] = useState<AnyFixMe>(null);

  const enterpriseMutation = useMutation({
    mutationFn: (data: typeof enterpriseForm) =>
      fetchApi('/billing/enterprise-inquiries', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      toast.success('Inquiry sent! Our sales team will contact you shortly.');
      setShowEnterpriseModal(false);
      setEnterpriseForm({ name: '', companyName: '', email: '', phone: '', message: '' });
    },
    onError: () => {
      toast.error('Failed to send inquiry. Please try again later.');
    },
  });

  const downgradeMutation = useMutation({
    mutationFn: (data: { planId: string }) =>
      fetchApi('/billing/workspace/subscription/downgrade', {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['billing-subscription'] });
      await queryClient.invalidateQueries({ queryKey: ['current-subscription'] });
      toast.success('Subscription downgraded successfully.');
      setIsDowngradeModalOpen(false);
      setSelectedPlanForDowngrade(null);
    },
    onError: (error: AnyFixMe) => {
      toast.error(error.response?.data?.message || 'Failed to downgrade subscription.');
      setIsDowngradeModalOpen(false);
    },
  });

  const cancelTxMutation = useMutation({
    mutationFn: (txRef?: string) =>
      fetchApi('/payments/cancel', {
        method: 'POST',
        body: JSON.stringify({ transactionRef: txRef }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace-billing'] });
      queryClient.invalidateQueries({ queryKey: ['current-subscription'] });
      toast.success('Pending checkout session cancelled.');
    },
    onError: () => {
      toast.error('Failed to cancel checkout session.');
    },
  });

  useEffect(() => {
    if (paymentStatus === 'cancelled' || paymentStatus === 'error') {
      const ref =
        (router.query.ref as string) ||
        (router.query.TransactionReference as string) ||
        (router.query.transactionReference as string);
      fetchApi('/payments/cancel', {
        method: 'POST',
        body: JSON.stringify({ transactionRef: ref }),
      })
        .then(() => {
          queryClient.invalidateQueries({ queryKey: ['workspace-billing'] });
          queryClient.invalidateQueries({ queryKey: ['current-subscription'] });
        })
        .catch((err) => {
          console.error('Failed to cancel transaction on backend', err);
        });
    }
  }, [paymentStatus, router.query, queryClient]);

  const formatTxAmount = (amount: number, currency = 'ZAR') => {
    const rands = amount >= 10000 ? amount / 100 : amount;
    return new Intl.NumberFormat('en-ZA', {
      style: 'currency',
      currency: currency || 'ZAR',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(rands);
  };

  const statusMessage = useMemo(() => {
    if (paymentStatus === 'success') {
      return {
        type: 'success' as const,
        title: 'Payment Successful',
        text: 'Your workspace subscription is now active.',
      };
    }
    if (paymentStatus === 'cancelled') {
      return {
        type: 'cancelled' as const,
        title: 'Checkout Cancelled',
        text: 'Checkout was cancelled cleanly with no debit applied.',
      };
    }
    if (paymentStatus === 'error') {
      return {
        type: 'error' as const,
        title: 'Payment Incomplete',
        text: 'Payment could not be completed or timed out. Please try again.',
      };
    }
    return null;
  }, [paymentStatus]);

  const {
    usage,
    limits,
    queueUsagePct,
    serviceUsagePct,
    locationUsagePct,
    tokenUsagePct,
    memberUsagePct,
    trialPermanentlyUsed,
  } = usePlan();

  const handleUpgradeClick = (plan: AnyFixMe) => {
    if (currentSub?.plan?.price > plan.price) {
      setSelectedPlanForDowngrade(plan);
      setIsDowngradeModalOpen(true);
    } else {
      setCheckoutPlan(plan);
    }
  };

  const confirmCheckout = () => {
    if (checkoutPlan) {
      if (checkoutPlan.price === 0) {
        trialMutation.mutate({ planId: checkoutPlan.id });
      } else {
        subscribeMutation.mutate({
          planId: checkoutPlan.id,
          billingInterval,
          provider: checkoutProvider,
          countryCode: checkoutCountryCode,
        });
      }
    }
  };

  useEffect(() => {
    if (paymentData) {
      const submitTimer = window.setTimeout(() => {
        try {
          paymentFormRef.current?.requestSubmit();
        } catch {
          try {
            paymentFormRef.current?.submit();
          } catch (submitError) {
            console.error('Auto-submit failed', submitError);
          }
        }
      }, 100);
      return () => window.clearTimeout(submitTimer);
    }
  }, [paymentData]);

  const isTrialActive =
    currentSub?.status === 'TRIAL' &&
    Boolean(!currentSub?.trialEndDate || new Date(currentSub.trialEndDate) > new Date());
  const isExpired =
    currentSub?.status === 'EXPIRED' ||
    currentSub?.status === 'CANCELLED' ||
    (currentSub?.status === 'TRIAL' &&
      Boolean(currentSub?.trialEndDate && new Date(currentSub.trialEndDate) <= new Date()));
  const isTrial = isTrialActive;
  const isPaid = (currentSub?.status === 'ACTIVE' || isTrialActive) && !isExpired;
  const isPastDue = currentSub?.status === 'PAST_DUE';
  const isPendingPayment = currentSub?.status === 'PENDING_PAYMENT';

  const isComplimentary = Boolean(
    currentSub?.isComplimentary ||
      (currentSub?.metadata as AnyFixMe)?.isFree ||
      currentSub?.plan?.price === 0,
  );
  const isEnterpriseTier = Boolean(
    currentSub?.plan?.name?.toLowerCase().includes('enterprise'),
  );
  const rawRenewalDate =
    currentSub?.effectiveRenewalDate ||
    currentSub?.nextBillingDate ||
    currentSub?.renewalDate ||
    currentSub?.currentPeriodEnd;
  const formattedRenewalDate = formatBillingDate(rawRenewalDate);

  let trialDaysLeft = 0;
  if (isTrialActive && currentSub?.trialEndDate) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const end = new Date(currentSub.trialEndDate);
    end.setHours(0, 0, 0, 0);
    trialDaysLeft = Math.max(0, Math.round((end.getTime() - today.getTime()) / 86400000));
  }

  const handleCancelSubscription = async (immediate: boolean) => {
    try {
      await fetchApi('/billing/subscriptions/cancel', {
        method: 'POST',
        body: JSON.stringify({ immediate, reason: 'User requested cancellation from dashboard' }),
      });
      toast.success(
        immediate
          ? 'Trial cancelled successfully.'
          : 'Plan cancellation requested. You retain access until the end of the billing period.',
      );
      window.location.reload();
    } catch (error: AnyFixMe) {
      toast.error(error.response?.data?.message || 'Failed to cancel subscription.');
    }
  };

  return (
    <div className="space-y-6">
      <PlanSelectModal
        isOpen={isPlanModalOpen}
        onClose={() => setIsPlanModalOpen(false)}
        onSelectPlan={(plan, interval, provider, countryCode) => {
          setIsPlanModalOpen(false);
          setBillingInterval(interval);
          if (provider) setCheckoutProvider(provider);
          if (countryCode) setCheckoutCountryCode(countryCode);
          handleUpgradeClick(plan);
        }}
        isPendingPayment={isPendingPayment}
        preferredTier={signupPlan}
      />

      <DowngradeWarningModal
        isOpen={isDowngradeModalOpen}
        onClose={() => {
          setIsDowngradeModalOpen(false);
          setSelectedPlanForDowngrade(null);
        }}
        onConfirm={() => {
          if (selectedPlanForDowngrade) {
            downgradeMutation.mutate({ planId: selectedPlanForDowngrade.id });
          }
        }}
        targetPlan={selectedPlanForDowngrade}
      />

      <ConfirmModal
        isOpen={!!cancelConfirmModal?.isOpen}
        onClose={() => setCancelConfirmModal(null)}
        onConfirm={() => {
          if (cancelConfirmModal) {
            handleCancelSubscription(cancelConfirmModal.immediate);
            setCancelConfirmModal(null);
          }
        }}
        title={cancelConfirmModal?.title || 'Confirm Action'}
        description={cancelConfirmModal?.description || ''}
        confirmText={cancelConfirmModal?.confirmText || 'Confirm'}
        variant="danger"
      />

      {isSubLoading || isPlansLoading ? (
        <SectionCard>
          <div className="flex items-center justify-center gap-2.5 py-10 text-xs text-on-surface-variant">
            <Spinner className="size-4" />
            <span>Loading billing info...</span>
          </div>
        </SectionCard>
      ) : isPaid ? (
        <div className="space-y-6">
          {/* Active Subscription Overview */}
          <SectionCard>
            <SectionCardHeader
              icon={
                isEnterpriseTier || currentSub?.plan?.name?.toLowerCase().includes('pro') ? (
                  <Crown className="text-warning" strokeWidth={1.75} />
                ) : (
                  <Sparkles className="text-primary" strokeWidth={1.75} />
                )
              }
              title={
                <span className="inline-flex flex-wrap items-center gap-2">
                  {currentSub?.plan?.name || 'Starter Plan'}
                  <Badge tone={isTrial ? 'info' : 'success'} size="sm" dot>
                    {isTrial
                      ? `14-Day Trial (${trialDaysLeft}d left)`
                      : isComplimentary
                        ? 'Complimentary Enterprise License'
                        : `${(currentSub?.billingInterval || 'Monthly').toUpperCase()} Active`}
                  </Badge>
                </span>
              }
              description={
                isTrial
                  ? `You have ${trialDaysLeft} days remaining in your free trial${formattedRenewalDate ? ` (through ${formattedRenewalDate})` : ''}.`
                  : isComplimentary
                    ? `Complimentary enterprise access${formattedRenewalDate ? ` through ${formattedRenewalDate}` : ''}.`
                    : currentSub?.cancellationDate
                      ? `Active${formattedRenewalDate ? ` through ${formattedRenewalDate}` : ''} — will not renew.`
                      : `Active subscription${formattedRenewalDate ? ` · renews ${formattedRenewalDate}` : ''}.`
              }
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" size="sm" onClick={() => setIsPlanModalOpen(true)}>
                    {isTrial ? <Sparkles className="size-3.5" /> : null}
                    {isTrial ? 'Upgrade Plan' : 'Change Plan'}
                  </Button>
                  {!currentSub?.cancellationDate && !isTrial && !isComplimentary && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setCancelConfirmModal({
                          isOpen: true,
                          immediate: false,
                          title: 'Cancel Subscription',
                          description:
                            'Are you sure you want to cancel your subscription? You retain access until the end of your billing cycle.',
                          confirmText: 'Cancel Subscription',
                        })
                      }
                      className="text-on-surface-variant"
                    >
                      Cancel Plan
                    </Button>
                  )}
                  {isTrial && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setCancelConfirmModal({
                          isOpen: true,
                          immediate: true,
                          title: 'End Trial Early',
                          description:
                            'Are you sure you want to cancel your trial early? Queuing operations will pause immediately.',
                          confirmText: 'End Trial',
                        })
                      }
                      className="text-on-surface-variant"
                    >
                      End Trial Early
                    </Button>
                  )}
                </div>
              }
            />
            <SectionCardBody>
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-on-surface-variant">
                <Badge tone="neutral" size="sm">
                  Up to {limits.maxLocations > 0 ? limits.maxLocations : 'Unlimited'} Location
                  {limits.maxLocations === 1 ? '' : 's'}
                </Badge>
                <Badge tone="neutral" size="sm">
                  Up to {limits.maxServices > 0 ? limits.maxServices : 'Unlimited'} Services
                </Badge>
                <Badge tone="neutral" size="sm">
                  Up to {limits.maxTokens > 0 ? limits.maxTokens.toLocaleString() : 'Unlimited'}{' '}
                  Tickets/day
                </Badge>
                {(currentSub?.effectiveFeatures?.whatsappChat || currentSub?.plan?.features?.whatsappChat) && (
                  <Badge tone="success" size="sm">
                    WhatsApp Live Chat
                  </Badge>
                )}
                {(currentSub?.effectiveFeatures?.whatsappChatbot || currentSub?.plan?.features?.whatsappChatbot) && (
                  <Badge tone="success" size="sm">
                    AI WhatsApp Chatbot
                  </Badge>
                )}
                {(currentSub?.effectiveFeatures?.customBranding || currentSub?.plan?.features?.customBranding) && (
                  <Badge tone="info" size="sm">
                    Custom Branding
                  </Badge>
                )}
                {(currentSub?.effectiveFeatures?.crossBranchAnalytics || currentSub?.plan?.features?.crossBranchAnalytics) && (
                  <Badge tone="info" size="sm">
                    Cross-Branch Analytics
                  </Badge>
                )}
                {isComplimentary && (
                  <Badge tone="neutral" size="sm">
                    <Shield className="size-3" />
                    Managed Organization License
                  </Badge>
                )}
              </div>
            </SectionCardBody>
          </SectionCard>

          {/* Resource Quotas */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <QuotaProgressCard
              icon={<Layers />}
              label="Active Queues"
              sublabel="Queues in workspace"
              current={usage.queues}
              max={limits.maxQueues}
              pct={queueUsagePct}
              tone="primary"
            />
            <QuotaProgressCard
              icon={<Briefcase />}
              label="Services"
              sublabel="Configured services"
              current={usage.services}
              max={limits.maxServices}
              pct={serviceUsagePct}
              tone="primary"
            />
            <QuotaProgressCard
              icon={<MapPin />}
              label="Locations"
              sublabel="Branches configured"
              current={usage.locations}
              max={limits.maxLocations}
              pct={locationUsagePct}
              tone="warning"
            />
            <QuotaProgressCard
              icon={<Users />}
              label="Team & Staff"
              sublabel="Active seats & invites"
              current={usage.members}
              max={limits.maxMembers}
              pct={memberUsagePct}
              tone="primary"
            />
            <QuotaProgressCard
              icon={<Ticket />}
              label="Daily Tickets"
              sublabel="Resets midnight"
              current={usage.tokensToday}
              max={limits.maxTokens}
              pct={tokenUsagePct}
              footnote={`${usage.tokensThisMonth.toLocaleString()} issued this month`}
              tone="success"
            />
          </div>

          {/* Upgrade / Concierge & Billing Method Row */}
          <div id="upgrade-section" className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="lg:col-span-2">
              {isEnterpriseTier ? (
                <SectionCard className="h-full">
                  <SectionCardHeader
                    icon={<Crown className="text-warning" strokeWidth={1.75} />}
                    title={
                      <span className="inline-flex items-center gap-2">
                        Enterprise Fleet Operations
                        <Badge tone="success" size="sm">
                          Enterprise Active
                        </Badge>
                      </span>
                    }
                    description="Unlimited queues, 2-way WhatsApp automation, custom branding, and priority support."
                  />
                  <SectionCardBody className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs leading-relaxed text-on-surface-variant max-w-md">
                      Need custom API rate limits, dedicated account onboarding, or multi-region compliance configuration?
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowEnterpriseModal(true)}
                      className="shrink-0"
                    >
                      <Sparkles className="size-3.5 text-success" />
                      Dedicated Concierge
                    </Button>
                  </SectionCardBody>
                </SectionCard>
              ) : (
                <SectionCard className="h-full">
                  <SectionCardHeader
                    icon={<Zap className="text-primary" strokeWidth={1.75} />}
                    title={
                      currentSub?.plan?.name?.toLowerCase().includes('standard')
                        ? 'Upgrade to Premium'
                        : 'Need Higher Limits?'
                    }
                    description="Unlock higher throughput caps, analytics, custom branding, and multi-branch control."
                  />
                  <SectionCardBody className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs leading-relaxed text-on-surface-variant max-w-md">
                      Switch plans anytime without interrupting active visitor queues or ticket history.
                    </p>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setIsPlanModalOpen(true)}
                      className="shrink-0"
                    >
                      View Upgrade Options
                      <ArrowRight className="size-3.5" />
                    </Button>
                  </SectionCardBody>
                </SectionCard>
              )}
            </div>

            <SectionCard className="flex flex-col">
              <SectionCardHeader
                icon={<CreditCard strokeWidth={1.75} />}
                title="Payment Method"
              />
              <SectionCardBody className="flex flex-1 flex-col justify-between gap-4">
                <div className="flex items-center gap-3 rounded-xl border border-border bg-surface-container-low/50 p-3.5">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-success">
                    {isComplimentary ? <Shield className="size-4" /> : <Landmark className="size-4" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-on-surface">
                      {isComplimentary ? 'Direct License' : 'Instant EFT & Stripe'}
                    </p>
                    <p className="text-xs text-on-surface-variant truncate">
                      {isComplimentary
                        ? 'Managed by organization admin'
                        : 'Ozow & recurring card billing'}
                    </p>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  block
                  onClick={() => setShowHistoryModal(true)}
                >
                  View Billing History
                  <ArrowRight className="size-3.5" />
                </Button>
              </SectionCardBody>
            </SectionCard>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Free Trial Banner */}
          {!trialPermanentlyUsed &&
            !isExpired &&
            !isTrialActive &&
            !isPaid &&
            (() => {
              const trialPlan = (plans as AnyFixMe[]).find(
                (p) =>
                  p.price === 0 ||
                  p.type === 'TRIAL' ||
                  (p.name as string).toLowerCase().includes('trial'),
              );
              if (!trialPlan) return null;
              return (
                <SectionCard>
                  <SectionCardHeader
                    icon={<Zap className="text-primary" strokeWidth={1.75} />}
                    title={
                      <span className="inline-flex items-center gap-2">
                        Start 14-Day Free Trial
                        <Badge tone="success" size="sm">
                          No Card Required
                        </Badge>
                      </span>
                    }
                    description="Explore multi-channel queues, visitor tracking, scheduling, and analytics for 14 days."
                    actions={
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => trialMutation.mutate({ planId: trialPlan.id })}
                        loading={trialMutation.isPending}
                      >
                        <Sparkles className="size-3.5" />
                        Activate Free Trial
                      </Button>
                    }
                  />
                </SectionCard>
              );
            })()}

          {/* Trial / Expired / Past Due Banner */}
          {(isTrial || isExpired || isPastDue || isPendingPayment) && currentSub && (
            <Notice
              tone={
                isExpired
                  ? 'danger'
                  : isPastDue
                    ? 'warning'
                    : isPendingPayment
                      ? 'info'
                      : 'neutral'
              }
              icon={isExpired ? <Lock /> : isPastDue ? <CreditCard /> : <Clock />}
              title={
                <span className="inline-flex items-center gap-2">
                  {currentSub?.plan?.name || 'Starter Plan'}
                  <Badge
                    tone={
                      isExpired
                        ? 'danger'
                        : isPastDue
                          ? 'warning'
                          : isPendingPayment
                            ? 'info'
                            : 'neutral'
                    }
                    size="sm"
                  >
                    {isExpired
                      ? 'Plan Expired'
                      : isPastDue
                        ? 'Grace Period'
                        : isPendingPayment
                          ? 'Processing'
                          : `${trialDaysLeft}d left`}
                  </Badge>
                </span>
              }
              action={
                <div className="flex items-center gap-2">
                  {isTrialActive && (
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={() =>
                        setCancelConfirmModal({
                          isOpen: true,
                          immediate: true,
                          title: 'Cancel Trial',
                          description:
                            'Are you sure you want to cancel your trial? Live queuing operations will stop immediately.',
                          confirmText: 'Cancel Trial',
                        })
                      }
                    >
                      Cancel Trial
                    </Button>
                  )}
                  {isExpired && (
                    <Button type="button" size="xs" onClick={() => setIsPlanModalOpen(true)}>
                      Choose a Paid Plan
                    </Button>
                  )}
                </div>
              }
            >
              {isTrialActive
                ? `Trial active since ${formatBillingDate(currentSub?.trialStartDate)}${currentSub?.trialEndDate ? ` · Ends ${formatBillingDate(currentSub?.trialEndDate)}` : ''}`
                : isExpired
                  ? `Access expired on ${formatBillingDate(currentSub?.trialEndDate || currentSub?.endedAt)}. Select an active plan below to resume operations.`
                  : isPastDue
                    ? 'Your payment failed. Please select or update a payment plan to restore access.'
                    : 'Waiting on checkout confirmation.'}
            </Notice>
          )}

          <SectionCard>
            <SectionCardHeader
              icon={<Info strokeWidth={1.75} />}
              title={
                isTrial
                  ? 'Your trial is active'
                  : isPastDue
                    ? 'Subscription Past Due'
                    : isPendingPayment
                      ? 'Payment Pending'
                      : isExpired
                        ? 'Your subscription has expired'
                        : 'Choose a Plan'
              }
              description={
                isPastDue || isPendingPayment
                  ? 'Resolve payment or pick a new plan to continue uninterrupted.'
                  : 'Compare monthly and annual plans processed securely via Ozow or Stripe.'
              }
              actions={
                <Button type="button" size="sm" onClick={() => setIsPlanModalOpen(true)}>
                  View All Plans
                </Button>
              }
            />
          </SectionCard>

          {/* Enterprise Tier */}
          <SectionCard>
            <SectionCardHeader
              icon={<Building2 className="text-primary" strokeWidth={1.75} />}
              title={
                <span className="inline-flex items-center gap-2">
                  Enterprise
                  <Badge tone="neutral" size="sm">
                    Custom Setup
                  </Badge>
                </span>
              }
              description="Tailored infrastructure, SLA guarantees, and dedicated support for high-volume organizations."
              actions={
                <Button type="button" variant="outline" size="sm" onClick={() => setShowEnterpriseModal(true)}>
                  Contact Sales
                  <ArrowRight className="size-3.5" />
                </Button>
              }
            />
            <SectionCardBody>
              <div className="grid grid-cols-1 gap-2.5 text-xs text-on-surface sm:grid-cols-2">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-success shrink-0" />
                  Unlimited Queues & Locations
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-success shrink-0" />
                  White-labeling & Branding
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-success shrink-0" />
                  Dedicated Account Manager
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-success shrink-0" />
                  Custom API & HIS Integrations
                </div>
              </div>
            </SectionCardBody>
          </SectionCard>

          <Notice tone="info" icon={<Shield />} title="Secure Payments with Ozow & Stripe">
            Instant EFT supports Capitec, FNB, Standard Bank, Absa, Nedbank, Investec, TymeBank, African Bank, and Discovery Bank alongside global cards via Stripe.
          </Notice>
        </div>
      )}

      {/* Payment Return Status Dialog */}
      <Dialog
        open={!!statusMessage}
        onOpenChange={async (open) => {
          if (!open && statusMessage) {
            await queryClient.invalidateQueries({ queryKey: ['billing-subscription'] });
            await queryClient.invalidateQueries({ queryKey: ['current-subscription'] });
            await queryClient.invalidateQueries({ queryKey: ['workspace-billing'] });
            router.replace('/dashboard/settings/billing', undefined, { shallow: true });
          }
        }}
        size="sm"
        flush
      >
        {statusMessage && (
          <>
            <DialogBody className="flex flex-col items-center py-8 text-center">
              <div
                className={cn(
                  'mb-4 flex size-12 items-center justify-center rounded-xl border',
                  statusMessage.type === 'success'
                    ? 'border-success/30 bg-success-soft text-success'
                    : statusMessage.type === 'cancelled'
                      ? 'border-warning/30 bg-warning-soft text-warning'
                      : 'border-danger/30 bg-danger-soft text-danger',
                )}
              >
                {statusMessage.type === 'success' ? (
                  <CheckCircle2 className="size-6" />
                ) : statusMessage.type === 'cancelled' ? (
                  <Ban className="size-6" />
                ) : (
                  <AlertCircle className="size-6" />
                )}
              </div>
              <DialogTitle>{statusMessage.title}</DialogTitle>
              <DialogDescription className="mt-1.5 max-w-xs">{statusMessage.text}</DialogDescription>
            </DialogBody>
            <DialogFooter>
              <Button
                type="button"
                block
                onClick={async () => {
                  await queryClient.invalidateQueries({ queryKey: ['billing-subscription'] });
                  await queryClient.invalidateQueries({ queryKey: ['current-subscription'] });
                  await queryClient.invalidateQueries({ queryKey: ['workspace-billing'] });
                  router.replace('/dashboard/settings/billing', undefined, { shallow: true });
                }}
              >
                {statusMessage.type === 'success'
                  ? 'Continue to Billing'
                  : statusMessage.type === 'cancelled'
                    ? 'Return to Billing'
                    : 'Try Again'}
                <ArrowRight className="size-3.5" />
              </Button>
            </DialogFooter>
          </>
        )}
      </Dialog>

      {/* Checkout Dialog */}
      <Dialog
        open={!!checkoutPlan}
        onOpenChange={(open) => !open && setCheckoutPlan(null)}
        size="sm"
        flush
      >
        {checkoutPlan && (
          <>
            <DialogHeader onClose={() => setCheckoutPlan(null)}>
              <DialogTitle>Complete Purchase</DialogTitle>
              <DialogDescription>
                Upgrading to <strong className="text-on-surface">{checkoutPlan.name}</strong>
              </DialogDescription>
            </DialogHeader>

            <DialogBody className="space-y-4">
              <div className="flex items-center justify-between rounded-xl border border-border bg-surface-container-low/50 p-4">
                <span className="text-xs font-medium text-on-surface-variant capitalize">
                  Billed {billingInterval}
                </span>
                <div className="text-right tabular-nums">
                  {(() => {
                    if (checkoutProvider === 'STRIPE') {
                      const tierPrices: Record<string, { monthly: number; yearly: number }> = {
                        basic: { monthly: 49, yearly: 490 },
                        growth: { monthly: 99, yearly: 990 },
                        plus: { monthly: 149, yearly: 1490 },
                        enterprise: { monthly: 499, yearly: 4990 },
                      };
                      const n = (checkoutPlan.name || '').toLowerCase();
                      const t = (checkoutPlan.type || '').toUpperCase();
                      const tierKey =
                        t === 'ENTERPRISE' || n.includes('enterprise')
                          ? 'enterprise'
                          : t === 'PLUS' || n.includes('plus')
                            ? 'plus'
                            : t === 'GROWTH' || n.includes('growth')
                              ? 'growth'
                              : 'basic';
                      const tier = tierPrices[tierKey] || tierPrices.basic;
                      const displayAmt =
                        billingInterval === 'yearly' ? tier.yearly : tier.monthly;
                      return (
                        <span className="text-xl font-semibold text-on-surface">
                          ${displayAmt.toLocaleString('en-US')}
                          <span className="ml-1 text-xs font-normal text-on-surface-variant">
                            /{billingInterval === 'yearly' ? 'yr' : 'mo'}
                          </span>
                        </span>
                      );
                    }

                    const rawPrice =
                      checkoutPlan.price >= 1000
                        ? Math.round(checkoutPlan.price / 100)
                        : checkoutPlan.price;
                    const rawAnnual =
                      checkoutPlan.annualPrice && checkoutPlan.annualPrice >= 1000
                        ? Math.round(checkoutPlan.annualPrice / 100)
                        : checkoutPlan.annualPrice || 0;
                    const displayAmt =
                      billingInterval === 'yearly' && rawAnnual > 0
                        ? rawAnnual
                        : billingInterval === 'yearly'
                          ? Math.floor(
                              rawPrice * 12 * (1 - (checkoutPlan.annualDiscountPercent || 10) / 100),
                            )
                          : rawPrice;
                    return (
                      <span className="text-xl font-semibold text-on-surface">
                        R{displayAmt.toLocaleString('en-ZA')}
                        <span className="ml-1 text-xs font-normal text-on-surface-variant">
                          /{billingInterval === 'yearly' ? 'yr' : 'mo'}
                        </span>
                      </span>
                    );
                  })()}
                </div>
              </div>

              <ul className="space-y-2 text-xs text-on-surface">
                <li className="flex items-center gap-2">
                  <CheckCircle2 className="size-4 text-primary shrink-0" />
                  {checkoutPlan.limits?.maxServices || 1} Services &{' '}
                  {(
                    checkoutPlan.limits?.dailyTicketCap ||
                    checkoutPlan.limits?.maxTokens ||
                    1000
                  ).toLocaleString()}{' '}
                  Tickets/day
                </li>
                {checkoutPlan.features?.whatsappChat && (
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-primary shrink-0" />
                    WhatsApp Live Chat{checkoutPlan.features?.whatsappChatbot ? ' & AI Bot' : ''}
                  </li>
                )}
                {checkoutPlan.features?.customBranding && (
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-primary shrink-0" />
                    Custom Branding
                  </li>
                )}
                {checkoutPlan.features?.textToSpeech && (
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-primary shrink-0" />
                    TV Voice Callouts (TTS)
                  </li>
                )}
                {checkoutPlan.features?.crossBranchAnalytics && (
                  <li className="flex items-center gap-2">
                    <CheckCircle2 className="size-4 text-primary shrink-0" />
                    Cross-Branch Analytics &amp; Webhooks
                  </li>
                )}
              </ul>

              <p className="flex items-center gap-1.5 text-[11px] text-on-surface-variant">
                <Shield className="size-3.5 text-success shrink-0" />
                {checkoutProvider === 'STRIPE'
                  ? 'Automated recurring billing by Stripe · Cancel anytime'
                  : 'Secure Instant EFT via Ozow (South Africa)'}
              </p>

              {paymentData && (
                <form
                  ref={paymentFormRef}
                  action={
                    paymentData.url ||
                    paymentData.checkoutUrl ||
                    paymentData.paymentUrl ||
                    'https://pay.ozow.com/'
                  }
                  method="POST"
                  target="_self"
                  className="hidden"
                >
                  {ozowFields.map((field) => (
                    <input
                      key={field}
                      type="hidden"
                      name={field.charAt(0).toUpperCase() + field.slice(1)}
                      value={String(paymentData[field] ?? '')}
                    />
                  ))}
                </form>
              )}
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setCheckoutPlan(null)}>
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={confirmCheckout}
                loading={subscribeMutation.isPending || trialMutation.isPending || !!paymentData}
              >
                <Lock className="size-3.5" />
                {paymentData
                  ? 'Redirecting...'
                  : checkoutPlan?.price === 0
                    ? 'Activate Plan'
                    : checkoutProvider === 'STRIPE'
                      ? 'Subscribe via Stripe'
                      : 'Pay with Ozow'}
              </Button>
            </DialogFooter>
          </>
        )}
      </Dialog>

      {/* Enterprise Contact Modal */}
      <Dialog
        open={showEnterpriseModal}
        onOpenChange={(open) => !open && setShowEnterpriseModal(false)}
        size="md"
        flush
      >
        <DialogHeader onClose={() => setShowEnterpriseModal(false)}>
          <DialogTitle>Contact Sales</DialogTitle>
          <DialogDescription>
            Tell us about your organization&apos;s scale and SLA requirements.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            enterpriseMutation.mutate(enterpriseForm);
          }}
        >
          <DialogBody className="space-y-4">
            <Field label="Your Name" required>
              <Input
                required
                type="text"
                value={enterpriseForm.name}
                onChange={(e) => setEnterpriseForm({ ...enterpriseForm, name: e.target.value })}
              />
            </Field>
            <Field label="Company Name" required>
              <Input
                required
                type="text"
                value={enterpriseForm.companyName}
                onChange={(e) =>
                  setEnterpriseForm({ ...enterpriseForm, companyName: e.target.value })
                }
              />
            </Field>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Email Address" required>
                <Input
                  required
                  type="email"
                  value={enterpriseForm.email}
                  onChange={(e) =>
                    setEnterpriseForm({ ...enterpriseForm, email: e.target.value })
                  }
                />
              </Field>
              <Field label="Phone Number">
                <Input
                  type="tel"
                  value={enterpriseForm.phone}
                  onChange={(e) =>
                    setEnterpriseForm({ ...enterpriseForm, phone: e.target.value })
                  }
                />
              </Field>
            </div>
            <Field label="How can we help?" required>
              <Textarea
                required
                rows={4}
                value={enterpriseForm.message}
                onChange={(e) =>
                  setEnterpriseForm({ ...enterpriseForm, message: e.target.value })
                }
                placeholder="Tell us about your branches, daily volume, and integrations..."
              />
            </Field>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowEnterpriseModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={enterpriseMutation.isPending}>
              <Send className="size-3.5" />
              Submit Inquiry
            </Button>
          </DialogFooter>
        </form>
      </Dialog>

      {/* Billing History Modal */}
      <Dialog
        open={showHistoryModal}
        onOpenChange={(open) => !open && setShowHistoryModal(false)}
        size="lg"
        flush
      >
        {(() => {
          const rawTransactions = workspaceBilling?.transactions?.transactions || [];
          const settledInvoices = rawTransactions.filter((tx: AnyFixMe) =>
            ['COMPLETE', 'SUCCESS', 'SUCCEEDED', 'PAID'].includes(
              (tx.status || '').toUpperCase(),
            ),
          );
          const displayList = historyTab === 'invoices' ? settledInvoices : rawTransactions;

          return (
            <>
              <DialogHeader onClose={() => setShowHistoryModal(false)}>
                <div className="flex items-center gap-2">
                  <CreditCard className="size-4 text-primary" />
                  <DialogTitle>Billing & Invoicing History</DialogTitle>
                </div>
                <DialogDescription>
                  Receipts and automated settlement records for this workspace.
                </DialogDescription>
              </DialogHeader>

              <div className="border-b border-border bg-surface-container-low/50 px-5 py-2.5">
                <Tabs
                  variant="pills"
                  aria-label="Billing records view"
                  value={historyTab}
                  onChange={setHistoryTab}
                  items={[
                    {
                      id: 'invoices',
                      label: 'Tax Invoices & Receipts',
                      icon: <FileText className="size-3.5" />,
                      badge: (
                        <Badge tone="neutral" size="sm">
                          {settledInvoices.length}
                        </Badge>
                      ),
                    },
                    {
                      id: 'all',
                      label: 'All Activity',
                      icon: <Clock className="size-3.5" />,
                      badge: (
                        <Badge tone="neutral" size="sm">
                          {rawTransactions.length}
                        </Badge>
                      ),
                    },
                  ]}
                />
              </div>

              <DialogBody>
                {isWorkspaceBillingLoading ? (
                  <div className="flex items-center justify-center gap-2 py-10 text-xs text-on-surface-variant">
                    <Spinner className="size-4" />
                    <span>Loading records...</span>
                  </div>
                ) : displayList.length === 0 ? (
                  <EmptyState
                    icon={<Shield />}
                    title={
                      historyTab === 'invoices'
                        ? isComplimentary
                          ? 'Complimentary Enterprise Allocation'
                          : 'No Settled Invoices Yet'
                        : 'No Billing Activity Found'
                    }
                    description={
                      historyTab === 'invoices'
                        ? isComplimentary
                          ? 'Your workspace is active under a sponsored enterprise plan.'
                          : 'Tax invoices appear automatically after a payment settles.'
                        : 'No checkout attempts or subscription records found.'
                    }
                  />
                ) : (
                  <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
                    {displayList.map((tx: AnyFixMe) => {
                      const st = (tx.status || '').toUpperCase();
                      const isSettled = ['COMPLETE', 'SUCCESS', 'SUCCEEDED', 'PAID'].includes(st);
                      const isPending = st === 'PENDING';
                      const isCancelled = ['CANCELLED', 'EXPIRED'].includes(st);

                      return (
                        <div
                          key={tx.id}
                          className="flex flex-col gap-3 bg-card p-4 transition-colors hover:bg-surface-container-low/50 sm:flex-row sm:items-center sm:justify-between"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="truncate font-mono text-xs font-medium text-on-surface">
                                {tx.transactionRef || tx.id.slice(0, 8)}
                              </span>
                              <Badge
                                tone={
                                  isSettled
                                    ? 'success'
                                    : isPending
                                      ? 'warning'
                                      : isCancelled
                                        ? 'neutral'
                                        : 'danger'
                                }
                                size="sm"
                              >
                                {tx.status}
                              </Badge>
                            </div>
                            <p className="text-xs text-on-surface-variant">
                              {tx.createdAt
                                ? new Date(tx.createdAt).toLocaleDateString('en-US', {
                                    month: 'short',
                                    day: 'numeric',
                                    year: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })
                                : '—'}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-3">
                            <div className="text-right tabular-nums">
                              <p className="text-sm font-semibold text-on-surface">
                                {formatTxAmount(tx.amount || 0, tx.currency)}
                              </p>
                              <p className="text-[11px] text-outline">Instant EFT</p>
                            </div>

                            {isPending && (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                disabled={cancelTxMutation.isPending}
                                onClick={() => cancelTxMutation.mutate(tx.transactionRef)}
                              >
                                <X className="size-3" />
                                Cancel
                              </Button>
                            )}

                            {isSettled && (
                              <Button
                                type="button"
                                variant="outline"
                                size="xs"
                                onClick={() => setSelectedReceiptTx(tx)}
                              >
                                <Printer className="size-3" />
                                Receipt
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </DialogBody>

              <DialogFooter className="justify-between">
                <span className="text-xs text-on-surface-variant">
                  VAT registered · Automated settlement
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowHistoryModal(false)}
                >
                  Close
                </Button>
              </DialogFooter>
            </>
          );
        })()}
      </Dialog>

      {/* Printable Tax Receipt Dialog */}
      <Dialog
        open={!!selectedReceiptTx}
        onOpenChange={(open) => !open && setSelectedReceiptTx(null)}
        size="md"
        flush
      >
        {selectedReceiptTx && (() => {
          const rawAmt = Number(selectedReceiptTx.amount) || 0;
          const currency = selectedReceiptTx.currency || 'ZAR';
          const units = rawAmt >= 10000 ? rawAmt / 100 : rawAmt;
          const isZar = currency === 'ZAR';
          const subtotal = isZar ? units / 1.15 : units;
          const taxAmt = isZar ? units - subtotal : 0;
          const channelLabel =
            selectedReceiptTx.gateway === 'stripe' || selectedReceiptTx.paymentMethod === 'STRIPE'
              ? 'Card (Stripe)'
              : selectedReceiptTx.gateway === 'ozow' || selectedReceiptTx.paymentMethod === 'OZOW'
                ? 'Instant EFT (Ozow)'
                : selectedReceiptTx.paymentMethod || selectedReceiptTx.gateway || 'Online Payment';
          const planTitle =
            selectedReceiptTx.planName ||
            selectedReceiptTx.description ||
            currentSub?.plan?.name ||
            'Qmova Cloud Subscription';

          return (
            <>
              <DialogHeader onClose={() => setSelectedReceiptTx(null)}>
                <DialogTitle>Payment Receipt</DialogTitle>
                <DialogDescription>Qmova Cloud Subscription</DialogDescription>
              </DialogHeader>

              <DialogBody className="space-y-4">
                <dl className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-on-surface-variant">Invoice / Reference</dt>
                    <dd className="font-mono font-semibold text-on-surface">
                      {selectedReceiptTx.transactionRef}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-on-surface-variant">Settlement Date</dt>
                    <dd className="text-on-surface">
                      {new Date(selectedReceiptTx.createdAt).toLocaleString('en-US', {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-on-surface-variant">Payment Channel</dt>
                    <dd className="text-on-surface">{channelLabel}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-on-surface-variant">Settlement Status</dt>
                    <dd>
                      <Badge tone="success" size="sm">
                        {selectedReceiptTx.status}
                      </Badge>
                    </dd>
                  </div>
                </dl>

                <div className="space-y-2 rounded-xl border border-border bg-surface-container-low/50 p-4 text-xs tabular-nums">
                  <div className="flex justify-between font-medium text-on-surface">
                    <span>{planTitle}</span>
                    <span>{formatTxAmount(selectedReceiptTx.amount, currency)}</span>
                  </div>
                  <div className="space-y-1.5 border-t border-border pt-2 text-on-surface-variant">
                    {isZar && (
                      <>
                        <div className="flex justify-between">
                          <span>Subtotal (Excl. VAT)</span>
                          <span>
                            {currency} {subtotal.toFixed(2)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span>VAT (15% incl.)</span>
                          <span>
                            {currency} {taxAmt.toFixed(2)}
                          </span>
                        </div>
                      </>
                    )}
                    <div className="flex justify-between border-t border-dashed border-border pt-2 text-sm font-semibold text-on-surface">
                      <span>Total Settled</span>
                      <span className="text-primary">
                        {formatTxAmount(selectedReceiptTx.amount, currency)}
                      </span>
                    </div>
                  </div>
                </div>
              </DialogBody>

              <DialogFooter>
                <Button type="button" variant="outline" size="sm" onClick={() => window.print()}>
                  <Printer className="size-3.5" />
                  Print / Save PDF
                </Button>
                <Button type="button" size="sm" onClick={() => setSelectedReceiptTx(null)}>
                  Done
                </Button>
              </DialogFooter>
            </>
          );
        })()}
      </Dialog>
    </div>
  );
}
