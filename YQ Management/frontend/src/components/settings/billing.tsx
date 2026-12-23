import React, { useState } from 'react';
import {
  ArrowRight,
  Briefcase,
  Building2,
  Clock,
  CreditCard,
  Info,
  Layers,
  Lock,
  MapPin,
  Send,
  Shield,
  Sparkles,
  Ticket,
  Users,
} from 'lucide-react';
import { useRouter } from 'next/router';
import { toast } from 'sonner';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { parseSignupPlan } from '@yq/shared';
import { fetchApi } from '../../lib/api';
import { usePlan } from '../../hooks/usePlan';
import { useAuth } from '../AuthContext';
import { BillingDetailsCard } from '../billing/BillingDetailsCard';
import { BillingHistoryDialog } from '../billing/BillingHistoryDialog';
import { startCheckout } from '../billing/checkout';
import { DowngradeWarningModal } from '../billing/DowngradeWarningModal';
import { PaymentReturnDialog } from '../billing/PaymentReturnDialog';
import { PlanSelectModal, type PlanChoice } from '../billing/PlanSelectModal';
import { isTrialPlan, planLines, type BillingPlan } from '../billing/plan-display';
import { useActivePlans } from '../billing/use-active-plans';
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
  Field,
  Input,
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Spinner,
  Textarea,
} from '@/components/ui';
import { cn } from '@/lib/utils';

interface CurrentSubscription {
  status: string;
  plan?: BillingPlan | null;
  billingInterval?: string | null;
  trialEndDate?: string | null;
  currentPeriodEnd?: string | null;
  endedAt?: string | null;
  cancelAtPeriodEnd?: boolean;
  isComplimentary?: boolean;
  autoRenews?: boolean;
  effectiveLimits?: Record<string, unknown>;
  effectiveFeatures?: Record<string, boolean>;
  metadata?: {
    scheduledPlanChange?: { planName?: string; effectiveAt?: string };
  } | null;
}

const EMPTY_ENQUIRY = { name: '', companyName: '', email: '', phone: '', message: '' };

const billingDateFormatter = new Intl.DateTimeFormat('en-ZA', {
  month: 'long',
  day: 'numeric',
  year: 'numeric',
});

function formatBillingDate(value?: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : billingDateFormatter.format(date);
}

const firstOf = (value?: string | string[]) => (Array.isArray(value) ? value[0] : value);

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
  const [showPlans, setShowPlans] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showEnterpriseModal, setShowEnterpriseModal] = useState(false);
  const [enterpriseForm, setEnterpriseForm] = useState(EMPTY_ENQUIRY);
  const [downgradeTo, setDowngradeTo] = useState<BillingPlan | null>(null);
  const [confirmEnd, setConfirmEnd] = useState(false);

  const {
    data: sub,
    isLoading: isSubLoading,
    isError: subFailed,
    refetch: retrySub,
  } = useQuery<CurrentSubscription | null>({
    queryKey: ['current-subscription'],
    queryFn: () => fetchApi('/billing/subscriptions/current'),
  });
  const { data: plans = [], isLoading: isPlansLoading } = useActivePlans();
  const {
    usage,
    limits,
    queueUsagePct,
    serviceUsagePct,
    locationUsagePct,
    tokenUsagePct,
    memberUsagePct,
    trialDaysLeft,
    trialPermanentlyUsed,
  } = usePlan();

  /** Any change to the plan itself: same refresh, server's own error text. */
  const planChange = useMutation({
    mutationFn: ({ path, body, put }: {
      path: string;
      body?: Record<string, unknown>;
      put?: boolean;
      done: string;
    }) =>
      fetchApi(path, {
        method: put ? 'PUT' : 'POST',
        body: JSON.stringify(body ?? {}),
      }),
    onSuccess: async (_, { done }) => {
      setDowngradeTo(null);
      setConfirmEnd(false);
      toast.success(done);
      await queryClient.invalidateQueries({ queryKey: ['billing-subscription'] });
      await queryClient.invalidateQueries({ queryKey: ['current-subscription'] });
    },
    onError: (err: Error) => toast.error(err.message || 'Your plan was not changed'),
  });

  const checkout = useMutation({
    mutationFn: startCheckout,
    onError: (err: Error) => toast.error(err.message || 'Checkout could not be opened'),
  });

  const enterpriseMutation = useMutation({
    mutationFn: (data: typeof enterpriseForm) =>
      fetchApi('/billing/enterprise-inquiries', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      toast.success('Message sent. We will reply by email.');
      setShowEnterpriseModal(false);
      setEnterpriseForm(EMPTY_ENQUIRY);
    },
    onError: (err: Error) => toast.error(err.message || 'Your message was not sent'),
  });

  const status = sub?.status;
  const isTrial = status === 'TRIAL';
  const isActive = status === 'ACTIVE';
  const isEnded = status === 'EXPIRED' || status === 'CANCELLED';
  const isPastDue = status === 'PAST_DUE';
  const isPending = status === 'PENDING_PAYMENT';
  const isRunning = isActive || isTrial;
  const isComplimentary = isActive && Boolean(sub?.isComplimentary);
  const isPaidPlan = isActive && !isComplimentary;
  const endsOn = formatBillingDate(isTrial ? sub?.trialEndDate : sub?.currentPeriodEnd);
  const ending = Boolean(sub?.cancelAtPeriodEnd);
  const booked = sub?.metadata?.scheduledPlanChange;
  const trialPlan = plans.find(isTrialPlan);
  const until = endsOn ? ` until ${endsOn}` : '';

  const summary = isTrial
    ? `Your free trial runs${until}.`
    : isComplimentary
      ? `This plan is free for your workspace${until}.`
      : ending
        ? `Your plan stays on${until}, then it ends.`
        : sub?.autoRenews
          ? `Renews by itself${endsOn ? ` on ${endsOn}` : ''}.`
          : `Paid${until}. It does not renew by itself; pay again before then to carry on.`;

  const choosePlan = (plan: BillingPlan, choice: PlanChoice) => {
    setShowPlans(false);
    const cheaper = isPaidPlan && sub?.plan && plan.price < sub.plan.price;
    if (cheaper) setDowngradeTo(plan);
    else checkout.mutate({ planId: plan.id, ...choice });
  };

  return (
    <div className="space-y-6">
      <PlanSelectModal
        isOpen={showPlans}
        onClose={() => setShowPlans(false)}
        onSelectPlan={choosePlan}
        currentPlanId={isPaidPlan ? sub?.plan?.id : null}
        autoRenews={sub?.autoRenews && !ending}
        preferredTier={signupPlan}
      />

      <DowngradeWarningModal
        isOpen={!!downgradeTo}
        onClose={() => setDowngradeTo(null)}
        onConfirm={() =>
          downgradeTo &&
          planChange.mutate({
            path: '/billing/workspace/subscription/downgrade',
            put: true,
            body: { planId: downgradeTo.id },
            done: `${downgradeTo.name} is booked`,
          })
        }
        isSaving={planChange.isPending}
        targetPlan={downgradeTo}
        endsOn={endsOn}
      />

      <ConfirmModal
        isOpen={confirmEnd}
        onClose={() => setConfirmEnd(false)}
        onConfirm={() =>
          planChange.mutate({
            path: '/billing/subscriptions/cancel',
            body: { immediate: isTrial, reason: 'Cancelled from billing settings' },
            done: isTrial ? 'Trial ended' : 'Your plan will end after the paid period',
          })
        }
        title={isTrial ? 'End your trial now?' : 'Cancel your plan?'}
        description={
          isTrial
            ? 'Your queues stop right away and the trial cannot be started again.'
            : `You keep your plan${until}. No more payments are taken. You can undo this before then.`
        }
        confirmText={isTrial ? 'End trial' : 'Cancel plan'}
        variant="danger"
      />

      <PaymentReturnDialog
        key={firstOf(router.query.ref)}
        status={firstOf(router.query.status)}
        reference={firstOf(router.query.ref)}
        onClose={() => router.replace('/dashboard/settings/billing', undefined, { shallow: true })}
      />

      <BillingHistoryDialog open={showHistory} onClose={() => setShowHistory(false)} />

      {checkout.isPending || checkout.isSuccess ? (
        <Notice tone="info" icon={<Spinner className="size-4" />}>
          Opening checkout...
        </Notice>
      ) : null}

      {isSubLoading || isPlansLoading ? (
        <SectionCard>
          <div className="flex items-center justify-center gap-2.5 py-10 text-xs text-on-surface-variant">
            <Spinner className="size-4" />
            <span>Loading billing info...</span>
          </div>
        </SectionCard>
      ) : subFailed ? (
        <Notice
          tone="warning"
          title="We could not load your plan"
          action={
            <Button type="button" size="sm" variant="outline" onClick={() => retrySub()}>
              Try again
            </Button>
          }
        >
          Nothing has changed on your account.
        </Notice>
      ) : isRunning ? (
        <>
          <SectionCard>
            <SectionCardHeader
              icon={<Sparkles className="text-primary" strokeWidth={1.75} />}
              title={
                <span className="inline-flex flex-wrap items-center gap-2">
                  {sub?.plan?.name}
                  <Badge tone={isTrial ? 'info' : ending ? 'warning' : 'success'} size="sm" dot>
                    {isTrial
                      ? `${trialDaysLeft} ${trialDaysLeft === 1 ? 'day' : 'days'} left`
                      : isComplimentary
                        ? 'Free of charge'
                        : ending
                          ? 'Ending'
                          : sub?.billingInterval?.toLowerCase() === 'yearly'
                            ? 'Paid yearly'
                            : 'Paid monthly'}
                  </Badge>
                </span>
              }
              description={summary}
              actions={
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" size="sm" onClick={() => setShowPlans(true)}>
                    {isTrial ? 'Choose a plan' : sub?.autoRenews ? 'Change plan' : 'Renew or change'}
                  </Button>
                  {(isTrial || isPaidPlan) && !ending && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmEnd(true)}
                      className="text-on-surface-variant"
                    >
                      {isTrial ? 'End trial' : 'Cancel plan'}
                    </Button>
                  )}
                </div>
              }
            />
            <SectionCardBody className="space-y-4">
              {isPaidPlan && ending && (
                <Notice
                  tone="warning"
                  icon={<Clock />}
                  title={`Your plan ends${endsOn ? ` on ${endsOn}` : ''}`}
                  action={
                    <Button
                      type="button"
                      size="sm"
                      loading={planChange.isPending}
                      onClick={() =>
                        planChange.mutate({
                          path: '/billing/subscriptions/resume',
                          done: 'Your plan carries on',
                        })
                      }
                    >
                      Keep my plan
                    </Button>
                  }
                >
                  Your queues stop working after that date.
                </Notice>
              )}
              {isPaidPlan && booked && (
                <Notice
                  tone="info"
                  icon={<Clock />}
                  title={`${booked.planName ?? 'Your new plan'} starts${
                    booked.effectiveAt ? ` on ${formatBillingDate(booked.effectiveAt)}` : ' soon'
                  }`}
                  action={
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      loading={planChange.isPending}
                      onClick={() =>
                        planChange.mutate({
                          path: '/billing/subscriptions/keep-plan',
                          done: `You stay on ${sub?.plan?.name}`,
                        })
                      }
                    >
                      Stay on {sub?.plan?.name}
                    </Button>
                  }
                >
                  You keep {sub?.plan?.name} until then.
                </Notice>
              )}
              <div className="flex flex-wrap items-center gap-2.5">
                {sub?.plan &&
                  planLines({
                    ...sub.plan,
                    limits: sub.effectiveLimits ?? sub.plan.limits,
                    features: sub.effectiveFeatures ?? sub.plan.features,
                  }).map((line) => (
                    <Badge key={line} tone="neutral" size="sm">
                      {line}
                    </Badge>
                  ))}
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
              sublabel="Resets at midnight"
              current={usage.tokensToday}
              max={limits.maxTokens}
              pct={tokenUsagePct}
              footnote={`${usage.tokensThisMonth.toLocaleString()} issued this month`}
              tone="success"
            />
          </div>
        </>
      ) : (
        <>
          {sub && (
            <Notice
              tone={isEnded ? 'danger' : isPastDue ? 'warning' : 'info'}
              icon={isEnded ? <Lock /> : isPastDue ? <CreditCard /> : <Clock />}
              title={
                isEnded
                  ? 'Your plan has ended'
                  : isPastDue
                    ? 'Your last payment failed'
                    : 'Waiting for your payment'
              }
            >
              {isEnded
                ? `${sub.plan?.name ?? 'Your plan'} ended${
                    formatBillingDate(sub.endedAt || sub.trialEndDate || sub.currentPeriodEnd)
                      ? ` on ${formatBillingDate(sub.endedAt || sub.trialEndDate || sub.currentPeriodEnd)}`
                      : ''
                  }. Choose a plan to open your queues again.`
                : isPastDue
                  ? 'Pay for a plan to open your queues again.'
                  : 'Your plan starts once the payment is confirmed.'}
            </Notice>
          )}

          {!sub && trialPlan && !trialPermanentlyUsed && (
            <SectionCard>
              <SectionCardHeader
                icon={<Sparkles className="text-primary" strokeWidth={1.75} />}
                title={`Try Qmova free for ${trialPlan.trialDays ?? 14} days`}
                description="No card needed."
                actions={
                  <Button
                    type="button"
                    size="sm"
                    loading={planChange.isPending}
                    onClick={() =>
                      planChange.mutate({
                        path: '/billing/subscriptions/trial',
                        body: { planId: trialPlan.id },
                        done: 'Your free trial has started',
                      })
                    }
                  >
                    Start free trial
                  </Button>
                }
              />
            </SectionCard>
          )}

          <SectionCard>
            <SectionCardHeader
              icon={<Info strokeWidth={1.75} />}
              title={isPending ? 'Not paid yet?' : 'Choose a plan'}
              description="Pay by instant EFT in South Africa, or by card anywhere else."
              actions={
                <Button type="button" size="sm" onClick={() => setShowPlans(true)}>
                  See plans
                </Button>
              }
            />
          </SectionCard>
        </>
      )}

      <div id="upgrade-section" className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SectionCard>
          <SectionCardHeader
            icon={isComplimentary ? <Shield strokeWidth={1.75} /> : <CreditCard strokeWidth={1.75} />}
            title="Payments and invoices"
            description="See what you paid and print your invoices."
            actions={
              <Button type="button" variant="outline" size="sm" onClick={() => setShowHistory(true)}>
                Billing history
                <ArrowRight className="size-3.5" />
              </Button>
            }
          />
        </SectionCard>
        <SectionCard>
          <SectionCardHeader
            icon={<Building2 strokeWidth={1.75} />}
            title="Need something bigger?"
            description="Tell us about your branches and how many people you serve."
            actions={
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowEnterpriseModal(true)}
              >
                Contact sales
              </Button>
            }
          />
        </SectionCard>
      </div>

      <BillingDetailsCard />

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
            Tell us what you need and we will reply by email.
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
    </div>
  );
}
