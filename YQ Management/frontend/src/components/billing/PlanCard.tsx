import type { ReactNode } from 'react';
import { CheckCircle2, Crown, Star, Zap } from 'lucide-react';
import { resolvePlanTier } from '@yq/shared';
import { planAudience } from '@/config/qmova-pricing';
import { cn } from '@/lib/utils';
import {
  formatMinor,
  planAmount,
  planLines,
  yearlySaving,
  type BillingInterval,
  type BillingPlan,
} from './plan-display';

function TierIcon({ plan }: { plan: BillingPlan }) {
  const tier = resolvePlanTier(plan.name, plan.type);
  if (tier === 'enterprise') return <Crown className="size-4 text-warning" />;
  if (tier === 'plus') return <Crown className="size-4 text-primary" />;
  if (tier === 'growth') return <Star className="size-4 text-info" />;
  return <Zap className="size-4 text-primary" />;
}

/** One paid plan: price, limits and extras all come from the plan itself. */
export function PlanCard({
  plan,
  interval,
  currency,
  highlight,
  badge,
  action,
}: {
  plan: BillingPlan;
  interval: BillingInterval;
  currency: string;
  highlight?: 'current' | 'picked';
  badge?: ReactNode;
  action: ReactNode;
}) {
  const amount = planAmount(plan, interval, currency);
  const saving = interval === 'yearly' ? yearlySaving(plan, currency) : 0;

  return (
    <div
      className={cn(
        'flex flex-col gap-4 rounded-xl border bg-card p-5',
        highlight === 'current'
          ? 'border-success ring-1 ring-success/30'
          : highlight === 'picked'
            ? 'border-primary ring-1 ring-primary/20'
            : 'border-border',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-surface-container">
            <TierIcon plan={plan} />
          </div>
          <h3 className="text-sm font-semibold text-on-surface">{plan.name}</h3>
        </div>
        {badge}
      </div>

      {plan.description && (
        <p className="text-xs text-on-surface-variant">{planAudience({ ...plan, description: plan.description })}</p>
      )}

      <div>
        {amount === null ? (
          <p className="text-sm text-on-surface-variant">The price is shown at checkout</p>
        ) : (
          <p className="flex items-baseline gap-1">
            <span className="text-2xl font-semibold tracking-tight tabular-nums text-on-surface">
              {formatMinor(amount, currency)}
            </span>
            <span className="text-xs text-on-surface-variant">
              /{interval === 'yearly' ? 'year' : 'month'}
            </span>
          </p>
        )}
        {saving > 0 && (
          <p className="mt-0.5 text-xs font-medium text-success">
            Save {saving}% by paying yearly
          </p>
        )}
      </div>

      {action}

      <ul className="space-y-1.5 border-t border-border pt-3.5 text-xs text-on-surface">
        {planLines(plan).map((line) => (
          <li key={line} className="flex items-center gap-2">
            <CheckCircle2 className="size-3.5 shrink-0 text-success" />
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}
