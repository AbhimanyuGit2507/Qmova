import React from 'react';
import { usePlan, PlanFeatures } from '../../hooks/usePlan';
import { PlanUnknown } from './PlanUnknown';
import { useAuth } from '../AuthContext';
import { Lock } from 'lucide-react';
import Link from 'next/link';
import { plansWithFeature } from '../billing/plan-display';

interface FeatureGuardProps {
  featureKey: keyof PlanFeatures;
  featureName: string;
  description?: string;
  children: React.ReactNode;
  /** Shown instead of the full-size lock panel when the plan lacks the feature. */
  fallback?: React.ReactNode;
}

export function FeatureGuard({ featureKey, featureName, description, children, fallback }: FeatureGuardProps) {
  const { user, loading: authLoading } = useAuth();
  const plan = usePlan();

  if (authLoading || plan.isLoading) {
    if (fallback !== undefined) return null;
    return (
      <div className="w-full rounded-2xl border border-gray-200 dark:border-white/10 bg-white dark:bg-zinc-950 p-8 sm:p-12 animate-pulse">
        <div className="mx-auto mb-4 h-12 w-12 rounded-full bg-gray-200 dark:bg-white/10" />
        <div className="mx-auto mb-2 h-5 w-48 rounded bg-gray-200 dark:bg-white/10" />
        <div className="mx-auto h-4 w-72 rounded bg-gray-100 dark:bg-white/5" />
      </div>
    );
  }

  // Super admins bypass feature flags
  const isSuperAdmin = user?.role === 'SUPER_ADMIN' || (process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL && user?.email?.toLowerCase() === process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL.toLowerCase());
  
  if (isSuperAdmin || plan.isFeatureEnabled(featureKey)) {
    return <>{children}</>;
  }

  if (fallback !== undefined) return <>{fallback}</>;
  if (plan.isUnknown) return <PlanUnknown onRetry={plan.retry} />;

  return (
    <div className="flex w-full flex-col items-center rounded-2xl border border-border bg-card p-8 text-center sm:p-12">
      <span className="mb-5 flex size-14 items-center justify-center rounded-full bg-surface-container">
        <Lock className="size-6 text-on-surface-variant" aria-hidden />
      </span>
      <h2 className="mb-2 text-xl font-semibold text-on-surface">{featureName}: not in your plan</h2>
      <p className="mb-6 max-w-md text-on-surface-variant">
        {description && `${description} `}
        {plansWithFeature(String(featureKey)) || 'Choose a bigger plan to use this.'}
      </p>
      {user?.role === 'ADMIN' || user?.role === 'OWNER' ? (
        <Link
          href="/dashboard/settings/billing"
          className="inline-flex min-h-11 items-center rounded-xl bg-primary px-6 font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          See plans
        </Link>
      ) : (
        <p className="text-sm font-medium text-primary">Ask the owner of your business to choose a bigger plan.</p>
      )}
    </div>
  );
}
