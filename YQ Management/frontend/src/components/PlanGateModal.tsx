import React, { useState, useEffect, useRef, useMemo } from 'react';
import { fetchApi } from '../lib/api';
import { toast } from 'sonner';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { resolvePlanTier } from '@yq/shared';
import {
  CheckCircle2,
  Zap,
  Shield,
  Star,
  Crown,
  ArrowRight,
  Sparkles,
  X,
  AlertTriangle,
  Settings,
  Globe,
  MapPin,
} from 'lucide-react';
import Link from 'next/link';
import { Badge, Button, Spinner, Tabs } from '@/components/ui';
import { cn } from '@/lib/utils';

interface PlanGateModalProps {
  mode?: 'no-plan' | 'expired';
}

function getTierIcon(name: string) {
  const n = name.toLowerCase();
  if (n.includes('enterprise')) return <Crown className="size-4 text-warning" />;
  if (n.includes('plus')) return <Shield className="size-4 text-primary" />;
  if (n.includes('growth') || n.includes('premium') || n.includes('pro'))
    return <Crown className="size-4 text-primary" />;
  if (n.includes('basic') || n.includes('standard')) return <Star className="size-4 text-success" />;
  return <Zap className="size-4 text-primary" />;
}

export function PlanGateModal({ mode = 'no-plan' }: PlanGateModalProps) {
  const queryClient = useQueryClient();
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'yearly'>('monthly');
  const [trialAgreed, setTrialAgreed] = useState(false);
  const [activatingTrialPlanId, setActivatingTrialPlanId] = useState<string | null>(null);
  const paymentFormRef = useRef<HTMLFormElement | null>(null);
  const [paymentData, setPaymentData] = useState<AnyFixMe>(null);
  const [showForcedTrial, setShowForcedTrial] = useState(false);
  const [region, setRegion] = useState<'ZA' | 'GLOBAL'>('ZA');
  const [userOverrodeRegion, setUserOverrodeRegion] = useState(false);

  const { data: geoData } = useQuery({
    queryKey: ['geo-detection'],
    queryFn: () => fetchApi('/payments/detect-geo'),
    staleTime: 1000 * 60 * 30,
  });

  useEffect(() => {
    if (geoData && !userOverrodeRegion) {
      if (geoData.isSouthAfrica === false || geoData.countryCode !== 'ZA') {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- existing sync of state from an external source; refactor tracked in the completion report
        setRegion('GLOBAL');
      } else {
        setRegion('ZA');
      }
    }
  }, [geoData, userOverrodeRegion]);

  const isZa = region === 'ZA';

  const ozowFields = useMemo<Array<string>>(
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

  const { data: plans = [], isLoading: plansLoading } = useQuery({
    queryKey: ['active-plans'],
    queryFn: () => fetchApi('/billing/plans?status=ACTIVE'),
  });

  const trialMutation = useMutation({
    mutationFn: (planId: string) =>
      fetchApi('/billing/subscriptions/trial', {
        method: 'POST',
        body: JSON.stringify({ planId }),
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['billing-subscription'] });
      await queryClient.invalidateQueries({ queryKey: ['current-subscription'] });
      toast.success('Free trial started! Welcome to Qmova.');
      setActivatingTrialPlanId(null);
    },
    onError: () => {
      toast.error('Failed to start trial. Please try again.');
      setActivatingTrialPlanId(null);
    },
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
      toast.error('Error generating payment link. Please try again.');
    },
  });

  useEffect(() => {
    if (paymentData) {
      const t = window.setTimeout(() => {
        try {
          paymentFormRef.current?.requestSubmit();
        } catch {
          try {
            paymentFormRef.current?.submit();
          } catch (e) {
            console.error(e);
          }
        }
      }, 100);
      return () => window.clearTimeout(t);
    }
  }, [paymentData]);

  const freePlan =
    mode === 'expired'
      ? null
      : (plans as AnyFixMe[]).find((p: AnyFixMe) => p.price === 0 || p.type === 'TRIAL');

  const paidPlans = (plans as AnyFixMe[]).filter((p: AnyFixMe) => {
    const isTrial = p.price === 0 || p.type === 'TRIAL' || p.id === freePlan?.id;
    return !isTrial;
  });

  const handleStartTrial = (planId: string) => {
    if (!trialAgreed) {
      toast.error('Please confirm you agree to start the 14-day free trial.');
      return;
    }
    setActivatingTrialPlanId(planId);
    trialMutation.mutate(planId);
  };

  const handlePurchase = (plan: AnyFixMe) => {
    subscribeMutation.mutate({
      planId: plan.id,
      billingInterval,
      provider: isZa ? 'OZOW' : 'STRIPE',
      countryCode: isZa ? 'ZA' : geoData?.countryCode || 'US',
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'expired' ? 'Subscription expired' : 'Choose your plan'}
      className="fixed inset-0 z-[999] flex items-center justify-center overflow-y-auto bg-zinc-950/65 p-4 backdrop-blur-sm dark:bg-black/85"
    >
      <div className="relative flex max-h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xl">
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-6 py-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge tone={mode === 'expired' ? 'danger' : 'info'} size="sm">
                <Sparkles className="size-3" />
                {mode === 'expired' ? 'Subscription Expired' : 'Choose Your Plan'}
              </Badge>
            </div>
            <h1 className="text-xl font-semibold tracking-tight text-on-surface">
              {mode === 'expired' ? 'Renew to Continue' : 'Get Started with Qmova'}
            </h1>
            <p className="max-w-xl text-xs text-on-surface-variant">
              {mode === 'expired'
                ? 'Your workspace access has ended. Select a plan below to restore full service desk and queuing operations.'
                : 'Start your 14-day free trial or pick a plan to unlock your workspace.'}
            </p>
          </div>

          {!showForcedTrial && (
            <button
              type="button"
              onClick={() => setShowForcedTrial(true)}
              aria-label="Close"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        {/* Content */}
        <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-5">
          {showForcedTrial ? (
            <div className="mx-auto flex max-w-md flex-col items-center py-8 text-center space-y-4">
              <div className="flex size-12 items-center justify-center rounded-xl border border-warning/30 bg-warning-soft text-warning">
                <AlertTriangle className="size-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-on-surface">
                  {mode === 'expired' ? 'Action Required' : 'Trial Will Start Automatically'}
                </h2>
                <p className="text-xs leading-relaxed text-on-surface-variant">
                  {mode === 'expired'
                    ? 'Your subscription or trial has expired. Select a plan to continue using your queues and service desk.'
                    : "If you don't pick a plan now, your 14-day free trial begins immediately. Workspace operations require an active plan or trial."}
                </p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  block
                  onClick={() => setShowForcedTrial(false)}
                >
                  Choose a Plan
                </Button>
                {mode === 'expired' ? (
                  <Link href="/dashboard/settings" className="w-full">
                    <Button type="button" variant="secondary" block>
                      Manage Settings
                    </Button>
                  </Link>
                ) : (
                  <Button
                    type="button"
                    block
                    loading={trialMutation.isPending}
                    onClick={() => {
                      setTrialAgreed(true);
                      if (freePlan) handleStartTrial(freePlan.id);
                    }}
                  >
                    Accept Trial
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
                <Tabs
                  variant="pills"
                  aria-label="Billing region"
                  value={region}
                  onChange={(val) => {
                    setRegion(val);
                    setUserOverrodeRegion(true);
                  }}
                  items={[
                    {
                      id: 'ZA',
                      label: 'South Africa (Ozow)',
                      icon: <MapPin className="size-3.5" />,
                    },
                    {
                      id: 'GLOBAL',
                      label: 'Global (Stripe)',
                      icon: <Globe className="size-3.5" />,
                    },
                  ]}
                />

                <Tabs
                  variant="pills"
                  aria-label="Billing interval"
                  value={billingInterval}
                  onChange={setBillingInterval}
                  items={[
                    { id: 'monthly', label: 'Monthly' },
                    {
                      id: 'yearly',
                      label: 'Annually',
                      badge: (
                        <Badge tone="success" size="sm">
                          Save 10%
                        </Badge>
                      ),
                    },
                  ]}
                />
              </div>

              {plansLoading ? (
                <div className="flex justify-center py-12">
                  <Spinner />
                </div>
              ) : (
                <div
                  className={cn(
                    'grid grid-cols-1 gap-4 md:grid-cols-2',
                    (freePlan ? 1 : 0) + paidPlans.length === 1
                      ? 'mx-auto max-w-sm'
                      : (freePlan ? 1 : 0) + paidPlans.length === 2
                        ? 'mx-auto max-w-2xl'
                        : (freePlan ? 1 : 0) + paidPlans.length === 4
                          ? 'lg:grid-cols-4'
                          : 'lg:grid-cols-3',
                  )}
                >
                  {freePlan && (
                    <div className="flex flex-col justify-between rounded-xl border border-border bg-surface-container-low/40 p-5">
                      <div className="space-y-4">
                        <div className="flex items-center gap-2.5">
                          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card">
                            {getTierIcon(freePlan.name)}
                          </div>
                          <div>
                            <h3 className="text-sm font-semibold text-on-surface">{freePlan.name}</h3>
                            <p className="text-xs text-on-surface-variant">14-day free trial</p>
                          </div>
                        </div>

                        <div>
                          <div className="text-2xl font-semibold tracking-tight text-on-surface">
                            Free
                          </div>
                          <p className="mt-0.5 text-xs text-on-surface-variant">
                            No credit card required
                          </p>
                        </div>

                        {(() => {
                          const freeLimits: AnyFixMe =
                            typeof freePlan.limits === 'string'
                              ? JSON.parse(freePlan.limits)
                              : freePlan.limits || {};
                          return (
                            <ul className="space-y-1.5 text-xs text-on-surface">
                              <li className="flex items-center gap-2">
                                <CheckCircle2 className="size-3.5 shrink-0 text-primary" />
                                Up to {freeLimits?.maxLocations ?? 1} location
                                {(freeLimits?.maxLocations ?? 1) === 1 ? '' : 's'}
                              </li>
                              <li className="flex items-center gap-2">
                                <CheckCircle2 className="size-3.5 shrink-0 text-primary" />
                                Up to {freeLimits?.maxServices ?? 15} services
                              </li>
                              <li className="flex items-center gap-2">
                                <CheckCircle2 className="size-3.5 shrink-0 text-primary" />
                                {freeLimits?.dailyTicketCap ?? freeLimits?.maxTokens ?? 50} tickets/day (700 total)
                              </li>
                              <li className="flex items-center gap-2">
                                <CheckCircle2 className="size-3.5 shrink-0 text-primary" />
                                Up to {freeLimits?.maxStaff ?? freeLimits?.maxMembers ?? 10} staff
                              </li>
                            </ul>
                          );
                        })()}
                      </div>

                      <div className="mt-5 space-y-3 border-t border-border pt-4">
                        <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-border bg-card p-2.5">
                          <input
                            type="checkbox"
                            checked={trialAgreed}
                            onChange={(e) => setTrialAgreed(e.target.checked)}
                            className="mt-0.5 size-3.5 rounded accent-primary"
                          />
                          <span className="text-xs text-on-surface-variant">
                            I agree to start my 14-day free trial.
                          </span>
                        </label>

                        <Button
                          type="button"
                          block
                          disabled={!trialAgreed}
                          loading={
                            trialMutation.isPending && activatingTrialPlanId === freePlan.id
                          }
                          onClick={() => freePlan && handleStartTrial(freePlan.id)}
                        >
                          <Sparkles className="size-3.5" />
                          Start Free Trial
                        </Button>
                      </div>
                    </div>
                  )}

                  {paidPlans.map((plan: AnyFixMe) => {
                    const isPopular =
                      plan.name.toLowerCase().includes('growth') ||
                      plan.name.toLowerCase().includes('premium') ||
                      plan.name.toLowerCase().includes('pro');
                    const isEnterprise = plan.name.toLowerCase().includes('enterprise');

                    let displayPrice = 0;
                    let currencySymbol = 'R';
                    let savingsAmount = 0;

                    if (isZa) {
                      currencySymbol = 'R';
                      const rawMonthly =
                        plan.price >= 1000 ? Math.round(plan.price / 100) : plan.price;
                      const rawAnnual =
                        plan.annualPrice && plan.annualPrice >= 1000
                          ? Math.round(plan.annualPrice / 100)
                          : plan.annualPrice || 0;
                      displayPrice =
                        billingInterval === 'yearly' && rawAnnual > 0
                          ? rawAnnual
                          : billingInterval === 'yearly'
                            ? Math.floor(rawMonthly * 12 * 0.9)
                            : rawMonthly;
                      savingsAmount =
                        billingInterval === 'yearly'
                          ? Math.max(0, rawMonthly * 12 - displayPrice)
                          : 0;
                    } else {
                      currencySymbol = '$';
                      const usdPrices: Record<string, { monthly: number; yearly: number }> = {
                        basic: { monthly: 49, yearly: 490 },
                        growth: { monthly: 99, yearly: 990 },
                        plus: { monthly: 149, yearly: 1490 },
                        enterprise: { monthly: 499, yearly: 4990 },
                      };
                      const tierKey = resolvePlanTier(plan.name, plan.type);
                      const tier = usdPrices[tierKey] || usdPrices.basic;
                      displayPrice =
                        billingInterval === 'yearly' ? tier.yearly : tier.monthly;
                      savingsAmount =
                        billingInterval === 'yearly' ? tier.monthly * 12 - tier.yearly : 0;
                    }

                    const isPurchasing =
                      subscribeMutation.isPending &&
                      (subscribeMutation.variables as AnyFixMe)?.planId === plan.id;
                    const pLimits: AnyFixMe =
                      typeof plan.limits === 'string'
                        ? JSON.parse(plan.limits)
                        : plan.limits || {};

                    return (
                      <div
                        key={plan.id}
                        className={cn(
                          'flex flex-col justify-between rounded-xl border bg-card p-5 transition-colors',
                          isPopular
                            ? 'border-primary ring-1 ring-primary/20'
                            : 'border-border hover:border-outline-variant',
                        )}
                      >
                        <div className="space-y-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-container">
                                {getTierIcon(plan.name)}
                              </div>
                              <div className="min-w-0">
                                <h3 className="truncate text-sm font-semibold text-on-surface">
                                  {plan.name}
                                </h3>
                                <p className="truncate text-xs text-on-surface-variant">
                                  {plan.description || 'Full workspace access'}
                                </p>
                              </div>
                            </div>
                            {isPopular && (
                              <Badge tone="info" size="sm">
                                Popular
                              </Badge>
                            )}
                            {isEnterprise && !isPopular && (
                              <Badge tone="warning" size="sm">
                                Enterprise
                              </Badge>
                            )}
                          </div>

                          <div>
                            <div className="flex items-baseline gap-1">
                              <span className="text-2xl font-semibold tracking-tight tabular-nums text-on-surface">
                                {currencySymbol}
                                {displayPrice.toLocaleString('en-US')}
                              </span>
                              <span className="text-xs text-on-surface-variant">
                                /{billingInterval === 'yearly' ? 'year' : 'month'}
                              </span>
                            </div>
                            {billingInterval === 'yearly' && savingsAmount > 0 ? (
                              <p className="mt-0.5 text-xs font-medium text-success">
                                Save {currencySymbol}
                                {savingsAmount.toLocaleString('en-US')}/year
                              </p>
                            ) : (
                              <p className="mt-0.5 text-xs text-on-surface-variant">
                                {isZa
                                  ? `Billed ${billingInterval} via Ozow Instant EFT`
                                  : `Billed ${billingInterval} via Stripe`}
                              </p>
                            )}
                          </div>

                          <ul className="space-y-1.5 text-xs text-on-surface">
                            <li className="flex items-center gap-2">
                              <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                              Up to {pLimits?.maxLocations ?? (isEnterprise ? 10 : 1)} location
                              {(pLimits?.maxLocations ?? 1) === 1 ? '' : 's'}
                            </li>
                            <li className="flex items-center gap-2">
                              <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                              Up to {pLimits?.maxServices ?? (isEnterprise ? 100 : 5)} services
                            </li>
                            <li className="flex items-center gap-2">
                              <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                              {(
                                pLimits?.dailyTicketCap ??
                                pLimits?.maxTokens ??
                                (isEnterprise ? 100000 : 1000)
                              ).toLocaleString()}{' '}
                              tickets/day
                            </li>
                            <li className="flex items-center gap-2">
                              <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                              Up to{' '}
                              {pLimits?.maxStaff ??
                                pLimits?.maxMembers ??
                                (isEnterprise ? 100 : 5)}{' '}
                              staff
                            </li>
                            {plan.features?.whatsappChat && (
                              <li className="flex items-center gap-2">
                                <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                                WhatsApp Live Chat{plan.features?.whatsappChatbot ? ' & AI Bot' : ''}
                              </li>
                            )}
                            {plan.features?.customBranding && (
                              <li className="flex items-center gap-2">
                                <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                                Custom Branding
                              </li>
                            )}
                            {plan.features?.textToSpeech && (
                              <li className="flex items-center gap-2">
                                <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                                TV Voice Callouts (TTS)
                              </li>
                            )}
                            {plan.features?.crossBranchAnalytics && (
                              <li className="flex items-center gap-2">
                                <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                                Cross-Branch Analytics &amp; Webhooks
                              </li>
                            )}
                            {plan.features?.apiAccess && (
                              <li className="flex items-center gap-2">
                                <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                                Developer API &amp; Custom Domain
                              </li>
                            )}
                          </ul>
                        </div>

                        <div className="mt-5 border-t border-border pt-4">
                          <Button
                            type="button"
                            variant={isPopular ? 'default' : 'outline'}
                            block
                            onClick={() => handlePurchase(plan)}
                            disabled={!!paymentData}
                            loading={
                              isPurchasing ||
                              (!!paymentData &&
                                (subscribeMutation.variables as AnyFixMe)?.planId === plan.id)
                            }
                          >
                            <span>Get {plan.name}</span>
                            <ArrowRight className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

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
            </>
          )}
        </div>

        {/* Bottom bar */}
        {!showForcedTrial && (
          <div className="flex shrink-0 flex-col items-center justify-between gap-2 border-t border-border bg-surface-container-low/60 px-6 py-3 text-xs text-on-surface-variant sm:flex-row">
            <span className="flex items-center gap-1.5">
              <Shield className="size-3.5 text-success shrink-0" />
              Secure payments via Ozow Instant EFT and Stripe
            </span>
            {mode === 'expired' && (
              <Link
                href="/dashboard/settings"
                className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
              >
                <Settings className="size-3.5" />
                Manage Data & Settings (Read Only)
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
