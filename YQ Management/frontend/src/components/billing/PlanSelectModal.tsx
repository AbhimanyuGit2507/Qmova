import { useState } from 'react';
import {
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../ui/dialog';
import { Badge, Button, Notice, Spinner, Tabs } from '@/components/ui';
import {
  CheckCircle2,
  Zap,
  Crown,
  Star,
  Sparkles,
  ShieldCheck,
  Globe,
  MapPin,
} from 'lucide-react';
import { resolvePlanTier } from '@yq/shared';
import { usePlan } from '../../hooks/usePlan';
import { fetchApi } from '../../lib/api';
import { useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/utils';

interface PlanSelectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectPlan: (
    plan: Record<string, unknown>,
    billingInterval: string,
    provider?: 'OZOW' | 'STRIPE',
    countryCode?: string,
  ) => void;
  isPendingPayment?: boolean;
  /** Tier the owner picked on /pricing before sign-up; shown as "Your pick". */
  preferredTier?: string | null;
}

function getTierIcon(name: string, type?: string) {
  const tier = resolvePlanTier(name, type);
  if (tier === 'enterprise') return <Crown className="size-4 text-warning" />;
  if (tier === 'plus') return <Crown className="size-4 text-primary" />;
  if (tier === 'growth') return <Star className="size-4 text-info" />;
  return <Zap className="size-4 text-primary" />;
}

const GLOBAL_USD_PRICES: Record<string, { monthly: number; yearly: number }> = {
  basic: { monthly: 49, yearly: 490 },
  growth: { monthly: 99, yearly: 990 },
  plus: { monthly: 149, yearly: 1490 },
  enterprise: { monthly: 499, yearly: 4990 },
};

export function PlanSelectModal({
  isOpen,
  onClose,
  onSelectPlan,
  isPendingPayment,
  preferredTier,
}: PlanSelectModalProps) {
  const { status, planName, usage, isLoading: planLoading } = usePlan();
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'yearly'>('monthly');
  const [regionOverride, setRegionOverride] = useState<'ZA' | 'GLOBAL' | null>(null);

  const { data: geoData } = useQuery({
    queryKey: ['geo-detection'],
    queryFn: () => fetchApi('/payments/detect-geo'),
    staleTime: 1000 * 60 * 30,
  });

  // Detected from the visitor's location until they pick a region themselves.
  const detectedRegion: 'ZA' | 'GLOBAL' =
    geoData && (geoData.isSouthAfrica === false || geoData.countryCode !== 'ZA') ? 'GLOBAL' : 'ZA';
  const region = regionOverride ?? detectedRegion;

  const { data: plans = [], isLoading: isPlansLoading } = useQuery({
    queryKey: ['active-plans'],
    queryFn: () => fetchApi('/billing/plans?status=ACTIVE'),
  });

  const isZa = region === 'ZA';

  const handleSelect = (plan: Record<string, unknown>) => {
    if (status === 'ACTIVE' && planName && planName !== plan.name && plan.limits) {
      const maxServices =
        typeof plan.limits === 'string'
          ? JSON.parse(plan.limits as string).maxServices
          : (plan.limits as Record<string, unknown>)?.maxServices;
      if (maxServices && usage.services > (maxServices as number)) {
        // Parent displays DowngradeWarningModal
      }
    }
    const provider: 'OZOW' | 'STRIPE' = isZa ? 'OZOW' : 'STRIPE';
    const countryCode = isZa ? 'ZA' : geoData?.countryCode || 'US';
    onSelectPlan(plan, billingInterval, provider, countryCode);
  };

  if (planLoading || isPlansLoading) {
    return (
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()} size="sm">
        <div className="flex items-center justify-center py-8">
          <Spinner />
        </div>
      </Dialog>
    );
  }

  const paidPlans = (plans as AnyFixMe[]).filter((p: AnyFixMe) => {
    const isTrial =
      p.price === 0 ||
      p.type === 'TRIAL' ||
      (p.name as string).toLowerCase().includes('trial');
    return !isTrial;
  });

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()} size="full" flush>
      <DialogHeader onClose={onClose}>
        <div className="flex items-center gap-2">
          <DialogTitle>Choose Your Plan</DialogTitle>
          <Badge tone="info" size="sm">
            <Sparkles className="size-3" />
            Plans & Pricing
          </Badge>
        </div>
        <DialogDescription>
          Scale queuing capacity, multi-location hubs, and messaging automation for your workspace.
        </DialogDescription>
      </DialogHeader>

      <DialogBody className="space-y-5">
        {/* Region & Interval Filter Bar */}
        <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
          <Tabs
            variant="pills"
            aria-label="Billing region"
            value={region}
            onChange={(val) => {
              setRegionOverride(val);
            }}
            items={[
              {
                id: 'ZA',
                label: 'South Africa (ZAR · Ozow)',
                icon: <MapPin className="size-3.5" />,
              },
              {
                id: 'GLOBAL',
                label: 'International (USD · Stripe)',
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

        {/* Plans Grid */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {paidPlans.map((plan) => {
            const isCurrent = plan.name === planName;
            const canonical = resolvePlanTier(plan.name as string, plan.type as string | undefined);
            const isPicked = !!preferredTier && canonical === preferredTier;
            const isPopular = preferredTier ? isPicked : canonical === 'growth';
            const isEnterprise = canonical === 'enterprise';

            let displayPrice = 0;
            let currencySymbol = 'R';
            let savingsAmount = 0;

            if (isZa) {
              currencySymbol = 'R';
              const rawPrice =
                plan.price >= 1000 ? Math.round(plan.price / 100) : plan.price;
              const rawAnnualPrice =
                plan.annualPrice && plan.annualPrice >= 1000
                  ? Math.round(plan.annualPrice / 100)
                  : plan.annualPrice || 0;

              displayPrice =
                billingInterval === 'yearly' && rawAnnualPrice > 0
                  ? rawAnnualPrice
                  : billingInterval === 'yearly'
                    ? Math.floor(rawPrice * 12 * 0.9)
                    : rawPrice;

              savingsAmount =
                billingInterval === 'yearly'
                  ? Math.max(0, rawPrice * 12 - displayPrice)
                  : 0;
            } else {
              currencySymbol = '$';
              const tier = GLOBAL_USD_PRICES[canonical] || GLOBAL_USD_PRICES.basic;
              displayPrice =
                billingInterval === 'yearly' ? tier.yearly : tier.monthly;
              savingsAmount =
                billingInterval === 'yearly' ? tier.monthly * 12 - tier.yearly : 0;
            }

            const planLimits: AnyFixMe =
              typeof plan.limits === 'string'
                ? JSON.parse(plan.limits as string)
                : plan.limits || {};

            return (
              <div
                key={plan.id as string}
                className={cn(
                  'relative flex flex-col justify-between rounded-xl border bg-card p-5 transition-colors',
                  isCurrent
                    ? 'border-success ring-1 ring-success/30'
                    : isPopular
                      ? 'border-primary ring-1 ring-primary/20'
                      : 'border-border hover:border-outline-variant',
                )}
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-container">
                        {getTierIcon(plan.name as string)}
                      </div>
                      <div className="min-w-0">
                        <h4 className="truncate text-sm font-semibold text-on-surface">
                          {plan.name as string}
                        </h4>
                        <p className="line-clamp-1 text-xs text-on-surface-variant">
                          {isEnterprise
                            ? 'Custom Scale & SLAs'
                            : plan.description || 'Full Workspace Features'}
                        </p>
                      </div>
                    </div>

                    {isCurrent ? (
                      <Badge tone="success" size="sm">
                        Current
                      </Badge>
                    ) : isPopular ? (
                      <Badge tone="info" size="sm">
                        {isPicked ? 'Your pick' : 'Popular'}
                      </Badge>
                    ) : isEnterprise ? (
                      <Badge tone="warning" size="sm">
                        Scale
                      </Badge>
                    ) : null}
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
                          : `Billed ${billingInterval} via Stripe · Auto-renew`}
                      </p>
                    )}
                  </div>

                  <Button
                    variant={isCurrent ? 'outline' : isPopular ? 'default' : 'secondary'}
                    block
                    disabled={isCurrent || isPendingPayment}
                    onClick={() => handleSelect(plan)}
                  >
                    {isCurrent
                      ? 'Active Plan'
                      : isPendingPayment
                        ? 'Payment Pending'
                        : !isZa
                          ? `Subscribe with Stripe · $${displayPrice}`
                          : `Choose ${plan.name} · R${displayPrice}`}
                  </Button>

                  <div className="space-y-2 border-t border-border pt-3.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-outline">
                      Included limits
                    </p>
                    <ul className="space-y-2 text-xs text-on-surface">
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                        Up to {planLimits?.maxLocations || (isEnterprise ? 10 : 1)} Location
                        {(planLimits?.maxLocations || 1) === 1 ? '' : 's'}
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                        Up to {planLimits?.maxServices || (isEnterprise ? 100 : 5)} Services
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                        {(
                          planLimits?.dailyTicketCap ||
                          planLimits?.maxTokens ||
                          (isEnterprise ? 100000 : 1000)
                        ).toLocaleString()}{' '}
                        tickets/day
                      </li>
                      <li className="flex items-center gap-2">
                        <CheckCircle2 className="size-3.5 shrink-0 text-success" />
                        Up to{' '}
                        {planLimits?.maxStaff ||
                          planLimits?.maxMembers ||
                          (isEnterprise ? 100 : 5)}{' '}
                        Staff Members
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
                          Custom Branding &amp; QR Portals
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
                      {isEnterprise && (
                        <li className="flex items-center gap-2">
                          <CheckCircle2 className="size-3.5 shrink-0 text-warning" />
                          API Access, Custom Domain &amp; SLAs
                        </li>
                      )}
                    </ul>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <Notice tone="info" icon={<ShieldCheck />}>
          {isZa
            ? 'Processed securely via Ozow Instant EFT across major South African banks.'
            : 'Processed securely via Stripe with recurring billing. Cancel anytime.'}
        </Notice>
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
