import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  type CanonicalPlanTier,
  type PlanFeatures as SharedPlanFeatures,
  normalizePlanLimits,
  resolvePlanTier,
} from '@yq/shared';
import { fetchApi } from '../lib/api';
import { useAuth } from '../components/AuthContext';

export type PlanStatus = 'TRIAL' | 'ACTIVE' | 'PENDING_PAYMENT' | 'CANCELLED' | 'EXPIRED' | 'PAST_DUE';

export interface PlanLimits {
  maxServices: number;
  maxQueues: number;
  maxTokens: number; // daily allowance
  maxLocations: number;
  maxMembers: number;
  trialTotalCap: number | null;
  maxJourneyStages: number | null;
}

export type PlanFeatures = SharedPlanFeatures;

export interface UsePlanResult {
  status: PlanStatus | null;
  planName: string | null;
  planTier: 'free' | 'standard' | 'pro' | 'enterprise' | null;
  canonicalTier: CanonicalPlanTier | null;
  isTrialActive: boolean;
  trialDaysLeft: number;
  limits: PlanLimits;
  features: PlanFeatures;
  usage: {
    queues: number;
    tokensToday: number;
    tokensThisMonth: number;
    locations: number;
    services: number;
    members: number;
  };
  frozenCounts: { queues: number; locations: number; services: number; members: number };
  trialPermanentlyUsed: boolean;
  isFeatureEnabled: (key: keyof PlanFeatures) => boolean;
  isAtQueueLimit: boolean;
  isAtServiceLimit: boolean;
  isAtLocationLimit: boolean;
  isAtTokenLimit: boolean;
  isAtMemberLimit: boolean;
  queueUsagePct: number;
  serviceUsagePct: number;
  locationUsagePct: number;
  tokenUsagePct: number;
  memberUsagePct: number;
  subscriptionEndDate: Date | null;
  isLoading: boolean;
  canAccess: boolean; // false when expired/cancelled
  /** The plan could not be loaded, so nothing may be said about it. */
  isUnknown: boolean;
  retry: () => void;
  hasNoPlan: boolean; // true when status === null and user has a tenantId (needs to pick a plan)
}

function toLegacyTier(canonical: CanonicalPlanTier): UsePlanResult['planTier'] {
  if (canonical === 'enterprise') return 'enterprise';
  if (canonical === 'plus' || canonical === 'growth') return 'pro';
  if (canonical === 'basic') return 'standard';
  return 'free';
}

export function usePlan(): UsePlanResult {
  const { user, loading: authLoading } = useAuth();
  const isAuthed = Boolean(user);

  const { data: sub, isLoading: subLoading, refetch } = useQuery({
    queryKey: ['billing-subscription'],
    queryFn: () => fetchApi('/billing/subscriptions/current'),
    enabled: isAuthed,
    staleTime: 60_000,
    retry: false,
  });

  const { data: queues = [] } = useQuery({
    queryKey: ['queues'],
    queryFn: () => fetchApi('/queue'),
    enabled: isAuthed,
    staleTime: 30_000,
  });

  const { data: visits = [] } = useQuery({
    queryKey: ['visits-today-fallback'],
    queryFn: () => fetchApi('/visits?limit=200').then((res: AnyFixMe) => res.data || res),
    enabled: isAuthed && sub?.liveUsage?.tokensToday === undefined,
    staleTime: 30_000,
  });

  const { data: locations = [] } = useQuery({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
    enabled: isAuthed,
    staleTime: 30_000,
  });

  const { data: services = [] } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service'),
    enabled: isAuthed,
    staleTime: 30_000,
  });

  const { data: members = [] } = useQuery({
    queryKey: ['staff'], // the queryKey used in team.tsx for users
    queryFn: () => fetchApi('/users'),
    enabled: isAuthed,
    staleTime: 30_000,
  });

  return useMemo((): UsePlanResult => {
    const rawStatus = (sub?.status as PlanStatus) ?? null;
    const isTrialExpired =
      rawStatus === 'TRIAL' &&
      Boolean(sub?.trialEndDate && new Date(sub.trialEndDate) <= new Date());
    const status: PlanStatus | null = isTrialExpired ? 'EXPIRED' : rawStatus;
    const canAccess =
      (status === null ||
        status === 'TRIAL' ||
        status === 'ACTIVE' ||
        status === 'PAST_DUE' ||
        status === 'PENDING_PAYMENT') &&
      !isTrialExpired;
    const plan = sub?.plan;
    const planNameRaw: string | null = plan?.name ?? null;
    const planName: string | null = canAccess ? planNameRaw : 'Free';
    const canonicalTier: CanonicalPlanTier | null = canAccess
      ? resolvePlanTier(planNameRaw, plan?.type)
      : 'basic';
    const planTier = canAccess ? toLegacyTier(canonicalTier) : 'free';

    const customLimits = (sub?.metadata as AnyFixMe)?.customLimits || {};
    const mergedRawLimits = {
      ...(typeof plan?.limits === 'string' ? JSON.parse(plan.limits) : plan?.limits || {}),
      ...(sub?.effectiveLimits || {}),
      ...customLimits,
    };
    const norm = normalizePlanLimits(mergedRawLimits, plan);
    const limits: PlanLimits = {
      maxServices: norm.maxServices,
      maxQueues: norm.maxQueues,
      maxTokens: norm.maxTokens,
      maxLocations: norm.maxLocations,
      maxMembers: norm.maxStaff,
      trialTotalCap: norm.trialTotalCap ?? null,
      maxJourneyStages: norm.maxJourneyStages ?? null,
    };

    const rawFeatures = plan?.features;
    const parsedFeatures = typeof rawFeatures === 'string' ? JSON.parse(rawFeatures) : rawFeatures;
    const customFeatures = (sub?.metadata as AnyFixMe)?.customFeatures || {};
    const features: PlanFeatures = {
      ...(parsedFeatures as Partial<PlanFeatures> ?? {}),
      ...customFeatures,
      ...(sub?.effectiveFeatures || {}),
    };

    const isTrialActive = status === 'TRIAL';
    // Use trialEndDate for trial days (not currentPeriodEnd which may be overwritten on activation)
    const trialEndRaw = sub?.trialEndDate ?? sub?.currentPeriodEnd;
    const subscriptionEndDate: Date | null = sub?.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : null;
    
    let trialDaysLeft = 0;
    if (isTrialActive && trialEndRaw) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const end = new Date(trialEndRaw);
      end.setHours(0, 0, 0, 0);
      trialDaysLeft = Math.max(0, Math.round((end.getTime() - today.getTime()) / 86400000));
    }

    // Usage
    const queueCount = Array.isArray(queues) ? queues.length : 0;
    const locationCount = Array.isArray(locations) ? locations.length : 0;
    const activeServicesList = Array.isArray(services)
      ? services.filter((s: { isArchived?: boolean; name?: string }) => !s.isArchived && s.name !== 'Archived Services')
      : [];
    const serviceCount = activeServicesList.length;
    const memberCount = Array.isArray(members) ? members.filter((m: { status?: string; isInvite?: boolean; frozenByQuota?: boolean }) => m.status === 'ACTIVE' || m.isInvite).length : 0;

    const frozenQueues = Array.isArray(queues) ? queues.filter((q: { frozenByQuota?: boolean }) => q.frozenByQuota).length : 0;
    const frozenLocations = Array.isArray(locations) ? locations.filter((l: { frozenByQuota?: boolean }) => l.frozenByQuota).length : 0;
    const frozenServices = activeServicesList.filter((s: { frozenByQuota?: boolean }) => s.frozenByQuota).length;
    const frozenMembers = Array.isArray(members) ? members.filter((m: { status?: string; isInvite?: boolean; frozenByQuota?: boolean }) => m.frozenByQuota).length : 0;

    const trialPermanentlyUsed = Boolean(sub?.trialEndDate && new Date(sub.trialEndDate) < new Date()) || (status === 'EXPIRED') || Boolean(sub?.metadata?.downgradedFrom);

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    todayStart.setHours(0, 0, 0, 0);

    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    monthStart.setHours(0, 0, 0, 0);

    const tokensToday = sub?.liveUsage?.tokensToday !== undefined
      ? sub.liveUsage.tokensToday
      : Array.isArray(visits)
      ? visits.filter((v: { createdAt?: string }) => {
          if (!v.createdAt) return false;
          const d = new Date(v.createdAt);
          return !isNaN(d.getTime()) && d >= todayStart;
        }).length
      : 0;

    const tokensThisMonth = sub?.liveUsage?.tokensThisMonth !== undefined
      ? sub.liveUsage.tokensThisMonth
      : Array.isArray(visits)
      ? visits.filter((v: { createdAt?: string }) => {
          if (!v.createdAt) return false;
          const d = new Date(v.createdAt);
          return !isNaN(d.getTime()) && d >= monthStart;
        }).length
      : 0;

    const queueUsagePct = limits.maxQueues > 0 ? Math.min(100, (queueCount / Math.max(1, limits.maxQueues)) * 100) : 0;
    const serviceUsagePct = limits.maxServices > 0 ? Math.min(100, (serviceCount / Math.max(1, limits.maxServices)) * 100) : 0;
    const locationUsagePct = limits.maxLocations > 0 ? Math.min(100, (locationCount / Math.max(1, limits.maxLocations)) * 100) : 0;
    const tokenUsagePct = limits.maxTokens > 0 ? Math.min(100, (tokensToday / Math.max(1, limits.maxTokens)) * 100) : 0;
    const memberUsagePct = limits.maxMembers > 0 ? Math.min(100, (memberCount / Math.max(1, limits.maxMembers)) * 100) : 0;

    const isAtQueueLimit = queueCount >= limits.maxQueues && limits.maxQueues > 0;
    const isAtServiceLimit = serviceCount >= limits.maxServices && limits.maxServices > 0;
    const isAtLocationLimit = locationCount >= limits.maxLocations && limits.maxLocations > 0;
    const isAtTokenLimit = tokensToday >= limits.maxTokens && limits.maxTokens > 0;
    const isAtMemberLimit = memberCount >= limits.maxMembers && limits.maxMembers > 0;

    // If status is null (no subscription found — e.g. SUPER_ADMIN or API error), grant access by default.
    // Only block access when we explicitly know the subscription is EXPIRED or CANCELLED.
    // A plan we could not load is not a missing plan: only the server can say there is none.
    const hasNoPlan = status === null && sub !== undefined;

    return {
      status,
      planName,
      planTier,
      canonicalTier,
      isTrialActive,
      trialDaysLeft,
      limits,
      features,
      usage: {
        queues: queueCount,
        tokensToday,
        tokensThisMonth,
        locations: locationCount,
        services: serviceCount,
        members: memberCount,
      },
      frozenCounts: { queues: frozenQueues, locations: frozenLocations, services: frozenServices, members: frozenMembers },
      trialPermanentlyUsed,
      isFeatureEnabled: (key: keyof PlanFeatures) => Boolean(features[key] && canAccess),
      isAtQueueLimit,
      isAtServiceLimit,
      isAtLocationLimit,
      isAtTokenLimit,
      isAtMemberLimit,
      queueUsagePct,
      serviceUsagePct,
      locationUsagePct,
      tokenUsagePct,
      memberUsagePct,
      subscriptionEndDate,
      isLoading: authLoading || subLoading,
      canAccess,
      isUnknown: !authLoading && !subLoading && sub === undefined,
      retry: () => void refetch(),
      hasNoPlan,
    };
  }, [sub, queues, visits, locations, services, members, authLoading, subLoading, refetch]);
}
