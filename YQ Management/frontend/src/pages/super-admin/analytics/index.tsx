import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import {
  Activity,
  Building2,
  Clock,
  Globe,
  Layers,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import SuperAdminLayout from '@/components/SuperAdminLayout';
import {
  AnalyticsFilterShell,
  useDeepAnalytics,
} from '@/components/super-admin/AnalyticsFilterShell';
import { MultiSeriesChart } from '@/components/super-admin/MultiSeriesChart';
import {
  Badge,
  EmptyState,
  MetricTile,
  PageHeader,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
} from '@/components/ui';

export default function SuperAdminAnalyticsUsagePage() {
  const { filters, updateFilters, querySuffix, data, isLoading, isFetching, refetch } =
    useDeepAnalytics();

  const overview = data?.overview;
  const timeseries = data?.timeseries || [];
  const prevSeries = data?.previousPeriodTimeseries || [];
  const traffic = data?.traffic || { bySource: [], topServices: [], spikes: [] };
  const waitTimes = data?.waitTimes;
  const gWait = waitTimes?.global;

  return (
    <SuperAdminLayout
      pageTitle="Usage & Wait Times"
      breadcrumbs={[{ label: 'Analytics' }, { label: 'Usage & Wait Times' }]}
    >
      <Head>
        <title>Usage &amp; Wait Times | Super Admin Analytics</title>
      </Head>

      <div className="space-y-6">
        <PageHeader
          title="Platform Usage & Wait Times"
          description="Monitor active tenants and staff, customer-facing portal traffic, usage spikes, top services, and wait duration distributions."
        />

        <AnalyticsFilterShell
          filters={filters}
          updateFilters={updateFilters}
          querySuffix={querySuffix}
          availableFilters={data?.range?.availableFilters}
          isFetching={isFetching}
          onRefresh={() => refetch()}
        />

        {/* Core Usage & Wait Time KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3.5">
          <MetricTile
            label="Active Tenants"
            value={isLoading ? '—' : `${overview?.activeTenants ?? 0} / ${overview?.matchedTenants ?? 0}`}
            sublabel={`Prev window: ${overview?.prevActiveTenants ?? 0}`}
            icon={<Building2 />}
            tone="primary"
          />
          <MetricTile
            label="Active Staff"
            value={isLoading ? '—' : `${overview?.activeStaffInPeriod ?? 0}`}
            sublabel={`Total roster: ${overview?.totalStaffProfiles ?? 0}`}
            icon={<Users />}
          />
          <MetricTile
            label="Customer-Side Visits"
            value={isLoading ? '—' : (overview?.customerSideVisits ?? 0).toLocaleString()}
            sublabel={`${overview?.customerPortalSharePct ?? 0}% of total visits`}
            icon={<Globe />}
            tone="success"
          />
          <MetricTile
            label="Total Visits & Bookings"
            value={isLoading ? '—' : (overview?.totalVisits ?? 0).toLocaleString()}
            sublabel={`${overview?.appointments ?? 0} scheduled · ${overview?.completionRatePct ?? 0}% completed`}
            icon={<Activity />}
          />
          <MetricTile
            label="Wait Time (Mean / Med)"
            value={isLoading ? '—' : `${gWait?.mean ?? 0}m / ${gWait?.median ?? 0}m`}
            sublabel={`P95: ${gWait?.p95 ?? 0}m · Peak: ${gWait?.max ?? 0}m`}
            icon={<Clock />}
            tone="warning"
          />
          <MetricTile
            label="SLA & Usage Spikes"
            value={isLoading ? '—' : `${overview?.slaComplianceRatePct ?? 100}% SLA`}
            sublabel={`${overview?.usageSpikesCount ?? 0} spike periods flagged`}
            icon={<ShieldCheck />}
          />
        </div>

        {/* Multi-Series Comparison Chart */}
        <SectionCard>
          <SectionCardHeader
            title="Traffic, Workforce & Wait Time Trends"
            description="Toggle multiple series to compare customer self-serve traffic, staff-handled visits, active workspaces, and wait times together."
            icon={<TrendingUp />}
          />
          <SectionCardBody>
            {isLoading ? (
              <div className="h-[320px] rounded-xl bg-surface-container animate-pulse" />
            ) : (
              <MultiSeriesChart
                data={timeseries}
                previousData={prevSeries}
                height={320}
                previousCompareKey="totalVisits"
                series={[
                  { key: 'customerSideVisits', label: 'Customer Portal Visits', color: '#0ea5e9', type: 'area', defaultVisible: true },
                  { key: 'staffSideVisits', label: 'Staff / Desk Visits', color: '#8b5cf6', type: 'line', defaultVisible: true },
                  { key: 'appointments', label: 'Scheduled Bookings', color: '#10b981', type: 'line', defaultVisible: false },
                  { key: 'activeTenants', label: 'Active Tenants', color: '#f59e0b', type: 'bar', axis: 'right', defaultVisible: false },
                  { key: 'activeStaff', label: 'Active Staff', color: '#ec4899', type: 'line', axis: 'right', defaultVisible: false },
                  { key: 'avgWaitMins', label: 'Avg Wait (m)', color: '#ef4444', type: 'line', axis: 'right', defaultVisible: false },
                ]}
              />
            )}
          </SectionCardBody>
        </SectionCard>

        {/* Source Mix & Flagged Usage Spikes */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SectionCard>
            <SectionCardHeader
              title="Customer Portal vs Staff Check-In Channels"
              description="Exact entry channels driving visits across filtered businesses."
            />
            <SectionCardBody className="space-y-3">
              {traffic.bySource.length === 0 ? (
                <EmptyState title="No visit channel data in selected window" />
              ) : (
                traffic.bySource.map((src) => (
                  <div key={src.source} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 font-medium text-on-surface">
                        <span>{src.source.replace(/_/g, ' ')}</span>
                        <Badge
                          tone={src.category === 'customer_portal' ? 'info' : 'neutral'}
                          size="sm"
                        >
                          {src.category === 'customer_portal' ? 'Customer Portal' : 'Staff Desk'}
                        </Badge>
                      </span>
                      <span className="font-mono text-on-surface-variant tabular-nums">
                        {src.count.toLocaleString()} ({src.sharePct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-surface-container overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          src.category === 'customer_portal' ? 'bg-primary' : 'bg-on-surface-variant/60'
                        }`}
                        style={{ width: `${Math.min(100, src.sharePct)}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </SectionCardBody>
          </SectionCard>

          <SectionCard>
            <SectionCardHeader
              title="Detected Traffic & Usage Spikes"
              description="Periods exceeding >1.5 standard deviations above period baseline."
            />
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Usage spikes">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-2 font-medium">Period</th>
                    <th className="px-4 py-2 font-medium text-right">Total Visits</th>
                    <th className="px-4 py-2 font-medium text-right">Customer Portal</th>
                    <th className="px-4 py-2 font-medium text-right">Baseline / Z</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {traffic.spikes.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-on-surface-variant">
                        Traffic remains steady — no abnormal usage spikes detected.
                      </td>
                    </tr>
                  ) : (
                    traffic.spikes.map((sp) => (
                      <tr key={sp.dateKey}>
                        <td className="px-4 py-2.5 font-medium text-on-surface">{sp.label}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-warning tabular-nums">
                          {sp.totalVisits.toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-on-surface-variant tabular-nums">
                          {sp.customerSideVisits.toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-on-surface-variant tabular-nums">
                          {sp.baselineMean} (z={sp.zScore})
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>

        {/* Most Used Services */}
        <SectionCard>
          <SectionCardHeader
            title="Most Used Services Across Platform"
            description="Ranked service offerings by queue visits and appointment volume."
            icon={<Layers />}
          />
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Most used services">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Service Name</th>
                  <th className="px-4 py-2.5 font-medium text-right">Businesses</th>
                  <th className="px-4 py-2.5 font-medium text-right">Visits</th>
                  <th className="px-4 py-2.5 font-medium text-right">Appointments</th>
                  <th className="px-4 py-2.5 font-medium text-right">Completed</th>
                  <th className="px-4 py-2.5 font-medium text-right">Avg / Peak Wait</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {traffic.topServices.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-on-surface-variant">
                      No service usage recorded in this window.
                    </td>
                  </tr>
                ) : (
                  traffic.topServices.map((svc) => (
                    <tr key={svc.name} className="hover:bg-surface-container-low/60 transition-colors">
                      <td className="px-4 py-2.5 font-medium text-on-surface">{svc.name}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-on-surface-variant">
                        {svc.uniqueTenantsCount}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-on-surface">
                        {svc.visitsCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-on-surface-variant">
                        {svc.appointmentsCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-on-surface-variant">
                        {svc.completedCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-on-surface">
                        {svc.avgWaitMins}m / <span className="text-warning">{svc.peakWaitMins}m</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>

        {/* Per-Tenant Wait Time Distribution & Highest Wait Outliers */}
        <SectionCard>
          <SectionCardHeader
            title="Wait Times by Business (Highest Wait Leaderboard)"
            description="Sorted descending by peak wait time to highlight operational bottlenecks across tenants."
            icon={<Clock />}
          />
          <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Per-tenant wait times">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Business</th>
                  <th className="px-4 py-2.5 font-medium">Industry / Country</th>
                  <th className="px-4 py-2.5 font-medium text-right">Visits</th>
                  <th className="px-4 py-2.5 font-medium text-right">Mean Wait</th>
                  <th className="px-4 py-2.5 font-medium text-right">Median (P50)</th>
                  <th className="px-4 py-2.5 font-medium text-right">P95 Wait</th>
                  <th className="px-4 py-2.5 font-medium text-right">Highest (Peak)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(waitTimes?.perTenant || []).length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-on-surface-variant">
                      No timed queue visits available for this period.
                    </td>
                  </tr>
                ) : (
                  (waitTimes?.perTenant || []).map((row) => (
                    <tr key={row.tenantId} className="hover:bg-surface-container-low/60 transition-colors">
                      <td className="px-4 py-2.5">
                        <Link
                          href={`/super-admin/tenants/${row.tenantId}`}
                          className="font-semibold text-on-surface hover:text-primary"
                        >
                          {row.name}
                        </Link>
                      </td>
                      <td className="px-4 py-2.5 text-on-surface-variant">
                        {row.industry} · <Badge tone="neutral" size="sm">{row.country}</Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-on-surface-variant">
                        {row.visitsCount.toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-on-surface">
                        {row.avgWaitMins} min
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-on-surface-variant">
                        {row.medianWaitMins} min
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-warning">
                        {row.p95WaitMins} min
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-danger">
                        {row.maxWaitMins} min
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>
      </div>
    </SuperAdminLayout>
  );
}
