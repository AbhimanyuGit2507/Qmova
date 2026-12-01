import React, { useState, useEffect, useMemo, useRef } from 'react';
import { CheckCircle2, AlertCircle, Loader2, Zap, ArrowRight, Sparkles, Crown, CreditCard, Shield, Ban, Clock, Printer, FileText, Check, X } from 'lucide-react';
import { fetchApi } from '../../lib/api';
import { useRouter } from 'next/router';
import { toast } from 'sonner';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { usePlan } from '../../hooks/usePlan';
import { PlanSelectModal } from '../billing/PlanSelectModal';
import { DowngradeWarningModal } from '../billing/DowngradeWarningModal';
import { ConfirmModal } from '../modals/ConfirmModal';
import { Button } from '../ui/button';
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

export default function BillingSettings() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const paymentFormRef = useRef<HTMLFormElement | null>(null);
  const [paymentData, setPaymentData] = useState<OzowPaymentData | null>(null);
  const [billingInterval, setBillingInterval] = useState('monthly');
  const [showEnterpriseModal, setShowEnterpriseModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [historyTab, setHistoryTab] = useState<'invoices' | 'all'>('invoices');
  const [selectedReceiptTx, setSelectedReceiptTx] = useState<any>(null);
  const [checkoutPlan, setCheckoutPlan] = useState<AnyFixMe>(null);
  const [checkoutProvider, setCheckoutProvider] = useState<'OZOW' | 'STRIPE'>('OZOW');
  const [checkoutCountryCode, setCheckoutCountryCode] = useState<string>('ZA');
  const [enterpriseForm, setEnterpriseForm] = useState({ name: '', companyName: '', email: '', phone: '', message: '' });
  const ozowFields = useMemo<Array<keyof OzowPaymentData>>(
    () => ['siteCode', 'countryCode', 'currencyCode', 'amount', 'transactionReference', 'bankReference', 'cancelUrl', 'errorUrl', 'successUrl', 'notifyUrl', 'isTest', 'hashCheck'],
    [],
  );
  const paymentStatus = useMemo(() => {
    if (Array.isArray(router.query.status)) return router.query.status[0];
    return router.query.status;
  }, [router.query.status]);

  // Fetch Current Subscription
  const { data: currentSub, isLoading: isSubLoading } = useQuery({
    queryKey: ['current-subscription'],
    queryFn: () => fetchApi('/billing/subscriptions/current'),
  });

  // Fetch Workspace Billing & Transaction History
  const { data: workspaceBilling, isLoading: isWorkspaceBillingLoading } = useQuery({
    queryKey: ['workspace-billing'],
    queryFn: () => fetchApi('/billing/workspace'),
    enabled: showHistoryModal,
  });

  // Fetch Active Plans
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
      if (
        data?.url &&
        typeof data.url === 'string' &&
        data.url.startsWith('http')
      ) {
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
        body: JSON.stringify(data)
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
  const [cancelConfirmModal, setCancelConfirmModal] = useState<{ isOpen: boolean; immediate: boolean; title: string; description: string; confirmText: string } | null>(null);
  const [selectedPlanForDowngrade, setSelectedPlanForDowngrade] = useState<AnyFixMe>(null);
  const [selectedBillingInterval, setSelectedBillingInterval] = useState('monthly');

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
    }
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
    }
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

  // Automatically sync cancellation to backend if user returns from checkout with cancelled status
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
  }, [paymentStatus, router.query]);

  const formatTxAmount = (amount: number, currency = 'ZAR') => {
    // Normalization: system stores cents (499900 = R4,999.00). Legacy records stored whole rands (< 10000).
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
        text: 'Payment completed successfully! Your enterprise workspace subscription is now active.',
      };
    }
    if (paymentStatus === 'cancelled') {
      return {
        type: 'cancelled' as const,
        title: 'Checkout Cancelled',
        text: 'The checkout session was safely cancelled. No funds were debited from your bank account.',
      };
    }
    if (paymentStatus === 'error') {
      return {
        type: 'error' as const,
        title: 'Payment Incomplete',
        text: 'An error occurred during payment processing or the checkout session timed out. Please try again.',
      };
    }
    return null;
  }, [paymentStatus]);

  const { usage, limits, queueUsagePct, serviceUsagePct, locationUsagePct, tokenUsagePct, trialPermanentlyUsed } = usePlan();

  const handleUpgradeClick = (plan: AnyFixMe) => {
    // If it's a downgrade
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
  // Active paying users and users with an ACTIVE trial see plan details; expired trials see plan options
  const isPaid = (currentSub?.status === 'ACTIVE' || isTrialActive) && !isExpired;
  const isPastDue = currentSub?.status === 'PAST_DUE';
  const isPendingPayment = currentSub?.status === 'PENDING_PAYMENT';

  const isComplimentary = Boolean(
    currentSub?.isComplimentary ||
    (currentSub?.metadata as any)?.isFree ||
    currentSub?.plan?.price === 0
  );
  const isEnterpriseTier = Boolean(
    currentSub?.plan?.name?.toLowerCase().includes('enterprise')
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
      toast.success(immediate ? 'Trial cancelled successfully.' : 'Plan cancellation requested. You will retain access until the end of the billing period.');
      // Refresh page data
      window.location.reload();
    } catch (error: AnyFixMe) {
      toast.error(error.response?.data?.message || 'Failed to cancel subscription.');
    }
  };

  return (
    <>
      {/* Payment Confirmation Modal */}
      {statusMessage && (
        <div className="fixed inset-0 bg-zinc-950/80 backdrop-blur-xl z-[150] flex items-center justify-center p-4 animate-in fade-in duration-300">
          <div className="bg-card dark:bg-zinc-900 border border-border dark:border-white/10 rounded-[32px] shadow-2xl w-full max-w-md overflow-hidden flex flex-col items-center text-center relative animate-in zoom-in-95 duration-500 ease-out">
            {/* Top decorative glow */}
            <div className={`absolute top-0 left-1/2 -translate-x-1/2 w-[200%] h-32 blur-[64px] rounded-full opacity-20 pointer-events-none ${
              statusMessage.type === 'success' ? 'bg-emerald-500' :
              statusMessage.type === 'cancelled' ? 'bg-amber-500' : 'bg-red-500'
            }`}></div>
            
            <div className="p-10 w-full relative z-10 flex flex-col items-center">
              <div className={`w-24 h-24 rounded-[32px] flex items-center justify-center mb-8 rotate-3 shadow-xl backdrop-blur-md border ${
                statusMessage.type === 'success' 
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500 shadow-emerald-500/20' :
                statusMessage.type === 'cancelled'
                  ? 'bg-amber-500/10 border-amber-500/30 text-amber-500 shadow-amber-500/20'
                  : 'bg-red-500/10 border-red-500/30 text-red-500 shadow-red-500/20'
              }`}>
                {statusMessage.type === 'success' ? (
                  <CheckCircle2 strokeWidth={2.5} className="w-12 h-12 -rotate-3" /> 
                ) : statusMessage.type === 'cancelled' ? (
                  <Ban strokeWidth={2.5} className="w-12 h-12 -rotate-3" />
                ) : (
                  <AlertCircle strokeWidth={2.5} className="w-12 h-12 -rotate-3" />
                )}
              </div>
              
              <h2 className="text-2xl font-bold text-on-surface dark:text-white tracking-tight mb-3">
                {statusMessage.title}
              </h2>
              <p className="text-on-surface-variant dark:text-zinc-400 mb-10 leading-relaxed max-w-[280px]">
                {statusMessage.text}
              </p>
              
              <button 
                onClick={async () => {
                  // Invalidate subscription & billing caches so the page is 100% fresh
                  await queryClient.invalidateQueries({ queryKey: ['billing-subscription'] });
                  await queryClient.invalidateQueries({ queryKey: ['current-subscription'] });
                  await queryClient.invalidateQueries({ queryKey: ['workspace-billing'] });
                  router.replace('/dashboard/settings/billing', undefined, { shallow: true });
                }}
                className={`w-full h-14 rounded-2xl font-semibold text-[15px] transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5 active:translate-y-0 flex items-center justify-center gap-2 group ${
                  statusMessage.type === 'success' 
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-white shadow-emerald-500/25' :
                  statusMessage.type === 'cancelled'
                    ? 'bg-zinc-800 hover:bg-zinc-700 text-white shadow-zinc-800/25'
                    : 'bg-red-500 hover:bg-red-400 text-white shadow-red-500/25'
                }`}
              >
                {statusMessage.type === 'success' ? 'Go to Dashboard' : statusMessage.type === 'cancelled' ? 'Return to Billing' : 'Try Again'}
                <ArrowRight className="w-4 h-4 opacity-70 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Plan Selection Modal */}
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
      />

      {/* Downgrade Warning Modal */}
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

      {/* Confirmation Modal */}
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
        <div className="flex items-center gap-3 text-outline font-body-md text-body-md p-8 justify-center">
          <Loader2 strokeWidth={1.5} className="w-5 h-5 animate-spin" />
          Loading billing info...
        </div>
      ) : isPaid ? (
        <div className="flex flex-col gap-8 max-w-6xl mx-auto w-full animate-in fade-in duration-500">
          {/* POST-PURCHASE VIEW: Active Plan Details */}
          
          {/* Hero Subscription Card */}
          <div className={`relative overflow-hidden rounded-[2.5rem] p-8 md:p-12 border shadow-2xl ${
            isTrial 
              ? 'bg-gradient-to-br from-indigo-950/80 to-purple-950/80 border-indigo-500/30 shadow-indigo-500/10' 
              : 'bg-gradient-to-br from-zinc-900/90 to-black border-white/10 shadow-black/50'
          } backdrop-blur-xl group`}>
            {/* Background Glows & Mesh */}
            <div className="absolute -top-40 -right-40 w-[500px] h-[500px] rounded-full blur-[120px] opacity-25 pointer-events-none transition-transform duration-1000 group-hover:scale-110 bg-primary" />
            <div className="absolute -bottom-40 -left-40 w-[500px] h-[500px] rounded-full blur-[120px] opacity-15 pointer-events-none transition-transform duration-1000 group-hover:scale-110 bg-primary" />
            <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-5 pointer-events-none"></div>

            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-10">
              
              <div className="flex-1">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-primary/30 bg-primary/15 text-white text-xs font-bold uppercase tracking-widest mb-6 shadow-sm backdrop-blur-md">
                  <span className="w-2 h-2 rounded-full shadow-[0_0_8px_currentColor] bg-primary"></span>
                  {isTrial 
                    ? '14-Day Trial Active' 
                    : isComplimentary
                    ? 'Complimentary Enterprise License'
                    : `${(currentSub?.billingInterval || 'Monthly').toUpperCase()} Subscription Active`}
                </div>
                
                <h2 className="text-4xl md:text-5xl lg:text-6xl font-black text-white tracking-tight mb-4 flex items-center gap-4">
                  {currentSub?.plan?.name || 'Starter Plan'}
                  {(currentSub?.plan?.name?.toLowerCase().includes('pro') || isEnterpriseTier) && <Crown className="w-10 h-10 text-amber-400 drop-shadow-[0_0_15px_rgba(251,191,36,0.4)]" />}
                </h2>
                <p className="text-zinc-300 text-lg md:text-xl font-medium max-w-xl leading-relaxed">
                  {isTrial 
                    ? `You have ${trialDaysLeft} days remaining in your free trial${formattedRenewalDate ? ` (valid through ${formattedRenewalDate})` : ''} to explore all premium features.` 
                    : isComplimentary
                    ? `Your subscription is active with complimentary enterprise access${formattedRenewalDate ? ` through ${formattedRenewalDate}` : ''}.`
                    : currentSub?.cancellationDate
                    ? `Your subscription is active${formattedRenewalDate ? ` through ${formattedRenewalDate}` : ''} and will not renew.`
                    : `Your subscription is active${formattedRenewalDate ? ` and will auto-renew on ${formattedRenewalDate}` : ''}.`}
                </p>

                <div className="flex flex-wrap items-center gap-4 mt-10">
                  {isTrial ? (
                    <button onClick={() => setIsPlanModalOpen(true)} className="px-8 h-14 bg-white text-indigo-950 hover:bg-indigo-50 rounded-2xl font-bold transition-all shadow-xl shadow-white/10 flex items-center gap-2 hover:-translate-y-0.5 active:translate-y-0 text-base">
                      <Sparkles className="w-5 h-5" /> Upgrade to a Paid Plan
                    </button>
                  ) : (
                    <button onClick={() => setIsPlanModalOpen(true)} className="px-8 h-14 bg-white/10 hover:bg-white/20 text-white border border-white/20 rounded-2xl font-bold transition-all flex items-center gap-2 backdrop-blur-md hover:-translate-y-0.5 active:translate-y-0 text-base">
                      Change Plan
                    </button>
                  )}
                  {!currentSub?.cancellationDate && !isTrial && (
                    isComplimentary ? (
                      <div className="px-5 h-14 bg-white/5 border border-white/15 rounded-2xl flex items-center gap-2.5 text-xs font-semibold text-zinc-300 backdrop-blur-md shadow-sm">
                        <Shield className="w-4 h-4 text-emerald-400" /> Managed Organization License
                      </div>
                    ) : (
                      <button 
                        onClick={() => setCancelConfirmModal({
                          isOpen: true,
                          immediate: false,
                          title: 'Cancel Subscription',
                          description: 'Are you sure you want to cancel your subscription? You will retain access until the end of your billing cycle.',
                          confirmText: 'Cancel Subscription',
                        })}
                        className="px-6 h-14 text-zinc-400 hover:text-white hover:bg-white/5 rounded-2xl transition-all text-sm font-semibold"
                      >
                        Cancel Subscription
                      </button>
                    )
                  )}
                  {isTrial && (
                    <button
                      onClick={() => setCancelConfirmModal({
                        isOpen: true,
                        immediate: true,
                        title: 'End Trial Early',
                        description: 'Are you sure you want to cancel your trial early? You will immediately lose access to queuing operations.',
                        confirmText: 'End Trial',
                      })}
                      className="px-6 h-14 text-zinc-400 hover:text-white hover:bg-white/5 rounded-2xl transition-all text-sm font-semibold"
                    >
                      End Trial Early
                    </button>
                  )}
                </div>
              </div>

              {/* Quick Features List */}
              <div className="bg-white/5 border border-white/10 rounded-3xl p-8 backdrop-blur-md min-w-[320px] shadow-2xl relative overflow-hidden group-hover:border-white/20 transition-colors">
                <div className="absolute inset-0 bg-gradient-to-br from-white/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                <h4 className="text-zinc-400 text-xs font-bold uppercase tracking-[0.2em] mb-6 flex items-center gap-2">
                  <Shield className="w-4 h-4" /> Plan Features
                </h4>
                <ul className="space-y-4">
                  <li className="flex items-center gap-4 text-white text-base font-medium">
                    <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    Up to {limits.maxLocations > 0 ? limits.maxLocations : 'Unlimited'} Location{limits.maxLocations === 1 ? '' : 's'}
                  </li>
                  <li className="flex items-center gap-4 text-white text-base font-medium">
                    <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    Up to {limits.maxServices > 0 ? limits.maxServices : 'Unlimited'} Services
                  </li>
                  <li className="flex items-center gap-4 text-white text-base font-medium">
                    <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    Up to {limits.maxTokens > 0 ? limits.maxTokens.toLocaleString() : 'Unlimited'} Tickets/day
                  </li>
                  {currentSub?.plan?.features?.whatsappNotifications && (
                    <li className="flex items-center gap-4 text-white text-base font-medium">
                      <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                      WhatsApp Notifications
                    </li>
                  )}
                  {currentSub?.plan?.features?.customBranding && (
                    <li className="flex items-center gap-4 text-white text-base font-medium">
                      <div className="w-6 h-6 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
                        <CheckCircle2 className="w-4 h-4" />
                      </div>
                      Custom Branding
                    </li>
                  )}
                </ul>
              </div>

            </div>
          </div>

          {/* Usage Stats Row */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            
            {/* Queues Usage */}
            <div className="bg-card dark:bg-zinc-900/60 border border-border dark:border-white/10 rounded-[2rem] p-6 flex flex-col items-center justify-between group overflow-hidden relative shadow-lg">
              <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full blur-3xl group-hover:bg-primary/10 transition-colors duration-700"></div>
              
              <div className="relative z-10 text-center w-full mb-6">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-primary/10 text-primary mb-3 border border-primary/20 shadow-inner">
                  <span className="material-symbols-outlined text-[24px]">layers</span>
                </div>
                <h3 className="text-xl font-bold text-on-surface dark:text-white mb-1">Active Queues</h3>
                <p className="text-zinc-500 dark:text-zinc-400 text-xs font-medium">Queues in workspace</p>
                <div className="mt-4 flex items-baseline justify-center gap-1.5">
                  <span className="text-4xl font-black text-on-surface dark:text-white tracking-tighter">{usage.queues}</span>
                  <span className="text-zinc-400 font-bold text-base">/ {limits.maxQueues > 0 ? limits.maxQueues : '∞'}</span>
                </div>
              </div>

              <div className="relative z-10 w-28 h-28 flex items-center justify-center shrink-0">
                <svg className="w-full h-full transform -rotate-90 drop-shadow-[0_0_8px_rgba(21,113,255,0.3)]" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="8" fill="none" className="text-surface-container-high dark:text-zinc-800" />
                  <circle 
                    cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="8" fill="none" 
                    strokeLinecap="round"
                    className="text-primary transition-all duration-1000 ease-out"
                    strokeDasharray={`${2 * Math.PI * 40}`}
                    strokeDashoffset={`${2 * Math.PI * 40 * (1 - (queueUsagePct / 100))}`}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center flex-col">
                  <span className="text-2xl font-black text-on-surface dark:text-white">
                    {Math.round(queueUsagePct)}%
                  </span>
                </div>
              </div>
            </div>

            {/* Services Usage */}
            <div className="bg-card dark:bg-zinc-900/60 border border-border dark:border-white/10 rounded-[2rem] p-6 flex flex-col items-center justify-between group overflow-hidden relative shadow-lg">
              <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full blur-3xl group-hover:bg-primary/10 transition-colors duration-700"></div>
              
              <div className="relative z-10 text-center w-full mb-6">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-indigo-500/10 text-indigo-500 mb-3 border border-indigo-500/20 shadow-inner">
                  <span className="material-symbols-outlined text-[24px]">design_services</span>
                </div>
                <h3 className="text-xl font-bold text-on-surface dark:text-white mb-1">Services</h3>
                <p className="text-zinc-500 dark:text-zinc-400 text-xs font-medium">Services offered</p>
                <div className="mt-4 flex items-baseline justify-center gap-1.5">
                  <span className="text-4xl font-black text-on-surface dark:text-white tracking-tighter">{usage.services}</span>
                  <span className="text-zinc-400 font-bold text-base">/ {limits.maxServices > 0 ? limits.maxServices : '∞'}</span>
                </div>
              </div>

              <div className="relative z-10 w-28 h-28 flex items-center justify-center shrink-0">
                <svg className="w-full h-full transform -rotate-90 drop-shadow-[0_0_8px_rgba(99,102,241,0.3)]" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="8" fill="none" className="text-surface-container-high dark:text-zinc-800" />
                  <circle 
                    cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="8" fill="none" 
                    strokeLinecap="round"
                    className="text-indigo-500 transition-all duration-1000 ease-out"
                    strokeDasharray={`${2 * Math.PI * 40}`}
                    strokeDashoffset={`${2 * Math.PI * 40 * (1 - (serviceUsagePct / 100))}`}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center flex-col">
                  <span className="text-2xl font-black text-on-surface dark:text-white">
                    {Math.round(serviceUsagePct)}%
                  </span>
                </div>
              </div>
            </div>

            {/* Locations Usage */}
            <div className="bg-card dark:bg-zinc-900/60 border border-border dark:border-white/10 rounded-[2rem] p-6 flex flex-col items-center justify-between group overflow-hidden relative shadow-lg">
              <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full blur-3xl group-hover:bg-primary/10 transition-colors duration-700"></div>
              
              <div className="relative z-10 text-center w-full mb-6">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-500 mb-3 border border-amber-500/20 shadow-inner">
                  <span className="material-symbols-outlined text-[24px]">location_on</span>
                </div>
                <h3 className="text-xl font-bold text-on-surface dark:text-white mb-1">Locations</h3>
                <p className="text-zinc-500 dark:text-zinc-400 text-xs font-medium">Branches configured</p>
                <div className="mt-4 flex items-baseline justify-center gap-1.5">
                  <span className="text-4xl font-black text-on-surface dark:text-white tracking-tighter">{usage.locations}</span>
                  <span className="text-zinc-400 font-bold text-base">/ {limits.maxLocations > 0 ? limits.maxLocations : '∞'}</span>
                </div>
              </div>

              <div className="relative z-10 w-28 h-28 flex items-center justify-center shrink-0">
                <svg className="w-full h-full transform -rotate-90 drop-shadow-[0_0_8px_rgba(245,158,11,0.3)]" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="8" fill="none" className="text-surface-container-high dark:text-zinc-800" />
                  <circle 
                    cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="8" fill="none" 
                    strokeLinecap="round"
                    className="text-amber-500 transition-all duration-1000 ease-out"
                    strokeDasharray={`${2 * Math.PI * 40}`}
                    strokeDashoffset={`${2 * Math.PI * 40 * (1 - (locationUsagePct / 100))}`}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center flex-col">
                  <span className="text-2xl font-black text-on-surface dark:text-white">
                    {Math.round(locationUsagePct)}%
                  </span>
                </div>
              </div>
            </div>

            {/* Tokens Usage */}
            <div className="bg-card dark:bg-zinc-900/60 border border-border dark:border-white/10 rounded-[2rem] p-6 flex flex-col items-center justify-between group overflow-hidden relative shadow-lg">
              <div className="absolute top-0 right-0 w-48 h-48 bg-primary/5 rounded-full blur-3xl group-hover:bg-primary/10 transition-colors duration-700"></div>
              
              <div className="relative z-10 text-center w-full mb-6">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-500 mb-3 border border-emerald-500/20 shadow-inner">
                  <span className="material-symbols-outlined text-[24px]">confirmation_number</span>
                </div>
                <h3 className="text-xl font-bold text-on-surface dark:text-white mb-1">Tickets</h3>
                <p className="text-zinc-500 dark:text-zinc-400 text-xs font-medium">Daily Ticket Allowance</p>
                <div className="mt-4 flex items-baseline justify-center gap-1.5">
                  <span className="text-4xl font-black text-on-surface dark:text-white tracking-tighter">{usage.tokensToday}</span>
                  <span className="text-zinc-400 font-bold text-base">/ {limits.maxTokens > 0 ? limits.maxTokens.toLocaleString() : '∞'}</span>
                </div>
                <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-2 font-medium">
                  Resets midnight • {usage.tokensThisMonth.toLocaleString()} this month
                </p>
              </div>

              <div className="relative z-10 w-28 h-28 flex items-center justify-center shrink-0">
                <svg className="w-full h-full transform -rotate-90 drop-shadow-[0_0_8px_rgba(16,185,129,0.3)]" viewBox="0 0 100 100">
                  <circle cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="8" fill="none" className="text-surface-container-high dark:text-zinc-800" />
                  <circle 
                    cx="50" cy="50" r="40" stroke="currentColor" strokeWidth="8" fill="none" 
                    strokeLinecap="round"
                    className="text-emerald-500 transition-all duration-1000 ease-out"
                    strokeDasharray={`${2 * Math.PI * 40}`}
                    strokeDashoffset={`${2 * Math.PI * 40 * (1 - (tokenUsagePct / 100))}`}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center flex-col">
                  <span className="text-2xl font-black text-on-surface dark:text-white">
                    {Math.round(tokenUsagePct)}%
                  </span>
                </div>
              </div>
            </div>

          </div>

          {/* Upgrade & Payment Info Row */}
          <div id="upgrade-section" className="grid grid-cols-1 lg:grid-cols-3 gap-8 mt-4">
            
            {isEnterpriseTier ? (
              <div className="lg:col-span-2 bg-gradient-to-br from-emerald-950/80 via-zinc-900/90 to-black border border-emerald-500/30 rounded-[2.5rem] p-10 flex flex-col md:flex-row items-center justify-between gap-10 relative overflow-hidden group shadow-2xl">
                <div className="absolute top-0 left-0 w-full h-full bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-5"></div>
                <div className="absolute -top-24 -right-24 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none"></div>
                
                <div className="relative z-10 flex-1 text-center md:text-left">
                  <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-emerald-500/15 text-emerald-400 text-xs font-bold uppercase tracking-widest mb-4 border border-emerald-500/30 backdrop-blur-md shadow-lg">
                    <Crown className="w-3.5 h-3.5 text-amber-400" /> Enterprise Fleet Operations
                  </div>
                  <h3 className="text-3xl font-black text-white mb-3 tracking-tight">
                    Enterprise Tier Active
                  </h3>
                  <p className="text-zinc-300 text-base font-medium leading-relaxed max-w-md mx-auto md:mx-0">
                    Your workspace is equipped with unlimited queues, unlimited automated WhatsApp notifications and 2-way client chat, custom branding, and dedicated priority support.
                  </p>
                </div>

                <div className="relative z-10 shrink-0 w-full md:w-auto">
                  <button 
                    onClick={() => setShowEnterpriseModal(true)} 
                    className="w-full md:w-auto px-8 h-14 bg-white hover:bg-emerald-50 text-zinc-950 rounded-2xl font-bold transition-all shadow-xl shadow-white/10 flex items-center justify-center gap-3 text-base hover:-translate-y-0.5 active:translate-y-0"
                  >
                    <Sparkles className="w-5 h-5 text-emerald-600" /> Dedicated Concierge
                  </button>
                </div>
              </div>
            ) : (
              <div className="lg:col-span-2 bg-gradient-to-br from-indigo-950/80 to-purple-950/60 border border-indigo-500/30 rounded-[2.5rem] p-10 flex flex-col md:flex-row items-center justify-between gap-10 relative overflow-hidden group shadow-2xl">
                <div className="absolute top-0 left-0 w-full h-full bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-5"></div>
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[120%] h-[120%] bg-[conic-gradient(from_0deg_at_50%_50%,rgba(99,102,241,0.1)_0deg,rgba(168,85,247,0.1)_180deg,rgba(99,102,241,0.1)_360deg)] animate-[spin_10s_linear_infinite] pointer-events-none"></div>
                
                <div className="relative z-10 flex-1 text-center md:text-left">
                  <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 text-white text-xs font-bold uppercase tracking-widest mb-4 border border-white/20 backdrop-blur-md shadow-lg">
                    <Zap className="w-3.5 h-3.5 text-amber-400" /> Ready to scale?
                  </div>
                  <h3 className="text-3xl font-black text-white mb-3 tracking-tight">
                    {currentSub?.plan?.name?.toLowerCase().includes('standard') ? 'Upgrade to Premium' : 'Need more power?'}
                  </h3>
                  <p className="text-indigo-100/80 text-base font-medium leading-relaxed max-w-md mx-auto md:mx-0">
                    Unlock unlimited queues, advanced analytics, custom white-labeling, and dedicated support for your growing business.
                  </p>
                </div>

                <div className="relative z-10 shrink-0 w-full md:w-auto">
                  <button onClick={() => setIsPlanModalOpen(true)} 
                    className="w-full md:w-auto px-8 h-14 bg-white hover:bg-indigo-50 text-indigo-900 rounded-2xl font-bold transition-all shadow-xl shadow-white/10 flex items-center justify-center gap-3 text-base hover:-translate-y-0.5 active:translate-y-0"
                  >
                    View Upgrade Options <ArrowRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            )}

            <div className="bg-card dark:bg-zinc-900/60 border border-border dark:border-white/10 rounded-[2.5rem] p-10 flex flex-col shadow-lg">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-xl bg-surface-container-high dark:bg-white/10 flex items-center justify-center">
                  <CreditCard className="w-5 h-5 text-on-surface dark:text-white" />
                </div>
                <h3 className="text-xl font-bold text-on-surface dark:text-white tracking-tight">Payment Method</h3>
              </div>
              
              <p className="text-zinc-500 dark:text-zinc-400 text-sm font-medium leading-relaxed mb-8">
                {isComplimentary 
                  ? 'Your workspace is sponsored under a direct complimentary enterprise license. No recurring billing mandate is attached.'
                  : 'Your subscription payments are securely processed via Ozow Instant EFT.'}
              </p>
              
              <div className="mt-auto">
                <div className="flex items-center gap-4 p-5 rounded-2xl bg-surface-container-low dark:bg-white/5 border border-border dark:border-white/10 mb-6 group hover:bg-surface-container transition-colors cursor-default">
                  <div className="w-12 h-12 rounded-xl bg-white dark:bg-zinc-800 flex items-center justify-center shrink-0 border border-border dark:border-white/5 shadow-sm">
                    {isComplimentary ? (
                      <Shield className="w-6 h-6 text-emerald-500" />
                    ) : (
                      <span className="material-symbols-outlined text-emerald-500 text-[24px]">account_balance</span>
                    )}
                  </div>
                  <div>
                    <p className="text-base font-bold text-on-surface dark:text-white">
                      {isComplimentary ? 'Direct License' : 'Instant EFT'}
                    </p>
                    <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      {isComplimentary ? 'Managed by Organization Admin' : 'Supported by all SA banks'}
                    </p>
                  </div>
                </div>

                <button 
                  onClick={() => setShowHistoryModal(true)}
                  className="text-sm font-bold text-primary dark:text-indigo-400 hover:text-primary-fixed dark:hover:text-indigo-300 transition-colors flex items-center gap-2 group w-full justify-center bg-surface-container-low dark:bg-white/5 hover:bg-surface-container dark:hover:bg-white/10 py-3 rounded-xl"
                >
                  View Billing History 
                  <ArrowRight className="w-4 h-4 transform group-hover:translate-x-1 transition-transform" />
                </button>
              </div>
            </div>

          </div>

        </div>
      ) : (
        <div>
          {/* PRE-PURCHASE VIEW: Pricing Grid (Trial / Expired / New users) */}
          {/* ── Eligible for Free Trial Banner ── */}
          {!trialPermanentlyUsed && !isExpired && !isTrialActive && !isPaid && (
            (() => {
              const trialPlan = (plans as any[]).find(p => p.price === 0 || p.type === 'TRIAL' || (p.name as string).toLowerCase().includes('trial'));
              if (!trialPlan) return null;
              return (
                <div className="bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-indigo-500/5 border border-indigo-500/30 rounded-2xl p-6 mb-8 flex flex-col md:flex-row items-center justify-between gap-6 shadow-sm">
                  <div className="flex items-start gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0 border border-indigo-500/20">
                      <Zap className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="font-bold text-lg text-on-surface dark:text-white">Start 14-Day Free Trial</h3>
                        <span className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold px-2 py-0.5 rounded-full border border-emerald-500/20 uppercase tracking-wider">No Card Required</span>
                      </div>
                      <p className="text-sm text-on-surface-variant dark:text-zinc-400 max-w-xl leading-relaxed">
                        Explore all Qmova capabilities with full access for 14 days, including multi-channel queues, audio calls, visitor tracking, and analytics.
                      </p>
                    </div>
                  </div>
                  <Button 
                    size="lg" 
                    onClick={() => trialMutation.mutate({ planId: trialPlan.id })}
                    disabled={trialMutation.isPending}
                    className="px-6 h-11 shrink-0 font-bold bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-500/20 flex items-center gap-2"
                  >
                    {trialMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    Activate Free Trial
                  </Button>
                </div>
              );
            })()
          )}

          {/* ── Current Plan Banner (Trial, Expired, Past Due, Pending) ── */}
          {(isTrial || isExpired || isPastDue || isPendingPayment) && currentSub && (
            <div className={`rounded-2xl p-5 mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4 border relative overflow-hidden ${
              isExpired
                ? 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-900/60 shadow-sm'
                : isPastDue
                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900'
                : isPendingPayment
                ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-900'
                : 'bg-primary/5 dark:bg-primary/10 border-primary/20 dark:border-primary/30'
            }`}>
              <div className="flex items-start md:items-center gap-4">
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
                  isExpired 
                    ? 'bg-rose-500/10 dark:bg-rose-500/20 border-rose-500/30 text-rose-600 dark:text-rose-400' 
                    : isPastDue 
                    ? 'bg-amber-100 dark:bg-amber-900 text-amber-600 dark:text-amber-400 border-amber-300' 
                    : isPendingPayment 
                    ? 'bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-400 border-blue-300' 
                    : 'bg-primary/10 dark:bg-primary/20 text-primary border-primary/20'
                }`}>
                  <span className="material-symbols-outlined text-[22px]">
                    {isExpired ? 'lock_clock' : isPastDue ? 'credit_card_off' : isPendingPayment ? 'pending' : 'hourglass_empty'}
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-2.5">
                    <p className="font-bold text-base text-on-surface dark:text-white">
                      {currentSub?.plan?.name || 'Starter Plan'}
                    </p>
                    <span className={`text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${
                      isExpired 
                        ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30' 
                        : isPastDue 
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30' 
                        : isPendingPayment 
                        ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30' 
                        : 'bg-primary/15 text-primary border-primary/30'
                    }`}>
                      {isExpired ? 'Plan Expired' : isPastDue ? 'Grace Period Active' : isPendingPayment ? 'Payment Processing' : `${trialDaysLeft} days left`}
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant dark:text-zinc-400 mt-1 max-w-2xl leading-relaxed">
                    {isTrialActive 
                      ? `Trial active since ${formatBillingDate(currentSub?.trialStartDate)}${currentSub?.trialEndDate ? ` · Ends ${formatBillingDate(currentSub?.trialEndDate)}` : ''}` 
                      : isExpired 
                      ? `Access expired on ${formatBillingDate(currentSub?.trialEndDate || currentSub?.endedAt)}. Live queues and visitor admissions are currently paused in read-only mode. Select an active plan below to resume operations immediately.` 
                      : isPastDue 
                      ? 'Your payment failed. Please update your payment method to restore access.' 
                      : isPendingPayment 
                      ? 'Please wait while we verify your payment.' 
                      : 'Action required on your subscription.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {isTrialActive && (
                  <button
                    onClick={() => setCancelConfirmModal({
                      isOpen: true,
                      immediate: true,
                      title: 'Cancel Trial',
                      description: 'Are you sure you want to cancel your trial? You will immediately lose access to live queuing operations.',
                      confirmText: 'Cancel Trial',
                    })}
                    className="text-xs font-semibold text-on-surface-variant dark:text-outline border border-border dark:border-dark-border px-4 h-9 rounded-lg hover:bg-surface-container-low dark:hover:bg-white/5 transition-colors shrink-0"
                  >
                    Cancel Trial
                  </button>
                )}
                {isExpired && (
                  <Button 
                    onClick={() => setIsPlanModalOpen(true)}
                    className="h-10 px-5 text-xs font-bold bg-primary hover:bg-primary/90 text-white shadow-md shadow-primary/20 shrink-0"
                  >
                    Choose a Paid Plan
                  </Button>
                )}
              </div>
            </div>
          )}

          <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-2xl p-6 mb-8 flex items-start gap-4 shadow-sm relative overflow-hidden">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0 text-primary">
              <span className="material-symbols-outlined">info</span>
            </div>
            <div>
              <h3 className="font-headline-sm text-headline-sm text-on-surface dark:text-white mb-1 tracking-tight font-semibold">
                {isTrial ? 'Your trial is active' : 
                 isPastDue ? 'Subscription Past Due' : 
                 isPendingPayment ? 'Payment Pending' :
                 isExpired ? 'Your subscription has expired' : 
                 'Choose a Plan'}
              </h3>
              <p className="font-body-sm text-body-sm text-on-surface-variant dark:text-outline">
                {isPastDue || isPendingPayment ? 'Please resolve your payment issue or select a plan to continue uninterrupted.' :
                 'Please select a plan below to continue using all premium features uninterrupted. Secure payments are processed via Ozow.'}
              </p>
            </div>
          </div>

          <div className="flex justify-center mb-10 mt-6">
            <Button size="lg" onClick={() => setIsPlanModalOpen(true)} className="px-8 text-base">
              View All Plans
            </Button>
          </div>

          {/* Enterprise Tier Section */}
          <div className="mt-8 bg-[#1f1d2b] rounded-3xl border border-[#3b384f] p-8 md:p-10 flex flex-col md:flex-row items-center justify-between relative text-white gap-8 overflow-hidden shadow-sm">
            <div className="absolute -top-24 -right-24 w-64 h-64 bg-primary/20 rounded-full blur-3xl"></div>
            <div className="absolute -bottom-24 -left-24 w-64 h-64 bg-[#10b981]/10 rounded-full blur-3xl"></div>

            <div className="flex-1 relative z-10">
              <div className="flex items-center gap-3 mb-3">
                <span className="material-symbols-outlined text-primary text-[28px]" style={{ fontVariationSettings: "'FILL' 1" }}>domain</span>
                <h3 className="font-headline-lg text-headline-lg text-white tracking-tight font-semibold">Enterprise</h3>
                <span className="bg-white/10 text-white font-label-caps text-label-caps px-2 py-1 rounded-full uppercase tracking-wider ml-2 border border-white/20">Custom Setup</span>
              </div>
              <p className="text-gray-300 font-body-md text-body-md max-w-xl mb-6">
                Tailored infrastructure, SLA guarantees, dedicated support, and custom integrations for large organizations with high-volume requirements.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6 max-w-2xl">
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-[#10b981] text-[20px]">check_circle</span>
                  <span className="font-body-sm text-body-sm text-white font-medium">Unlimited Queues & Locations</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-[#10b981] text-[20px]">check_circle</span>
                  <span className="font-body-sm text-body-sm text-white font-medium">White-labeling & Branding</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-[#10b981] text-[20px]">check_circle</span>
                  <span className="font-body-sm text-body-sm text-white font-medium">Dedicated Account Manager</span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="material-symbols-outlined text-[#10b981] text-[20px]">check_circle</span>
                  <span className="font-body-sm text-body-sm text-white font-medium">Custom API & HIS Integrations</span>
                </div>
              </div>
            </div>

            <div className="w-full md:w-auto shrink-0 relative z-10 flex flex-col md:items-end items-center mt-6 md:mt-0 pt-6 md:pt-0 border-t md:border-t-0 md:border-l border-white/10 md:pl-10">
              <div className="mb-6 text-center md:text-right">
                <span className="font-headline-lg text-headline-lg text-white block">Custom</span>
                <span className="font-body-sm text-body-sm text-gray-400 mt-1 block">pricing for your needs</span>
              </div>
              <button
                onClick={() => setShowEnterpriseModal(true)}
                className="w-full md:w-auto px-8 h-[44px] rounded-lg font-body-md font-semibold flex items-center justify-center gap-2 transition-all bg-white hover:bg-gray-100 text-black shadow-sm"
              >
                Contact Sales <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </button>
            </div>
          </div>

          {!isPaid && <div className="mt-12 text-center p-8 bg-surface-container-lowest border border-border dark:border-dark-border rounded-2xl">
            <h3 className="font-headline-sm text-headline-sm text-primary mb-2 tracking-tight font-bold">Secure Payments with Ozow</h3>
            <p className="font-body-sm text-body-sm text-zinc-700 dark:text-zinc-300 max-w-lg mx-auto font-medium">
              We use Ozow to securely process Instant EFT payments directly from your bank account. Supported banks include Capitec, FNB, Standard Bank, Absa, Nedbank, Investec, TymeBank, African Bank, and Discovery Bank.
            </p>
          </div>}
        </div>
      )}


      {/* Checkout Modal */}
      {checkoutPlan && (
        <div className="fixed inset-0 bg-zinc-950/40 dark:bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-[24px] shadow-2xl w-full max-w-md overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="p-8 pb-6 border-b border-border dark:border-dark-border relative">
              <div className="absolute top-0 left-0 w-full h-1 bg-primary"></div>
              <button onClick={() => setCheckoutPlan(null)} className="absolute top-6 right-6 text-on-surface-variant hover:text-on-surface transition-colors">
                <span className="material-symbols-outlined">close</span>
              </button>
              <h2 className="font-headline-md text-headline-md text-on-surface dark:text-white tracking-tight font-semibold mb-2">Complete Purchase</h2>
              <p className="font-body-sm text-body-sm text-on-surface-variant dark:text-outline">You are upgrading to the <span className="font-bold text-on-surface dark:text-white">{checkoutPlan.name}</span>.</p>
            </div>

            <div className="p-8 bg-surface-container-lowest dark:bg-black/20">
              <div className="flex justify-between items-center mb-6">
                <span className="font-body-md text-on-surface-variant dark:text-outline">Billed {billingInterval}</span>
                <div className="text-right">
                  {(() => {
                    const isStripe = checkoutProvider === 'STRIPE';
                    if (isStripe) {
                      const tierPrices: Record<string, { monthly: number; yearly: number }> = {
                        basic: { monthly: 49, yearly: 490 },
                        growth: { monthly: 99, yearly: 990 },
                        plus: { monthly: 149, yearly: 1490 },
                        premium: { monthly: 149, yearly: 1490 },
                        enterprise: { monthly: 499, yearly: 4990 },
                      };
                      const key = (checkoutPlan.name || 'basic').toLowerCase().trim();
                      const tier = tierPrices[key] || (key.includes('enterprise') ? tierPrices.enterprise : tierPrices.basic);
                      const displayAmt = billingInterval === 'yearly' ? tier.yearly : tier.monthly;
                      return (
                        <>
                          <span className="font-data-mono-lg text-3xl text-on-surface dark:text-white font-bold">
                            ${displayAmt.toLocaleString('en-US')}
                          </span>
                          <span className="font-body-sm text-on-surface-variant ml-1">/{billingInterval === 'yearly' ? 'yr' : 'mo'}</span>
                        </>
                      );
                    }

                    const rawPrice = checkoutPlan.price >= 1000 ? Math.round(checkoutPlan.price / 100) : checkoutPlan.price;
                    const rawAnnual = checkoutPlan.annualPrice && checkoutPlan.annualPrice >= 1000 ? Math.round(checkoutPlan.annualPrice / 100) : (checkoutPlan.annualPrice || 0);
                    const displayAmt = billingInterval === 'yearly' && rawAnnual > 0
                      ? rawAnnual
                      : billingInterval === 'yearly'
                        ? Math.floor(rawPrice * 12 * (1 - (checkoutPlan.annualDiscountPercent || 10) / 100))
                        : rawPrice;
                    return (
                      <>
                        <span className="font-data-mono-lg text-3xl text-on-surface dark:text-white font-bold">
                          R{displayAmt.toLocaleString('en-ZA')}
                        </span>
                        <span className="font-body-sm text-on-surface-variant ml-1">/{billingInterval === 'yearly' ? 'yr' : 'mo'}</span>
                      </>
                    );
                  })()}
                </div>
              </div>

              <div className="space-y-3 mb-8">
                <div className="flex items-center gap-3 text-on-surface dark:text-white font-body-sm font-medium">
                  <CheckCircle2 className="w-4 h-4 text-primary" /> {checkoutPlan.limits?.maxServices || 1} Services & {(checkoutPlan.limits?.dailyTicketCap || checkoutPlan.limits?.maxTokens || 1000).toLocaleString()} Tickets/day
                </div>
                {checkoutPlan.features?.whatsappNotifications && (
                  <div className="flex items-center gap-3 text-on-surface dark:text-white font-body-sm font-medium">
                    <CheckCircle2 className="w-4 h-4 text-primary" /> WhatsApp Integration
                  </div>
                )}
                {checkoutPlan.features?.customBranding && (
                  <div className="flex items-center gap-3 text-on-surface dark:text-white font-body-sm font-medium">
                    <CheckCircle2 className="w-4 h-4 text-primary" /> Custom White-labeling
                  </div>
                )}
              </div>

              <button
                onClick={confirmCheckout}
                disabled={subscribeMutation.isPending || trialMutation.isPending || !!paymentData}
                className="w-full h-[48px] bg-primary hover:bg-primary-container text-white rounded-xl font-body-lg font-semibold transition-all shadow-md hover:shadow-lg flex items-center justify-center gap-2 disabled:opacity-50 relative overflow-hidden group"
              >
                {(subscribeMutation.isPending || trialMutation.isPending || !!paymentData) && <div className="absolute inset-0 bg-black/10"></div>}
                {subscribeMutation.isPending || trialMutation.isPending || !!paymentData ? (
                  <Loader2 strokeWidth={1.5} className="w-5 h-5 animate-spin relative z-10" />
                ) : (
                  <span className="material-symbols-outlined text-[20px] relative z-10">lock</span>
                )}
                <span className="relative z-10">
                  {paymentData
                    ? 'Redirecting to Secure Payment...'
                    : checkoutPlan?.price === 0
                      ? 'Activate Plan'
                      : checkoutProvider === 'STRIPE'
                        ? 'Confirm & Subscribe via Stripe (Auto-Renewing)'
                        : 'Confirm & Pay with Ozow (Instant EFT)'}
                </span>
              </button>
              <p className="text-center font-body-sm text-[11px] text-on-surface-variant dark:text-outline mt-4 font-medium flex items-center justify-center gap-1">
                <span className="material-symbols-outlined text-[14px]">shield</span>{' '}
                {checkoutProvider === 'STRIPE'
                  ? 'Automated Recurring Auto-Billing by Stripe • Cancel Anytime'
                  : 'Secure Instant EFT by Ozow (South Africa)'}
              </p>

              {/* Hidden auto-submit form for Ozow */}
              {paymentData && (
                <form ref={paymentFormRef} action={paymentData.url || paymentData.checkoutUrl || paymentData.paymentUrl || 'https://pay.ozow.com/'} method="POST" target="_self" className="hidden">
                  {ozowFields.map(field => (
                    <input key={field} type="hidden" name={field.charAt(0).toUpperCase() + field.slice(1)} value={String(paymentData[field] ?? '')} />
                  ))}
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Enterprise Contact Modal */}
      {showEnterpriseModal && (
        <div className="fixed inset-0 bg-zinc-950/40 dark:bg-black/80 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
          <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-[24px] shadow-lg w-full max-w-lg p-8 relative overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <h2 className="font-headline-md text-headline-md text-on-surface dark:text-white mb-2 tracking-tight font-semibold">Contact Sales</h2>
            <p className="font-body-sm text-body-sm text-on-surface-variant dark:text-outline mb-6">Tell us about your organization's needs, and our enterprise team will reach out to tailor a solution.</p>

            <form onSubmit={(e) => { e.preventDefault(); enterpriseMutation.mutate(enterpriseForm); }} className="space-y-5">
              <div>
                <label className="block font-label-caps text-label-caps text-on-surface-variant dark:text-outline mb-2 uppercase tracking-wide">Your Name *</label>
                <input required type="text" value={enterpriseForm.name} onChange={(e) => setEnterpriseForm({ ...enterpriseForm, name: e.target.value })} className="w-full h-[44px] bg-white dark:bg-zinc-900 border border-border dark:border-dark-border rounded-lg px-4 font-body-md text-body-md focus:ring-1 focus:ring-primary focus:border-primary outline-none text-on-surface dark:text-white" />
              </div>
              <div>
                <label className="block font-label-caps text-label-caps text-on-surface-variant dark:text-outline mb-2 uppercase tracking-wide">Company Name *</label>
                <input required type="text" value={enterpriseForm.companyName} onChange={(e) => setEnterpriseForm({ ...enterpriseForm, companyName: e.target.value })} className="w-full h-[44px] bg-white dark:bg-zinc-900 border border-border dark:border-dark-border rounded-lg px-4 font-body-md text-body-md focus:ring-1 focus:ring-primary focus:border-primary outline-none text-on-surface dark:text-white" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-label-caps text-label-caps text-on-surface-variant dark:text-outline mb-2 uppercase tracking-wide">Email Address *</label>
                  <input required type="email" value={enterpriseForm.email} onChange={(e) => setEnterpriseForm({ ...enterpriseForm, email: e.target.value })} className="w-full h-[44px] bg-white dark:bg-zinc-900 border border-border dark:border-dark-border rounded-lg px-4 font-body-md text-body-md focus:ring-1 focus:ring-primary focus:border-primary outline-none text-on-surface dark:text-white" />
                </div>
                <div>
                  <label className="block font-label-caps text-label-caps text-on-surface-variant dark:text-outline mb-2 uppercase tracking-wide">Phone Number</label>
                  <input type="tel" value={enterpriseForm.phone} onChange={(e) => setEnterpriseForm({ ...enterpriseForm, phone: e.target.value })} className="w-full h-[44px] bg-white dark:bg-zinc-900 border border-border dark:border-dark-border rounded-lg px-4 font-body-md text-body-md focus:ring-1 focus:ring-primary focus:border-primary outline-none text-on-surface dark:text-white" />
                </div>
              </div>
              <div>
                <label className="block font-label-caps text-label-caps text-on-surface-variant dark:text-outline mb-2 uppercase tracking-wide">How can we help? *</label>
                <textarea required rows={4} value={enterpriseForm.message} onChange={(e) => setEnterpriseForm({ ...enterpriseForm, message: e.target.value })} className="w-full bg-white dark:bg-zinc-900 border border-border dark:border-dark-border rounded-lg p-4 font-body-md text-body-md focus:ring-1 focus:ring-primary focus:border-primary outline-none text-on-surface dark:text-white resize-none min-h-[100px]" placeholder="Tell us about your setup..."></textarea>
              </div>
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-border dark:border-dark-border">
                <button type="button" onClick={() => setShowEnterpriseModal(false)} className="px-5 h-[44px] border border-border dark:border-dark-border bg-white dark:bg-transparent hover:bg-surface-container-low dark:hover:bg-white/5 text-on-surface dark:text-white rounded-lg font-body-md font-semibold transition-colors">Cancel</button>
                <button type="submit" disabled={enterpriseMutation.isPending} className="px-6 h-[44px] bg-primary hover:bg-primary-container text-white rounded-lg font-body-md font-semibold transition-colors flex items-center gap-2 disabled:opacity-50 shadow-sm">
                  {enterpriseMutation.isPending ? <Loader2 strokeWidth={1.5} className="w-4 h-4 animate-spin" /> : <span className="material-symbols-outlined text-[18px]">send</span>}
                  Submit Inquiry
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Billing & Invoicing History Modal */}
      {showHistoryModal && (() => {
        const rawTransactions = workspaceBilling?.transactions?.transactions || [];
        const settledInvoices = rawTransactions.filter((tx: any) =>
          ['COMPLETE', 'SUCCESS', 'SUCCEEDED', 'PAID'].includes((tx.status || '').toUpperCase())
        );
        const displayList = historyTab === 'invoices' ? settledInvoices : rawTransactions;

        return (
          <div className="fixed inset-0 bg-zinc-950/60 dark:bg-black/80 backdrop-blur-md z-[100] flex items-center justify-center p-4 animate-in fade-in duration-200" onClick={() => setShowHistoryModal(false)}>
            <div className="bg-white dark:bg-zinc-900 border border-border dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[85vh]" onClick={(e) => e.stopPropagation()}>
              <div className="px-8 py-6 border-b border-border dark:border-white/10 flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2.5">
                    <CreditCard className="w-5 h-5 text-primary" /> Billing & Invoicing History
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">Receipts and automated settlement records for this workspace</p>
                </div>
                <button onClick={() => setShowHistoryModal(false)} className="p-2 text-zinc-400 hover:text-white hover:bg-white/5 rounded-full transition-colors">
                  <span className="material-symbols-outlined text-[20px]">close</span>
                </button>
              </div>

              {/* Sub-tabs */}
              <div className="flex border-b border-border dark:border-white/10 px-8 pt-2 bg-gray-50/50 dark:bg-white/[0.02]">
                <button
                  type="button"
                  onClick={() => setHistoryTab('invoices')}
                  className={`pb-3 px-4 font-semibold text-xs transition-colors flex items-center gap-2 border-b-2 ${
                    historyTab === 'invoices'
                      ? 'border-primary text-primary'
                      : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" /> Tax Invoices & Receipts
                  <span className={`text-[10px] px-2 py-0.2 rounded-full font-bold ${
                    historyTab === 'invoices' ? 'bg-primary/10 text-primary' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'
                  }`}>
                    {settledInvoices.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryTab('all')}
                  className={`pb-3 px-4 font-semibold text-xs transition-colors flex items-center gap-2 border-b-2 ${
                    historyTab === 'all'
                      ? 'border-primary text-primary'
                      : 'border-transparent text-zinc-500 hover:text-zinc-800 dark:hover:text-white'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" /> All Activity
                  <span className={`text-[10px] px-2 py-0.2 rounded-full font-bold ${
                    historyTab === 'all' ? 'bg-primary/10 text-primary' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'
                  }`}>
                    {rawTransactions.length}
                  </span>
                </button>
              </div>

              <div className="p-8 overflow-y-auto flex-1">
                {isWorkspaceBillingLoading ? (
                  <div className="flex items-center justify-center py-12 text-zinc-400 gap-3">
                    <Loader2 className="w-5 h-5 animate-spin" /> Loading records...
                  </div>
                ) : displayList.length === 0 ? (
                  <div className="text-center py-12">
                    <div className="w-14 h-14 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4 border border-primary/20 shadow-inner">
                      <Shield className="w-7 h-7" />
                    </div>
                    <h3 className="text-base font-bold text-gray-900 dark:text-white mb-1">
                      {historyTab === 'invoices'
                        ? (isComplimentary ? 'Complimentary Enterprise Allocation' : 'No Settled Invoices Yet')
                        : 'No Billing Activity Found'}
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-sm mx-auto leading-relaxed">
                      {historyTab === 'invoices'
                        ? (isComplimentary
                            ? 'Your workspace is active under an enterprise-sponsored plan. No direct billing charges have been levied.'
                            : 'Official tax invoices are automatically generated as soon as a payment successfully settles.')
                        : 'No checkout sessions or subscription transactions recorded for this workspace.'}
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100 dark:divide-white/5 border border-border dark:border-white/10 rounded-2xl overflow-hidden">
                    {displayList.map((tx: any) => {
                      const isSettled = ['COMPLETE', 'SUCCESS', 'SUCCEEDED', 'PAID'].includes((tx.status || '').toUpperCase());
                      const isPending = (tx.status || '').toUpperCase() === 'PENDING';
                      const isCancelled = ['CANCELLED', 'EXPIRED'].includes((tx.status || '').toUpperCase());

                      return (
                        <div key={tx.id} className="p-4 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-white/5 transition-colors gap-4">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs font-semibold text-gray-900 dark:text-white truncate max-w-[200px] sm:max-w-none">
                                {tx.transactionRef || tx.id.slice(0, 8)}
                              </span>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                                isSettled ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' :
                                isPending ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20' :
                                isCancelled ? 'bg-zinc-500/10 text-zinc-400 border border-zinc-500/20' :
                                'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                              }`}>
                                {tx.status}
                              </span>
                            </div>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              {tx.createdAt ? new Date(tx.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-'}
                            </p>
                          </div>
                          
                          <div className="text-right flex items-center gap-4 flex-shrink-0">
                            <div>
                              <div className="font-bold text-gray-900 dark:text-white">
                                {formatTxAmount(tx.amount || 0, tx.currency)}
                              </div>
                              <div className="text-[11px] text-zinc-400">Instant EFT</div>
                            </div>

                            {isPending && (
                              <button
                                type="button"
                                disabled={cancelTxMutation.isPending}
                                onClick={() => cancelTxMutation.mutate(tx.transactionRef)}
                                className="px-3 py-1.5 text-xs font-medium bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 rounded-lg transition-colors border border-zinc-200 dark:border-zinc-700 flex items-center gap-1.5"
                                title="Cancel this pending checkout attempt"
                              >
                                {cancelTxMutation.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                                Cancel
                              </button>
                            )}

                            {isSettled && (
                              <button
                                type="button"
                                onClick={() => setSelectedReceiptTx(tx)}
                                className="px-3 py-1.5 text-xs font-medium bg-primary/10 hover:bg-primary/20 text-primary rounded-lg transition-colors border border-primary/20 flex items-center gap-1.5"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                Receipt
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="px-8 py-4 bg-gray-50 dark:bg-white/5 border-t border-border dark:border-white/10 flex justify-between items-center text-xs text-zinc-500 dark:text-zinc-400">
                <span>VAT registered · Instant settlement</span>
                <button onClick={() => setShowHistoryModal(false)} className="px-5 py-2 bg-gray-200 dark:bg-zinc-800 hover:bg-gray-300 dark:hover:bg-zinc-700 text-gray-900 dark:text-white rounded-xl font-bold transition-colors">
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Tax Invoice & Printable Receipt Modal */}
      {selectedReceiptTx && (() => {
        const rands = (selectedReceiptTx.amount >= 10000 ? selectedReceiptTx.amount / 100 : selectedReceiptTx.amount) || 0;
        const subtotal = rands / 1.15;
        const vat = rands - subtotal;
        const currency = selectedReceiptTx.currency || 'ZAR';

        return (
          <div className="fixed inset-0 bg-zinc-950/70 dark:bg-black/85 backdrop-blur-md z-[120] flex items-center justify-center p-4 animate-in fade-in duration-200" onClick={() => setSelectedReceiptTx(null)}>
            <div className="bg-white dark:bg-zinc-900 border border-border dark:border-white/10 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 duration-200 p-8 space-y-6" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between border-b border-border dark:border-white/10 pb-4">
                <div>
                  <h3 className="text-lg font-bold text-gray-900 dark:text-white">Tax Invoice & Settlement Receipt</h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Qmova Cloud Technologies (Pty) Ltd</p>
                </div>
                <button onClick={() => setSelectedReceiptTx(null)} className="p-2 text-zinc-400 hover:text-white hover:bg-white/5 rounded-full">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs text-zinc-600 dark:text-zinc-300">
                <div className="flex justify-between">
                  <span className="text-zinc-400">Invoice / Reference:</span>
                  <span className="font-mono font-semibold text-gray-900 dark:text-white">{selectedReceiptTx.transactionRef}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Settlement Date:</span>
                  <span>{new Date(selectedReceiptTx.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Payment Channel:</span>
                  <span>Instant EFT (Ozow Payment Gateway)</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-zinc-400">Settlement Status:</span>
                  <span className="text-emerald-500 font-bold uppercase">{selectedReceiptTx.status}</span>
                </div>
              </div>

              <div className="border border-border dark:border-white/10 rounded-xl p-4 bg-gray-50/50 dark:bg-white/[0.02] space-y-2 text-xs">
                <div className="flex justify-between font-semibold text-gray-900 dark:text-white">
                  <span>Enterprise Cloud Subscription</span>
                  <span>{formatTxAmount(selectedReceiptTx.amount, currency)}</span>
                </div>
                <div className="border-t border-border dark:border-white/10 pt-2 space-y-1.5 text-zinc-500 dark:text-zinc-400">
                  <div className="flex justify-between">
                    <span>Subtotal (Excl. VAT):</span>
                    <span>{currency} {subtotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>VAT (15%):</span>
                    <span>{currency} {vat.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm font-bold text-gray-900 dark:text-white pt-1 border-t border-dashed border-border dark:border-white/10">
                    <span>Total Settled:</span>
                    <span className="text-primary">{formatTxAmount(selectedReceiptTx.amount, currency)}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2.5 rounded-xl border border-border dark:border-white/10 font-semibold text-xs text-gray-900 dark:text-white hover:bg-gray-100 dark:hover:bg-white/5 transition-colors flex items-center gap-2"
                >
                  <Printer className="w-4 h-4" /> Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedReceiptTx(null)}
                  className="px-5 py-2.5 bg-primary hover:bg-primary/90 text-white font-semibold text-xs rounded-xl transition-colors"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}
