import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, ShieldCheck, Sparkles } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { Notice, Skeleton } from '@/components/ui';
import { StepFooter } from './OnboardingStepper';

interface PlanFitEntry {
  plan: {
    id: string;
    name: string;
    type: string;
    price: number;
    currency: string;
    limits?: { maxLocations?: number; maxServices?: number } & Record<string, unknown>;
    features?: string[] | string;
  };
  fits: boolean;
  isTrial: boolean;
}

interface Props {
  locationsCount: number;
  servicesCount: number;
  currency?: string;
  selectedPlanKey: string | null;
  onSelectPlanKey: (key: string | null) => void;
  created: boolean;
  saving: boolean;
  saveError?: string;
  onBack: () => void;
  onSubmit: () => void;
}

function formatPlanPrice(priceMinor: number, currency: string): string {
  if (!priceMinor) return 'Free';
  const amount = priceMinor / 100;
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currency || 'USD',
      maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
    }).format(amount);
  } catch {
    return `${currency || 'USD'} ${amount}`;
  }
}

function parseFeatures(raw?: string[] | string): string[] {
  if (Array.isArray(raw)) return raw.filter((f) => typeof f === 'string');
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((f) => typeof f === 'string') : [];
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Step 4: Live plan-fit preview before workspace provisioning.
 * Every new workspace starts on the 14-day Free Trial (no card charged).
 * Selecting a paid plan simply saves signupPlan for later checkout in Billing.
 */
export function StepPlan({
  locationsCount,
  servicesCount,
  currency,
  selectedPlanKey,
  onSelectPlanKey,
  created,
  saving,
  saveError,
  onBack,
  onSubmit,
}: Props) {
  const fitQuery = useQuery<{ recommendedPlanId: string | null; plans: PlanFitEntry[] } | null>({
    queryKey: ['onboarding-plan-fit', locationsCount, servicesCount, currency || 'default'],
    queryFn: () =>
      fetchApi(
        `/onboarding/check-plan-fit?locations=${encodeURIComponent(locationsCount)}&services=${encodeURIComponent(servicesCount)}${currency ? `&currency=${encodeURIComponent(currency)}` : ''}`,
      ),
    staleTime: 60_000,
    retry: 1,
  });

  const plans = fitQuery.data?.plans ?? [];
  const recommendedId = fitQuery.data?.recommendedPlanId ?? null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit();
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      <header className="flex flex-col gap-1.5">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[#C97F06]">
          Step 4 of 5
        </p>
        <h1
          className="text-3xl sm:text-[38px] leading-[1.08] tracking-[-0.02em] text-[#0A1E2B]"
          style={{ fontFamily: 'var(--font-instrument-serif), Georgia, serif' }}
        >
          Start free, scale when ready
        </h1>
        <p className="text-[14.5px] text-[#46596A]">
          Every workspace starts with a <strong>14-day free trial</strong> — no card needed today.
          {locationsCount > 1
            ? ` Checked against ${locationsCount} branches and ${servicesCount} service(s).`
            : ` Checked against 1 branch and ${servicesCount} service(s).`}
        </p>
      </header>

      {/* Default recommended trial banner */}
      <button
        type="button"
        onClick={() => onSelectPlanKey(null)}
        className={`flex cursor-pointer items-start justify-between gap-4 rounded-2xl border p-5 text-left transition-all ${
          selectedPlanKey === null
            ? 'border-[#06141D] bg-[#FFFBF2] ring-1 ring-[#F5A623]'
            : 'border-[#D3DDE4] bg-white hover:border-[#0A1E2B]/35'
        }`}
      >
        <div className="flex flex-col gap-1">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#06141D] px-2.5 py-0.5 text-[11px] font-semibold text-[#F5A623]">
            <Sparkles className="size-3" aria-hidden /> Recommended · 14 days free
          </span>
          <p className="mt-1 text-[17px] font-bold text-[#0A1E2B]">Start with Free Trial</p>
          <p className="text-[13.5px] text-[#46596A]">
            Explore Service Desk, Station, lobby TV, QR booking, and AI stages before picking a paid tier.
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-xl font-bold text-[#0A1E2B]">Free</p>
          <p className="text-[11.5px] text-[#6F8494]">No card today</p>
        </div>
      </button>

      {/* Live paid plan comparison from backend */}
      {fitQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Skeleton className="h-36 rounded-2xl" />
          <Skeleton className="h-36 rounded-2xl" />
        </div>
      ) : plans.filter((p) => !p.isTrial).length > 0 ? (
        <div className="flex flex-col gap-2.5">
          <p className="text-[12.5px] font-semibold uppercase tracking-[0.1em] text-[#6F8494]">
            Plans to grow into (optional bookmark)
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {plans
              .filter((entry) => !entry.isTrial)
              .slice(0, 4)
              .map((entry) => {
                const key = entry.plan.type || entry.plan.name;
                const active = selectedPlanKey === key;
                const features = parseFeatures(entry.plan.features).slice(0, 3);
                const maxLocs = entry.plan.limits?.maxLocations;
                const isRec = entry.plan.id === recommendedId;

                return (
                  <button
                    key={entry.plan.id}
                    type="button"
                    onClick={() => onSelectPlanKey(active ? null : key)}
                    className={`flex cursor-pointer flex-col justify-between gap-3 rounded-2xl border p-4 text-left transition-all ${
                      active
                        ? 'border-[#06141D] bg-[#FFFBF2] ring-1 ring-[#F5A623]'
                        : 'border-[#D3DDE4] bg-white hover:border-[#0A1E2B]/35'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15px] font-bold text-[#0A1E2B]">{entry.plan.name}</span>
                        {entry.fits ? (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-semibold text-emerald-800 border border-emerald-200/80">
                            {isRec ? 'Best fit' : 'Fits setup'}
                          </span>
                        ) : (
                          <span className="rounded-full bg-[#F3F6F8] px-2 py-0.5 text-[10.5px] font-medium text-[#6F8494]">
                            {maxLocs ? `Up to ${maxLocs} branch${maxLocs === 1 ? '' : 'es'}` : 'Smaller tier'}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-lg font-bold text-[#0A1E2B]">
                        {formatPlanPrice(entry.plan.price, entry.plan.currency)}
                        <span className="text-xs font-normal text-[#6F8494]"> / month</span>
                      </p>
                      {features.length > 0 && (
                        <ul className="mt-2.5 space-y-1 text-xs text-[#46596A]">
                          {features.map((f) => (
                            <li key={f} className="flex items-start gap-1.5">
                              <Check className="mt-0.5 size-3 shrink-0 text-[#C97F06]" aria-hidden />
                              <span className="line-clamp-1">{f}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    {active && (
                      <span className="text-[11.5px] font-semibold text-[#C97F06]">
                        Saved for after your trial &rarr;
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
        </div>
      ) : null}

      <p className="flex items-center gap-2 text-[12.5px] text-[#6F8494]">
        <ShieldCheck className="size-4 shrink-0 text-[#C97F06]" aria-hidden />
        No card charged today. Switch, upgrade, or cancel anytime from Billing.
      </p>

      {saveError && (
        <Notice tone="danger" title={created ? 'Could not save changes' : 'Could not create your workspace'}>
          {saveError}
        </Notice>
      )}

      <StepFooter
        onBack={onBack}
        nextLabel={created ? 'Continue to launch' : 'Create my workspace'}
        loading={saving}
      />
    </form>
  );
}

