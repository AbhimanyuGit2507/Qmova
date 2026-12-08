import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { Bell, Mail, MessageSquare, Send } from 'lucide-react';
import SuperAdminLayout from '@/components/SuperAdminLayout';
import {
  AnalyticsFilterShell,
  useDeepAnalytics,
} from '@/components/super-admin/AnalyticsFilterShell';
import { MultiSeriesChart } from '@/components/super-admin/MultiSeriesChart';
import { formatUsdCost } from '@/lib/super-admin';
import {
  Badge,
  MetricTile,
  PageHeader,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
} from '@/components/ui';

export default function SuperAdminAnalyticsMessagingPage() {
  const { filters, updateFilters, querySuffix, data, isLoading, isFetching, refetch } =
    useDeepAnalytics();

  const timeseries = data?.timeseries || [];
  const prevSeries = data?.previousPeriodTimeseries || [];
  const msg = data?.messaging || {
    totalMessages: 0,
    totalWhatsappMessages: 0,
    totalEmailMessages: 0,
    totalWebPushMessages: 0,
    totalTicketsInRange: 0,
    waTicketsCount: 0,
    waMessagesPerBooking: 0,
    waMessagesPerTicket: { avg: 0, mean: 0, median: 0, p95: 0, peak: 0 },
    waTicketsPerTenant: { avg: 0, mean: 0, median: 0, p95: 0, peak: 0, activeTenantCount: 0 },
    channelBreakdown: [],
    perTenantTop: [],
  };

  return (
    <SuperAdminLayout
      pageTitle="WhatsApp & Channels"
      breadcrumbs={[
        { label: 'Analytics', href: '/super-admin/analytics' },
        { label: 'WhatsApp & Channels' },
      ]}
    >
      <Head>
        <title>WhatsApp &amp; Channel Analytics | Super Admin</title>
      </Head>

      <div className="space-y-6">
        <PageHeader
          title="WhatsApp & Notification Telemetry"
          description="Measure WhatsApp messages per booking, WhatsApp ticket volume per tenant (mean, median, peak), and channel delivery rates."
        />

        <AnalyticsFilterShell
          filters={filters}
          updateFilters={updateFilters}
          querySuffix={querySuffix}
          availableFilters={data?.range?.availableFilters}
          isFetching={isFetching}
          onRefresh={() => refetch()}
        />

        {/* WhatsApp & Channel Efficiency KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <MetricTile
            label="WhatsApp Messages"
            value={isLoading ? '—' : (msg.totalWhatsappMessages ?? 0).toLocaleString()}
            sublabel={`${msg.waTicketsCount ?? 0} WA tickets across ${msg.waTicketsPerTenant?.activeTenantCount ?? 0} tenants`}
            icon={<MessageSquare />}
            tone="success"
          />
          <MetricTile
            label="WA Msgs / Ticket (Mean · Med)"
            value={isLoading ? '—' : `${msg.waMessagesPerTicket?.mean ?? 0} · ${msg.waMessagesPerTicket?.median ?? 0}`}
            sublabel={`Peak per ticket: ${msg.waMessagesPerTicket?.peak ?? 0} · All bookings avg: ${msg.waMessagesPerBooking ?? 0}`}
            icon={<Send />}
            tone="primary"
          />
          <MetricTile
            label="WA Tickets / Tenant (Avg · Peak)"
            value={isLoading ? '—' : `${msg.waTicketsPerTenant?.avg ?? 0} · ${msg.waTicketsPerTenant?.peak ?? 0}`}
            sublabel={`Median: ${msg.waTicketsPerTenant?.median ?? 0} · P95: ${msg.waTicketsPerTenant?.p95 ?? 0}`}
            icon={<Bell />}
            tone="warning"
          />
          <MetricTile
            label="Email & Push Volume"
            value={isLoading ? '—' : `${(msg.totalEmailMessages ?? 0).toLocaleString()} / ${(msg.totalWebPushMessages ?? 0).toLocaleString()}`}
            sublabel={`Total dispatches: ${(msg.totalMessages ?? 0).toLocaleString()}`}
            icon={<Mail />}
          />
        </div>

        {/* Multi-Series Messaging Comparison */}
        <SectionCard>
          <SectionCardHeader
            title="Channel Volume vs Ticket Load"
            description="Compare WhatsApp messages, emails, web pushes, and total visits on a unified timeline."
          />
          <SectionCardBody>
            {isLoading ? (
              <div className="h-[320px] rounded-xl bg-surface-container animate-pulse" />
            ) : (
              <MultiSeriesChart
                data={timeseries}
                previousData={prevSeries}
                height={320}
                previousCompareKey="whatsappMessages"
                series={[
                  { key: 'whatsappMessages', label: 'WhatsApp Messages', color: '#10b981', type: 'area', defaultVisible: true },
                  { key: 'emailMessages', label: 'AWS SES Emails', color: '#0ea5e9', type: 'line', defaultVisible: true },
                  { key: 'webPushMessages', label: 'Web Push', color: '#8b5cf6', type: 'line', defaultVisible: false },
                  { key: 'totalVisits', label: 'Total Visits', color: '#f59e0b', type: 'bar', axis: 'right', defaultVisible: false },
                ]}
              />
            )}
          </SectionCardBody>
        </SectionCard>

        {/* Channel Breakdown & Per-Tenant Efficiency */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <SectionCard>
            <SectionCardHeader
              title="Delivery Reliability by Provider Channel"
              description="Sent/delivered throughput vs failed messages and direct USD cost."
            />
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Channel reliability">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Channel</th>
                    <th className="px-4 py-2.5 font-medium text-right">Total</th>
                    <th className="px-4 py-2.5 font-medium text-right">Delivered</th>
                    <th className="px-4 py-2.5 font-medium text-right">Failed</th>
                    <th className="px-4 py-2.5 font-medium text-right">Success %</th>
                    <th className="px-4 py-2.5 font-medium text-right">Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {msg.channelBreakdown.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-on-surface-variant">
                        No outbound messages logged in this window.
                      </td>
                    </tr>
                  ) : (
                    msg.channelBreakdown.map((ch) => (
                      <tr key={ch.channel}>
                        <td className="px-4 py-2.5 font-mono font-medium text-on-surface">{ch.channel}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{ch.total.toLocaleString()}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-success">{ch.delivered.toLocaleString()}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-danger">{ch.failed.toLocaleString()}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{ch.deliveryRatePct}%</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-on-surface">{formatUsdCost(ch.costUsd)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </SectionCard>

          <SectionCard>
            <SectionCardHeader
              title="Top Messaging Tenants & Intensity"
              description="WhatsApp messages per booking and direct Meta spend per workspace."
            />
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Per-tenant messaging stats">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Business</th>
                    <th className="px-4 py-2.5 font-medium text-right">WA Tickets</th>
                    <th className="px-4 py-2.5 font-medium text-right">WA Msgs</th>
                    <th className="px-4 py-2.5 font-medium text-right">Msgs / Visit</th>
                    <th className="px-4 py-2.5 font-medium text-right">Meta Spend</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {msg.perTenantTop.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-on-surface-variant">
                        No per-tenant messaging activity yet.
                      </td>
                    </tr>
                  ) : (
                    msg.perTenantTop.map((row) => (
                      <tr key={row.tenantId} className="hover:bg-surface-container-low/60 transition-colors">
                        <td className="px-4 py-2.5">
                          <Link href={`/super-admin/tenants/${row.tenantId}`} className="font-medium text-on-surface hover:text-primary">
                            {row.name}
                          </Link>
                          <div className="text-[11px] text-on-surface-variant">
                            <Badge tone="neutral" size="sm">{row.country}</Badge> {row.industry}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{row.waTickets.toLocaleString()}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">{row.waMessages.toLocaleString()}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-primary">{row.msgsPerTicket}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatUsdCost(row.waCostUsd)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </SectionCard>
        </div>
      </div>
    </SuperAdminLayout>
  );
}
