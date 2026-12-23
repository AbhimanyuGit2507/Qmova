import React from 'react';
import { usePlan, PlanFeatures } from '../../hooks/usePlan';
import { PlanUnknown } from './PlanUnknown';
import { useAuth } from '../AuthContext';
import { Lock } from 'lucide-react';
import Link from 'next/link';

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
    <div className="relative w-full rounded-2xl overflow-hidden bg-white dark:bg-zinc-950 border border-gray-200 dark:border-white/10 p-8 sm:p-12 flex flex-col items-center justify-center text-center">
      <div className="w-16 h-16 bg-gray-100 dark:bg-white/5 rounded-full flex items-center justify-center mb-6">
        <Lock className="w-8 h-8 text-gray-400 dark:text-zinc-500" />
      </div>
      <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">
        {featureName} Not Available
      </h3>
      <p className="text-gray-500 dark:text-zinc-400 max-w-md mb-8">
        {description || `This feature is not included in your current plan. Upgrade your subscription to unlock ${featureName} and other premium features.`}
      </p>
      {user?.role === 'ADMIN' || user?.role === 'OWNER' ? (
        <Link 
          href="/dashboard/settings/billing" 
          className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-xl transition-colors shadow-sm"
        >
          View Plans & Upgrade
        </Link>
      ) : (
        <p className="text-sm font-medium text-indigo-600 dark:text-indigo-400">
          Please contact your administrator to upgrade.
        </p>
      )}
    </div>
  );
}
