import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Check, ShieldCheck, Sparkles } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import { formatMinorCurrency } from '@/lib/currency';
import { Notice, Skeleton } from '@/components/ui';
import { StepFooter } from './OnboardingStepper';

interface PlanFitEntry {
  plan: {
    id: string;
    name: string;
    type: string;
    price: number;
    currency: string;
    limits?: { maxLocations?: number; maxServices?: number; maxStaff?: number } & Record<string, unknown>;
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
  return formatMinorCurrency(priceMinor, currency || 'USD').replace(/\.00$/, '');
}

/** "3 services"; the plans write "no limit" as a very high number. */
const count = (n: number | undefined, one: string, many: string) =>
  !n ? '' : n >= 999 ? `any number of ${many}` : `${n} ${n === 1 ? one : many}`;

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
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-[#14245C]">
          Step 4 of 5
        </p>
        <h1
          className="title-face text-2xl sm:text-[30px] leading-[1.12] text-[#0E1733]"
        >
          Try everything free for 14 days
        </h1>
        <p className="text-[14.5px] text-[#45506E]">
          No card needed. You choose a plan when the trial ends, or earlier if you like.
        </p>
      </header>

      {/* Default recommended trial banner */}
      <button
        type="button"
        onClick={() => onSelectPlanKey(null)}
        className={`flex cursor-pointer items-start justify-between gap-4 rounded-2xl border p-5 text-left transition-all ${
          selectedPlanKey === null
            ? 'border-[#090E20] bg-[#FFFCF0] ring-1 ring-[#FFC629]'
            : 'border-[#D5DCEC] bg-white hover:border-[#0E1733]/35'
        }`}
      >
        <div className="flex flex-col gap-1">
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[#090E20] px-2.5 py-0.5 text-[11px] font-semibold text-[#FFC629]">
            <Sparkles className="size-3" aria-hidden /> 14 days free
          </span>
          <p className="mt-1 text-[17px] font-bold text-[#0E1733]">Start with the free trial</p>
          <p className="text-[13.5px] text-[#45506E]">
            Try the Service Desk, staff screens, waiting-room TV and online booking with real customers before you pick a plan.
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-xl font-bold text-[#0E1733]">Free</p>
          <p className="text-[11.5px] text-[#5F6B8C]">No card today</p>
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
          <p className="text-[12.5px] font-semibold uppercase tracking-[0.1em] text-[#5F6B8C]">
            Already know which plan you want? (optional)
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
                const room = [
                  count(maxLocs, 'branch', 'branches'),
                  count(entry.plan.limits?.maxServices, 'service', 'services'),
                  count(entry.plan.limits?.maxStaff, 'person', 'people'),
                ].filter(Boolean);
                const isRec = entry.plan.id === recommendedId;

                return (
                  <button
                    key={entry.plan.id}
                    type="button"
                    onClick={() => onSelectPlanKey(active ? null : key)}
                    className={`flex cursor-pointer flex-col justify-between gap-3 rounded-2xl border p-4 text-left transition-all ${
                      active
                        ? 'border-[#090E20] bg-[#FFFCF0] ring-1 ring-[#FFC629]'
                        : 'border-[#D5DCEC] bg-white hover:border-[#0E1733]/35'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[15px] font-bold text-[#0E1733]">{entry.plan.name}</span>
                        {entry.fits ? (
                          isRec && (
                            <span className="rounded-full border border-emerald-200/80 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                              Best fit
                            </span>
                          )
                        ) : (
                          <span className="rounded-full bg-[#F6F8FC] px-2 py-0.5 text-[10.5px] font-medium text-[#5F6B8C]">
                            {maxLocs ? `Up to ${maxLocs} branch${maxLocs === 1 ? '' : 'es'}` : 'Too small'}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-lg font-bold text-[#0E1733]">
                        {formatPlanPrice(entry.plan.price, entry.plan.currency)}
                        <span className="text-xs font-normal text-[#5F6B8C]"> / month</span>
                      </p>
                      {room.length > 0 && <p className="mt-1 text-[13px] text-[#45506E]">{room.join(', ')}</p>}
                      {features.length > 0 && (
                        <ul className="mt-2.5 space-y-1 text-xs text-[#45506E]">
                          {features.map((f) => (
                            <li key={f} className="flex items-start gap-1.5">
                              <Check className="mt-0.5 size-3 shrink-0 text-[#14245C]" aria-hidden />
                              <span className="line-clamp-1">{f}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    {active && (
                      <span className="text-[11.5px] font-semibold text-[#14245C]">
                        We keep this ready for when your trial ends
                      </span>
                    )}
                  </button>
                );
              })}
          </div>
        </div>
      ) : null}

      <p className="flex items-center gap-2 text-[12.5px] text-[#5F6B8C]">
        <ShieldCheck className="size-4 shrink-0 text-[#14245C]" aria-hidden />
        Nothing is charged today. You can change your mind later under Settings, Your Qmova plan.
      </p>

      {saveError && (
        <Notice tone="danger" title={created ? 'Could not save changes' : 'Could not create your workspace'}>
          {saveError}
        </Notice>
      )}

      <StepFooter
        onBack={onBack}
        nextLabel={created ? 'Continue' : 'Create my workspace'}
        loading={saving}
      />
    </form>
  );
}

