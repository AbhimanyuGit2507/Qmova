import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Coins, CreditCard, Layers, TrendingUp } from 'lucide-react';
import SuperAdminLayout from '@/components/SuperAdminLayout';
import {
  AnalyticsFilterShell,
  useDeepAnalytics,
} from '@/components/super-admin/AnalyticsFilterShell';
import { MultiSeriesChart } from '@/components/super-admin/MultiSeriesChart';
import { formatMajorMoney, formatUsdCost } from '@/lib/super-admin';
import {
  Badge,
  MetricTile,
  PageHeader,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
} from '@/components/ui';

export default function SuperAdminAnalyticsEconomicsPage() {
  const { filters, updateFilters, querySuffix, data, isLoading, isFetching, refetch } =
    useDeepAnalytics();

  const timeseries = data?.timeseries || [];
  const prevSeries = data?.previousPeriodTimeseries || [];
  const econ = data?.economics || {
    reportingCurrency: 'ZAR',
    usdToReportingRate: 18.5,
    revenueTotalMajor: 0,
    prevRevenueTotalMajor: 0,
    spendTotalUsd: 0,
    spendTotalMajor: 0,
    netMarginMajor: 0,
    marginPct: 0,
    perFeatureCost: [],
    perPlanEconomics: [],
    perTenantEconomics: [],
  };

  return (
    <SuperAdminLayout
      pageTitle="Revenue & Unit Costs"
      breadcrumbs={[
        { label: 'Analytics', href: '/super-admin/analytics' },
        { label: 'Revenue & Unit Costs' },
      ]}
    >
      <Head>
        <title>Revenue &amp; Unit Economics | Super Admin</title>
      </Head>

      <div className="space-y-6">
        <PageHeader
          title="Revenue & Unit Expenditure"
          description="Analyze subscription revenue against external WhatsApp, email, and AI API costs per feature, plan tier, and tenant."
        />

        <AnalyticsFilterShell
          filters={filters}
          updateFilters={updateFilters}
          querySuffix={querySuffix}
          availableFilters={data?.range?.availableFilters}
          isFetching={isFetching}
          onRefresh={() => refetch()}
        />

        {/* Unit Economics KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <MetricTile
            label={`Subscription Revenue (${econ.reportingCurrency})`}
            value={isLoading ? '—' : formatMajorMoney(econ.revenueTotalMajor, econ.reportingCurrency)}
            sublabel={`Prev window: ${formatMajorMoney(econ.prevRevenueTotalMajor, econ.reportingCurrency)}`}
            icon={<CreditCard />}
            tone="success"
          />
          <MetricTile
            label="External API Spend (USD)"
            value={isLoading ? '—' : formatUsdCost(econ.spendTotalUsd)}
            sublabel={`≈ ${formatMajorMoney(econ.spendTotalMajor, econ.reportingCurrency)} @ ${econ.usdToReportingRate}`}
            icon={<Coins />}
            tone="warning"
          />
          <MetricTile
            label={`Net Platform Margin (${econ.reportingCurrency})`}
            value={isLoading ? '—' : formatMajorMoney(econ.netMarginMajor, econ.reportingCurrency)}
            sublabel={`Gross margin rate: ${econ.marginPct}%`}
            icon={<TrendingUp />}
            tone={econ.netMarginMajor >= 0 ? 'primary' : 'danger'}
          />
          <MetricTile
            label="Cost Drivers Tracked"
            value={econ.perFeatureCost.length}
            sublabel="WhatsApp Meta/Evo, SES, Gemini AI, Push"
            icon={<Layers />}
          />
        </div>

        {/* Multi-Series Revenue vs Spend Comparison */}
        <SectionCard>
          <SectionCardHeader
            title="Revenue vs Expenditure Trajectory"
            description="Compare collected subscription revenue against itemized service expenditure on the same chart."
          />
          <SectionCardBody>
            {isLoading ? (
              <div className="h-[320px] rounded-xl bg-surface-container animate-pulse" />
            ) : (
              <MultiSeriesChart
                data={timeseries}
                previousData={prevSeries}
                height={320}
                previousCompareKey="revenueMajor"
                series={[
                  {
                    key: 'revenueMajor',
                    label: `Revenue (${econ.reportingCurrency})`,
                    color: '#10b981',
                    type: 'bar',
                    defaultVisible: true,
                    formatValue: (v) => formatMajorMoney(v, econ.reportingCurrency),
                  },
                  {
                    key: 'totalSpendMajor',
                    label: `Total Infra Cost (${econ.reportingCurrency})`,
                    color: '#ef4444',
                    type: 'area',
                    defaultVisible: true,
                    formatValue: (v) => formatMajorMoney(v, econ.reportingCurrency),
                  },
                  {
                    key: 'whatsappCostUsd',
                    label: 'WhatsApp Meta (USD)',
                    color: '#0ea5e9',
                    type: 'line',
                    axis: 'right',
                    defaultVisible: false,
                    formatValue: (v) => formatUsdCost(v),
                  },
                  {
                    key: 'aiCostUsd',
                    label: 'AI Copilot (USD)',
                    color: '#8b5cf6',
                    type: 'line',
                    axis: 'right',
                    defaultVisible: false,
                    formatValue: (v) => formatUsdCost(v),
                  },
                  {
                    key: 'emailCostUsd',
                    label: 'Email SES (USD)',
                    color: '#f59e0b',
                    type: 'line',
                    axis: 'right',
                    defaultVisible: false,
                    formatValue: (v) => formatUsdCost(v),
                  },
                ]}
              />
            )}
          </SectionCardBody>
        </SectionCard>

        {/* Feature Expenditure + Plan Margin Tables */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SectionCard>
            <SectionCardHeader
              title="Expenditure per Feature & Service"
              description="Direct metered usage cost broken down by external provider channel."
            />
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Cost per feature">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Feature / Provider</th>
                    <th className="px-4 py-2.5 font-medium text-right">Volume</th>
                    <th className="px-4 py-2.5 font-medium text-right">Cost (USD)</th>
                    <th className="px-4 py-2.5 font-medium text-right">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {econ.perFeatureCost.map((f) => (
                    <tr key={f.feature}>
                      <td className="px-4 py-2.5 font-medium text-on-surface">{f.feature}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-on-surface-variant tabular-nums">
                        {f.usageCount.toLocaleString()} <span className="text-[11px]">{f.unit}</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold text-on-surface tabular-nums">
                        {formatUsdCost(f.costUsd)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono text-on-surface-variant tabular-nums">
                        {f.sharePct}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>

          <SectionCard>
            <SectionCardHeader
              title="Unit Economics per Subscription Plan"
              description="Identifies plan tiers with negative margins or disproportionate API burn."
            />
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Economics per plan">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Plan</th>
                    <th className="px-4 py-2.5 font-medium text-right">Tenants</th>
                    <th className="px-4 py-2.5 font-medium text-right">Revenue</th>
                    <th className="px-4 py-2.5 font-medium text-right">Spend</th>
                    <th className="px-4 py-2.5 font-medium text-right">Net Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {econ.perPlanEconomics.map((p) => (
                    <tr key={p.planName}>
                      <td className="px-4 py-2.5 font-medium text-on-surface">
                        {p.planName}
                        <span className="block text-[11px] text-on-surface-variant">
                          Avg cost/tenant: {formatMajorMoney(p.avgCostPerTenantMajor, econ.reportingCurrency)}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{p.subscribers}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-success">
                        {formatMajorMoney(p.revenueMajor, econ.reportingCurrency)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-warning">
                        {formatMajorMoney(p.spendMajor, econ.reportingCurrency)}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                        <span className={p.netMarginMajor >= 0 ? 'text-on-surface' : 'text-danger'}>
                          {formatMajorMoney(p.netMarginMajor, econ.reportingCurrency)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>

        {/* Per-Tenant Expenditure & Margin Leaderboard */}
        <SectionCard>
          <SectionCardHeader
            title="Per-Tenant Cost & Margin Breakdown"
            description="Revenue collected vs WhatsApp, email, and Copilot AI API expenditure for each business."
          />
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Per-tenant cost and revenue">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Business</th>
                  <th className="px-4 py-2.5 font-medium">Plan &amp; Country</th>
                  <th className="px-4 py-2.5 font-medium text-right">WA Cost</th>
                  <th className="px-4 py-2.5 font-medium text-right">AI + Email Cost</th>
                  <th className="px-4 py-2.5 font-medium text-right">Total Spend ({econ.reportingCurrency})</th>
                  <th className="px-4 py-2.5 font-medium text-right">Revenue ({econ.reportingCurrency})</th>
                  <th className="px-4 py-2.5 font-medium text-right">Net Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {econ.perTenantEconomics.map((row) => (
                  <tr key={row.tenantId} className="hover:bg-surface-container-low/60 transition-colors">
                    <td className="px-4 py-2.5">
                      <Link href={`/super-admin/tenants/${row.tenantId}`} className="font-semibold text-on-surface hover:text-primary">
                        {row.name}
                      </Link>
                      <div className="text-[11px] text-on-surface-variant">
                        {row.visitsCount} visits · {row.whatsappMessages} WA msgs
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge tone="neutral" size="sm">{row.planName}</Badge>{' '}
                      <Badge tone="neutral" size="sm">{row.country}</Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-on-surface-variant">
                      {formatUsdCost(row.whatsappCostUsd)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-on-surface-variant">
                      {formatUsdCost((row.aiCostUsd || 0) + (row.emailCostUsd || 0))}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-warning">
                      {formatMajorMoney(row.totalSpendMajor, econ.reportingCurrency)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-success">
                      {formatMajorMoney(row.revenueMajor, econ.reportingCurrency)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                      <span className={row.netMarginMajor >= 0 ? 'text-on-surface' : 'text-danger'}>
                        {formatMajorMoney(row.netMarginMajor, econ.reportingCurrency)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    </SuperAdminLayout>
  );
}
