import React from 'react';
import Head from 'next/head';
import { Building2, Globe, Layers } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import SuperAdminLayout from '@/components/SuperAdminLayout';
import {
  AnalyticsFilterShell,
  useDeepAnalytics,
} from '@/components/super-admin/AnalyticsFilterShell';
import { formatMajorMoney } from '@/lib/super-admin';
import {
  Badge,
  MetricTile,
  PageHeader,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
} from '@/components/ui';

export default function SuperAdminAnalyticsSegmentsPage() {
  const { filters, updateFilters, querySuffix, data, isLoading, isFetching, refetch } =
    useDeepAnalytics();

  const segments = data?.segments || { byIndustry: [], bySubIndustry: [], byCountry: [] };
  const reportingCurrency = data?.economics?.reportingCurrency || 'ZAR';

  return (
    <SuperAdminLayout
      pageTitle="Industries & Geography"
      breadcrumbs={[
        { label: 'Analytics', href: '/super-admin/analytics' },
        { label: 'Industries & Geography' },
      ]}
    >
      <Head>
        <title>Industries &amp; Geo | Super Admin Analytics</title>
      </Head>

      <div className="space-y-6">
        <PageHeader
          title="Industries, Sub-Industries & Country Geo"
          description="Compare platform adoption, visits, WhatsApp volume, wait times, and revenue across countries and business verticals."
        />

        <AnalyticsFilterShell
          filters={filters}
          updateFilters={updateFilters}
          querySuffix={querySuffix}
          availableFilters={data?.range?.availableFilters}
          isFetching={isFetching}
          onRefresh={() => refetch()}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <MetricTile
            label="Countries Represented"
            value={isLoading ? '—' : segments.byCountry.length}
            sublabel="Resolved from workspace country & phones"
            icon={<Globe />}
            tone="primary"
          />
          <MetricTile
            label="Industry Verticals"
            value={isLoading ? '—' : segments.byIndustry.length}
            sublabel="Broad industry categories"
            icon={<Building2 />}
          />
          <MetricTile
            label="Sub-Industries Active"
            value={isLoading ? '—' : segments.bySubIndustry.length}
            sublabel="Specialized workflow archetypes"
            icon={<Layers />}
          />
        </div>

        {/* Geo Country Comparison Bar Chart + Table */}
        <SectionCard>
          <SectionCardHeader
            title="Geolocation Breakdown by Country"
            description="Tenants, staff count, customer visits, wait times, and revenue grouped by country."
            icon={<Globe />}
          />
          <SectionCardBody className="space-y-6">
            {segments.byCountry.length > 0 && (
              <div className="h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={segments.byCountry} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--on-surface-variant)' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--on-surface-variant)' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--card)',
                        borderColor: 'var(--border)',
                        borderRadius: '10px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="visitsCount" name="Visits" fill="#0ea5e9" radius={[4, 4, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="whatsappMessages" name="WhatsApp Msgs" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Country breakdown">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Country</th>
                    <th className="px-4 py-2.5 font-medium text-right">Tenants (Active)</th>
                    <th className="px-4 py-2.5 font-medium text-right">Staff</th>
                    <th className="px-4 py-2.5 font-medium text-right">Visits (Portal)</th>
                    <th className="px-4 py-2.5 font-medium text-right">Avg / Peak Wait</th>
                    <th className="px-4 py-2.5 font-medium text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {segments.byCountry.map((row) => (
                    <tr
                      key={row.key}
                      onClick={() => updateFilters({ country: filters.country === row.key ? 'ALL' : row.key })}
                      className="cursor-pointer hover:bg-surface-container-low/60 transition-colors"
                    >
                      <td className="px-4 py-2.5 font-medium text-on-surface">
                        <Badge tone="neutral" size="sm" className="mr-2">{row.key}</Badge>
                        {row.label}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {row.tenantsCount} <span className="text-on-surface-variant">({row.activeTenantsCount})</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.staffCount}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {row.visitsCount.toLocaleString()} <span className="text-on-surface-variant">({row.customerSideVisits})</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                        {row.avgWaitMins}m / <span className="text-warning">{row.peakWaitMins}m</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-success">
                        {formatMajorMoney(row.revenueMajor, reportingCurrency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCardBody>
        </SectionCard>

        {/* Industry & Sub-Industry Tables */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SectionCard>
            <SectionCardHeader
              title="By Broad Industry"
              description="Click an industry row to filter platform telemetry globally."
            />
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Industry vertical stats">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Industry</th>
                    <th className="px-4 py-2.5 font-medium text-right">Tenants</th>
                    <th className="px-4 py-2.5 font-medium text-right">Visits</th>
                    <th className="px-4 py-2.5 font-medium text-right">Avg Wait</th>
                    <th className="px-4 py-2.5 font-medium text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {segments.byIndustry.map((row) => (
                    <tr
                      key={row.key}
                      onClick={() => updateFilters({ industry: filters.industry === row.key ? 'all' : row.key })}
                      className="cursor-pointer hover:bg-surface-container-low/60 transition-colors"
                    >
                      <td className="px-4 py-2.5 font-medium text-on-surface">{row.label}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.tenantsCount}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.visitsCount.toLocaleString()}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.avgWaitMins}m</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-success">
                        {formatMajorMoney(row.revenueMajor, reportingCurrency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>

          <SectionCard>
            <SectionCardHeader
              title="By Sub-Industry Specialization"
              description="Granular business archetypes (GP, dental, QSR, salon, branch banking, etc.)."
            />
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Sub-industry stats">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Sub-Industry</th>
                    <th className="px-4 py-2.5 font-medium text-right">Tenants</th>
                    <th className="px-4 py-2.5 font-medium text-right">Visits</th>
                    <th className="px-4 py-2.5 font-medium text-right">WA Msgs</th>
                    <th className="px-4 py-2.5 font-medium text-right">Peak Wait</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {segments.bySubIndustry.map((row) => (
                    <tr
                      key={row.key}
                      onClick={() => updateFilters({ subIndustry: filters.subIndustry === row.key ? 'all' : row.key })}
                      className="cursor-pointer hover:bg-surface-container-low/60 transition-colors"
                    >
                      <td className="px-4 py-2.5 font-medium text-on-surface">{row.label}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.tenantsCount}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.visitsCount.toLocaleString()}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.whatsappMessages.toLocaleString()}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-warning">{row.peakWaitMins}m</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      </div>
    </SuperAdminLayout>
  );
}
