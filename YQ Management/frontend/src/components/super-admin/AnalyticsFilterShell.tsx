import React, { useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import { subDays, format } from 'date-fns';
import { Activity, Coins, Globe, MessageSquare, RefreshCw } from 'lucide-react';
import { fetchApi } from '@/lib/api';
import type { SaDeepAnalytics } from '@/lib/super-admin';
import { cn } from '@/lib/utils';
import { Button, Input, Select, SelectItem } from '@/components/ui';

export type AnalyticsRangePreset = '7d' | '30d' | '90d' | '12m' | 'custom';

export interface AnalyticsFilterState {
  preset: AnalyticsRangePreset;
  startDate: string;
  endDate: string;
  granularity: 'day' | 'week' | 'month';
  industry: string;
  subIndustry: string;
  country: string;
}

const ANALYTICS_SUBPAGES = [
  { href: '/super-admin/analytics', label: 'Usage & Wait Times', icon: Activity },
  { href: '/super-admin/analytics/messaging', label: 'WhatsApp & Channels', icon: MessageSquare },
  { href: '/super-admin/analytics/economics', label: 'Revenue & Unit Costs', icon: Coins },
  { href: '/super-admin/analytics/segments', label: 'Industries & Geo', icon: Globe },
];

function computeDatesFromPreset(preset: AnalyticsRangePreset): {
  startDate: string;
  endDate: string;
  granularity: 'day' | 'week' | 'month';
} {
  const today = new Date();
  const endDate = format(today, 'yyyy-MM-dd');
  if (preset === '7d') {
    return { startDate: format(subDays(today, 6), 'yyyy-MM-dd'), endDate, granularity: 'day' };
  }
  if (preset === '90d') {
    return { startDate: format(subDays(today, 89), 'yyyy-MM-dd'), endDate, granularity: 'week' };
  }
  if (preset === '12m') {
    return { startDate: format(subDays(today, 364), 'yyyy-MM-dd'), endDate, granularity: 'month' };
  }
  return { startDate: format(subDays(today, 29), 'yyyy-MM-dd'), endDate, granularity: 'day' };
}

export function useDeepAnalytics() {
  const router = useRouter();
  const query = router.query;

  const preset = ((query.preset as AnalyticsRangePreset) || '30d');
  const defaults = useMemo(() => computeDatesFromPreset(preset), [preset]);

  const filters: AnalyticsFilterState = {
    preset,
    startDate: (query.startDate as string) || defaults.startDate,
    endDate: (query.endDate as string) || defaults.endDate,
    granularity: ((query.granularity as 'day' | 'week' | 'month') || defaults.granularity),
    industry: (query.industry as string) || 'all',
    subIndustry: (query.subIndustry as string) || 'all',
    country: (query.country as string) || 'ALL',
  };

  const updateFilters = (patch: Partial<AnalyticsFilterState>) => {
    const next: AnalyticsFilterState = { ...filters, ...patch };
    if (patch.preset && patch.preset !== 'custom') {
      const d = computeDatesFromPreset(patch.preset);
      next.startDate = d.startDate;
      next.endDate = d.endDate;
      next.granularity = patch.granularity || d.granularity;
    }
    if (patch.industry !== undefined && patch.industry !== filters.industry) {
      next.subIndustry = 'all';
    }
    router.replace(
      { pathname: router.pathname, query: { ...next } },
      undefined,
      { shallow: true },
    );
  };

  const qs = new URLSearchParams({
    startDate: filters.startDate,
    endDate: filters.endDate,
    granularity: filters.granularity,
    ...(filters.industry !== 'all' ? { industry: filters.industry } : {}),
    ...(filters.subIndustry !== 'all' ? { subIndustry: filters.subIndustry } : {}),
    ...(filters.country !== 'ALL' ? { country: filters.country } : {}),
  }).toString();

  const analyticsQuery = useQuery<SaDeepAnalytics | null>({
    queryKey: ['super-admin-deep-analytics', qs],
    queryFn: () => fetchApi<SaDeepAnalytics>(`/super-admin/analytics/deep?${qs}`),
    placeholderData: (prev) => prev,
  });

  return {
    filters,
    updateFilters,
    querySuffix: `?${new URLSearchParams({
      preset: filters.preset,
      startDate: filters.startDate,
      endDate: filters.endDate,
      granularity: filters.granularity,
      industry: filters.industry,
      subIndustry: filters.subIndustry,
      country: filters.country,
    }).toString()}`,
    ...analyticsQuery,
  };
}

interface AnalyticsFilterShellProps {
  filters: AnalyticsFilterState;
  updateFilters: (patch: Partial<AnalyticsFilterState>) => void;
  querySuffix: string;
  availableFilters?: {
    industries?: Array<{ key: string; label: string; count: number }>;
    subIndustries?: Array<{ key: string; label: string; industryKey: string; count: number }>;
    countries?: Array<{ code: string; name: string; count: number }>;
  };
  isFetching?: boolean;
  onRefresh?: () => void;
}

export function AnalyticsFilterShell({
  filters,
  updateFilters,
  querySuffix,
  availableFilters,
  isFetching,
  onRefresh,
}: AnalyticsFilterShellProps) {
  const router = useRouter();
  const industries = availableFilters?.industries || [];
  const subIndustries = (availableFilters?.subIndustries || []).filter(
    (s) => filters.industry === 'all' || s.industryKey === filters.industry,
  );
  const countries = availableFilters?.countries || [];

  return (
    <div className="space-y-3">
      {/* Sub-navigation across clean Analytics pages */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3">
        <nav aria-label="Analytics sections" className="flex items-center gap-1 overflow-x-auto">
          {ANALYTICS_SUBPAGES.map((tab) => {
            const Icon = tab.icon;
            const active = router.pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={`${tab.href}${querySuffix}`}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[0.8125rem] font-medium transition-colors',
                  active
                    ? 'bg-info-soft text-primary font-semibold'
                    : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface',
                )}
              >
                <Icon className="size-3.5" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-border bg-surface-container-low p-0.5">
            {(['7d', '30d', '90d', '12m', 'custom'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => updateFilters({ preset: p })}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium uppercase transition-colors cursor-pointer',
                  filters.preset === p
                    ? 'bg-card text-on-surface shadow-xs'
                    : 'text-on-surface-variant hover:text-on-surface',
                )}
              >
                {p}
              </button>
            ))}
          </div>

          {onRefresh && (
            <Button variant="outline" size="sm" aria-label="Refresh" onClick={onRefresh} disabled={isFetching}>
              <RefreshCw className={cn('size-3.5', isFetching && 'animate-spin')} />
            </Button>
          )}
        </div>
      </div>

      {/* Dimension Filters Bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2.5">
        {filters.preset === 'custom' && (
          <div className="flex items-center gap-2">
            <Input
              type="date"
              value={filters.startDate}
              onChange={(e) => updateFilters({ preset: 'custom', startDate: e.target.value })}
              className="h-8 w-[140px] text-xs"
            />
            <span className="text-xs text-on-surface-variant">to</span>
            <Input
              type="date"
              value={filters.endDate}
              onChange={(e) => updateFilters({ preset: 'custom', endDate: e.target.value })}
              className="h-8 w-[140px] text-xs"
            />
          </div>
        )}

        <div className="w-[125px]">
          <Select
            aria-label="Group by"
            value={filters.granularity}
            onValueChange={(v) => updateFilters({ granularity: v as 'day' | 'week' | 'month' })}
          >
            <SelectItem value="day">Daily</SelectItem>
            <SelectItem value="week">Weekly</SelectItem>
            <SelectItem value="month">Monthly</SelectItem>
          </Select>
        </div>

        <div className="min-w-[180px] flex-1 max-w-[230px]">
          <Select
            aria-label="Industry"
            value={filters.industry}
            onValueChange={(v) => updateFilters({ industry: v || 'all' })}
          >
            <SelectItem value="all">All Industries</SelectItem>
            {industries.map((ind) => (
              <SelectItem key={ind.key} value={ind.key}>
                {ind.label} ({ind.count})
              </SelectItem>
            ))}
          </Select>
        </div>

        <div className="min-w-[180px] flex-1 max-w-[230px]">
          <Select
            aria-label="Kind of business"
            value={filters.subIndustry}
            onValueChange={(v) => updateFilters({ subIndustry: v || 'all' })}
          >
            <SelectItem value="all">All Sub-Industries</SelectItem>
            {subIndustries.map((sub) => (
              <SelectItem key={sub.key} value={sub.key}>
                {sub.label} ({sub.count})
              </SelectItem>
            ))}
          </Select>
        </div>

        <div className="min-w-[150px] max-w-[200px]">
          <Select
            aria-label="Country"
            value={filters.country}
            onValueChange={(v) => updateFilters({ country: v || 'ALL' })}
          >
            <SelectItem value="ALL">All Countries</SelectItem>
            {countries.map((c) => (
              <SelectItem key={c.code} value={c.code}>
                {c.name} ({c.count})
              </SelectItem>
            ))}
          </Select>
        </div>
      </div>
    </div>
  );
}
