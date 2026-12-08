import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowRight,
  Building2,
  Coins,
  CreditCard,
  Inbox,
  MessageSquare,
  ShieldCheck,
  Users,
} from 'lucide-react';
import SuperAdminLayout from '@/components/SuperAdminLayout';
import { fetchApi, fetchSa } from '@/lib/api';
import {
  formatMajorMoney,
  formatUsdCost,
  getSubscriptionStatusMeta,
  SaMetrics,
  SaTenantSummary,
} from '@/lib/super-admin';

interface SystemStatusSummary {
  email?: { connected?: boolean; region?: string };
  whatsapp?: { configured?: boolean; model?: string };
  payments?: { configured?: boolean; ozowConfigured?: boolean };
  otp?: { status?: string };
}
import {
  Badge,
  Button,
  MetricTile,
  PageHeader,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
} from '@/components/ui';

export default function SuperAdminOverviewPage() {
  const { data: metrics, isLoading: metricsLoading } = useQuery<SaMetrics | null>({
    queryKey: ['super-admin-metrics'],
    queryFn: () => fetchApi<SaMetrics>('/super-admin/metrics'),
  });

  const { data: tenants = [], isLoading: tenantsLoading } = useQuery<SaTenantSummary[]>({
    queryKey: ['super-admin-overview-tenants'],
    queryFn: () => fetchSa<SaTenantSummary[]>('/super-admin/tenants', []),
  });

  const { data: systemStatus } = useQuery<SystemStatusSummary | null>({
    queryKey: ['super-admin-system-status'],
    queryFn: () => fetchApi<SystemStatusSummary>('/super-admin/communication/status'),
  });

  const recentTenants = tenants.slice(0, 6);

  return (
    <SuperAdminLayout pageTitle="Overview">
      <Head>
        <title>Overview | Super Admin</title>
      </Head>

      <div className="space-y-6">
        <PageHeader
          title="Platform Overview"
          description="Live subscriber health, MRR run-rate, infrastructure cost, and recent workspace onboarding."
          actions={
            <>
              <Link href="/super-admin/tenants">
                <Button variant="outline" size="sm">
                  <Building2 className="size-3.5" />
                  <span>All Businesses</span>
                </Button>
              </Link>
              <Link href="/super-admin/analytics">
                <Button size="sm">
                  <Activity className="size-3.5" />
                  <span>Open Analytics</span>
                </Button>
              </Link>
            </>
          }
        />

        {/* Primary KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          <MetricTile
            label="Workspaces"
            value={metricsLoading ? '—' : metrics?.totalTenants ?? 0}
            sublabel={metricsLoading ? undefined : `${metrics?.activeTenants ?? 0} active · ${metrics?.trialTenants ?? 0} trial`}
            icon={<Building2 />}
            tone="primary"
          />
          <MetricTile
            label="Active MRR (Est.)"
            value={metricsLoading ? '—' : formatMajorMoney(metrics?.mrrMajor ?? 0, 'ZAR')}
            sublabel="Recurring paid tiers"
            icon={<CreditCard />}
            tone="success"
          />
          <MetricTile
            label="Collected Revenue"
            value={metricsLoading ? '—' : formatMajorMoney(metrics?.totalRevenue ?? 0, 'ZAR')}
            sublabel="All-time paid receipts"
            icon={<Coins />}
          />
          <MetricTile
            label="30d Infra Spend"
            value={metricsLoading ? '—' : formatUsdCost(metrics?.totalSpendUsd30d ?? 0)}
            sublabel="Meta WA, SES & Gemini AI"
            icon={<Activity />}
            tone="warning"
          />
          <MetricTile
            label="WhatsApp (30d)"
            value={metricsLoading ? '—' : (metrics?.whatsappMessages30d ?? 0).toLocaleString()}
            sublabel="Messages dispatched"
            icon={<MessageSquare />}
          />
          <MetricTile
            label="Customers Served"
            value={metricsLoading ? '—' : (metrics?.totalCustomersServed ?? 0).toLocaleString()}
            sublabel={`${metrics?.activeQueues ?? 0} active queues · ${metrics?.totalUsers ?? 0} users`}
            icon={<Users />}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Recent Workspaces */}
          <SectionCard className="lg:col-span-2">
            <SectionCardHeader
              title="Recent Workspaces"
              description="Newest tenants on the platform — click any row to inspect invoices, flows, and grant plans."
              actions={
                <Link href="/super-admin/tenants">
                  <Button variant="ghost" size="xs">
                    <span>View Directory</span>
                    <ArrowRight className="size-3.5" />
                  </Button>
                </Link>
              }
            />
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Recent Workspaces">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Business</th>
                    <th className="px-4 py-2.5 font-medium">Plan &amp; Status</th>
                    <th className="px-4 py-2.5 font-medium">Tenure</th>
                    <th className="px-4 py-2.5 font-medium text-right">Users / Visits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {tenantsLoading ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-on-surface-variant">
                        Loading recent workspaces...
                      </td>
                    </tr>
                  ) : recentTenants.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-4 py-8 text-center text-on-surface-variant">
                        No workspaces registered yet.
                      </td>
                    </tr>
                  ) : (
                    recentTenants.map((t) => {
                      const st = getSubscriptionStatusMeta(t.subscriptionStatus);
                      return (
                        <tr key={t.id} className="hover:bg-surface-container-low/60 transition-colors">
                          <td className="px-4 py-3">
                            <Link
                              href={`/super-admin/tenants/${t.id}`}
                              className="font-medium text-on-surface hover:text-primary transition-colors block"
                            >
                              {t.name}
                            </Link>
                            <span className="text-[11px] font-mono text-on-surface-variant">
                              {t.subdomain} · {t.country?.code || 'ZA'}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge tone={st.tone} size="sm" dot>
                                {st.label}
                              </Badge>
                              {t.planName && <Badge tone="neutral" size="sm">{t.planName}</Badge>}
                              {t.isComplimentary && <Badge tone="info" size="sm">Comp</Badge>}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-on-surface-variant tabular-nums">
                            {t.tenureLabel || '—'}
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-on-surface-variant">
                            {t._count?.users ?? 0} users · {(t._count?.visits ?? 0).toLocaleString()} visits
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </SectionCard>

          {/* Service Health & Quick Operations */}
          <div className="space-y-5">
            <SectionCard>
              <SectionCardHeader
                title="Infrastructure Status"
                icon={<ShieldCheck />}
                actions={
                  <Link href="/super-admin/system">
                    <Button variant="ghost" size="xs">Diagnostics</Button>
                  </Link>
                }
              />
              <SectionCardBody className="space-y-2.5">
                {[
                  {
                    name: 'Email Delivery (AWS SES)',
                    ok: Boolean(systemStatus?.email?.connected),
                    detail: systemStatus?.email?.region || 'af-south-1',
                  },
                  {
                    name: 'WhatsApp Evolution Gateway',
                    ok: Boolean(systemStatus?.whatsapp?.configured),
                    detail: systemStatus?.whatsapp?.model || 'Per-tenant sessions',
                  },
                  {
                    name: 'Payment Processing',
                    ok: Boolean(systemStatus?.payments?.configured),
                    detail: systemStatus?.payments?.ozowConfigured ? 'Ozow + Global' : 'Check keys',
                  },
                  {
                    name: 'Redis OTP Engine',
                    ok: systemStatus?.otp?.status === 'Active',
                    detail: '300s ephemeral cache',
                  },
                ].map((svc) => (
                  <div
                    key={svc.name}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-container-low px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-on-surface truncate">{svc.name}</p>
                      <p className="text-[11px] text-on-surface-variant truncate">{svc.detail}</p>
                    </div>
                    <Badge tone={svc.ok ? 'success' : 'warning'} size="sm" dot>
                      {svc.ok ? 'Online' : 'Standby'}
                    </Badge>
                  </div>
                ))}
              </SectionCardBody>
            </SectionCard>

            <SectionCard>
              <SectionCardHeader
                title="Action Shortcuts"
                description="High-frequency platform tasks."
              />
              <SectionCardBody className="space-y-2">
                <Link
                  href="/super-admin/growth?tab=inquiries"
                  className="flex items-center justify-between rounded-lg border border-border bg-surface-container-low px-3 py-2 text-xs hover:bg-surface-container transition-colors"
                >
                  <span className="flex items-center gap-2 font-medium text-on-surface">
                    <Inbox className="size-3.5 text-primary" />
                    Enterprise Inquiries
                  </span>
                  <Badge tone={(metrics?.pendingInquiries ?? 0) > 0 ? 'warning' : 'neutral'} size="sm">
                    {metrics?.pendingInquiries ?? 0} pending
                  </Badge>
                </Link>
                <Link
                  href="/super-admin/analytics/economics"
                  className="flex items-center justify-between rounded-lg border border-border bg-surface-container-low px-3 py-2 text-xs hover:bg-surface-container transition-colors"
                >
                  <span className="flex items-center gap-2 font-medium text-on-surface">
                    <Coins className="size-3.5 text-primary" />
                    Inspect Revenue vs Infra Costs
                  </span>
                  <ArrowRight className="size-3.5 text-on-surface-variant" />
                </Link>
                <Link
                  href="/super-admin/pricing"
                  className="flex items-center justify-between rounded-lg border border-border bg-surface-container-low px-3 py-2 text-xs hover:bg-surface-container transition-colors"
                >
                  <span className="flex items-center gap-2 font-medium text-on-surface">
                    <CreditCard className="size-3.5 text-primary" />
                    Configure Standard Plans
                  </span>
                  <ArrowRight className="size-3.5 text-on-surface-variant" />
                </Link>
              </SectionCardBody>
            </SectionCard>
          </div>
        </div>
      </div>
    </SuperAdminLayout>
  );
}
