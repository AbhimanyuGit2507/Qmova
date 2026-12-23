import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Settings, Shield, Sparkles, X } from 'lucide-react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Badge, Button, Spinner } from '@/components/ui';
import { fetchApi } from '../lib/api';
import { startCheckout } from './billing/checkout';
import { PlanCard } from './billing/PlanCard';
import { PlanPickerControls, paymentNote, usePlanPicker } from './billing/PlanPickerControls';
import { isTrialPlan, planLines } from './billing/plan-display';
import { useActivePlans } from './billing/use-active-plans';

interface PlanGateModalProps {
  mode?: 'no-plan' | 'expired';
}

export function PlanGateModal({ mode = 'no-plan' }: PlanGateModalProps) {
  const queryClient = useQueryClient();
  const picker = usePlanPicker();
  const [trialAgreed, setTrialAgreed] = useState(false);
  const [showReminder, setShowReminder] = useState(false);

  const { data: plans = [], isLoading: plansLoading } = useActivePlans();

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
    },
    onError: (err: Error) =>
      toast.error(err.message || 'Failed to start trial. Please try again.'),
  });

  const checkoutMutation = useMutation({
    mutationFn: (planId: string) =>
      startCheckout({
        planId,
        billingInterval: picker.interval,
        region: picker.region,
        countryCode: picker.countryCode,
      }),
    onError: (err: Error) =>
      toast.error(err.message || 'Checkout could not be opened. Please try again.'),
  });
  // Stay busy after success: the browser is on its way to the payment page.
  const leaving = checkoutMutation.isPending || checkoutMutation.isSuccess;

  const freePlan = mode === 'expired' ? undefined : plans.find(isTrialPlan);
  const paidPlans = plans.filter((p) => !isTrialPlan(p));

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

          {!showReminder && (
            <button
              type="button"
              onClick={() => setShowReminder(true)}
              aria-label="Close"
              className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container hover:text-on-surface cursor-pointer"
            >
              <X className="size-4" />
            </button>
          )}
        </div>

        {/* Content */}
        <div className="min-h-0 flex-1 overflow-y-auto p-6 space-y-5">
          {showReminder ? (
            <div className="mx-auto flex max-w-md flex-col items-center py-8 text-center space-y-4">
              <div className="flex size-12 items-center justify-center rounded-xl border border-warning/30 bg-warning-soft text-warning">
                <AlertTriangle className="size-6" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-semibold text-on-surface">
                  {mode === 'expired' ? 'Action Required' : 'You need a plan first'}
                </h2>
                <p className="text-xs leading-relaxed text-on-surface-variant">
                  {mode === 'expired'
                    ? 'Your subscription or trial has expired. Select a plan to continue using your queues and service desk.'
                    : 'Pick a plan or start the 14-day free trial to use your workspace.'}
                </p>
              </div>
              <div className="flex w-full flex-col gap-2 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  block
                  onClick={() => setShowReminder(false)}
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
                    disabled={!freePlan}
                    onClick={() => freePlan && trialMutation.mutate(freePlan.id)}
                  >
                    Start free trial
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <>
              <PlanPickerControls picker={picker} />

              {plansLoading ? (
                <div className="flex justify-center py-12">
                  <Spinner />
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {freePlan && (
                    <div className="flex flex-col justify-between rounded-xl border border-border bg-surface-container-low/40 p-5">
                      <div className="space-y-4">
                        <div className="flex items-center gap-2.5">
                          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card">
                            <Sparkles className="size-4 text-primary" />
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

                        <ul className="space-y-1.5 text-xs text-on-surface">
                          {planLines(freePlan).map((line) => (
                            <li key={line} className="flex items-center gap-2">
                              <CheckCircle2 className="size-3.5 shrink-0 text-primary" />
                              {line}
                            </li>
                          ))}
                        </ul>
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
                          loading={trialMutation.isPending}
                          onClick={() => trialMutation.mutate(freePlan.id)}
                        >
                          <Sparkles className="size-3.5" />
                          Start Free Trial
                        </Button>
                      </div>
                    </div>
                  )}

                  {paidPlans.map((plan) => (
                    <PlanCard
                      key={plan.id}
                      plan={plan}
                      interval={picker.interval}
                      currency={picker.currency}
                      action={
                        <Button
                          type="button"
                          block
                          aria-label={`Choose ${plan.name}`}
                          disabled={leaving && checkoutMutation.variables !== plan.id}
                          loading={leaving && checkoutMutation.variables === plan.id}
                          onClick={() => checkoutMutation.mutate(plan.id)}
                        >
                          Choose this plan
                        </Button>
                      }
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Bottom bar */}
        {!showReminder && (
          <div className="flex shrink-0 flex-col items-center justify-between gap-2 border-t border-border bg-surface-container-low/60 px-6 py-3 text-xs text-on-surface-variant sm:flex-row">
            <span className="flex items-center gap-1.5">
              <Shield className="size-3.5 text-success shrink-0" />
              {paymentNote(picker.region)}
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
