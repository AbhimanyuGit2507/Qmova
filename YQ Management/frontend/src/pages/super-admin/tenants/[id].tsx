import React, { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation, useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  Activity,
  Clock,
  Coins,
  CreditCard,
  ExternalLink,
  Gift,
  GitBranch,
  LogIn,
  MapPin,
  Receipt,
  Sliders,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import SuperAdminLayout from '@/components/SuperAdminLayout';
import { ComplimentaryGrantModal } from '@/components/super-admin/ComplimentaryGrantModal';
import { MultiSeriesChart } from '@/components/super-admin/MultiSeriesChart';
import { TenantBillingTab } from '@/components/super-admin/tenant-profile/TenantBillingTab';
import { TenantFlowsTab } from '@/components/super-admin/tenant-profile/TenantFlowsTab';
import { TenantAccessAndLimitsTab } from '@/components/super-admin/tenant-profile/TenantAccessAndLimitsTab';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import { fetchApi } from '@/lib/api';
import {
  formatMajorMoney,
  formatUsdCost,
  getErrorMessage,
  getSubscriptionStatusMeta,
  SaTenantProfile,
} from '@/lib/super-admin';
import { getTenantUrl } from '@/lib/utils';
import {
  Badge,
  Button,
  EmptyState,
  MetricTile,
  PageHeader,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Tabs,
} from '@/components/ui';

type ProfileTab = 'overview' | 'billing' | 'flows' | 'access';

export default function SuperAdminTenantProfilePage() {
  const router = useRouter();
  const id = typeof router.query.id === 'string' ? router.query.id : '';

  const rawTab = typeof router.query.tab === 'string' ? router.query.tab : 'overview';
  const activeTab: ProfileTab =
    rawTab === 'subscription' || rawTab === 'billing'
      ? 'billing'
      : rawTab === 'flows'
        ? 'flows'
        : rawTab === 'users' || rawTab === 'access' || rawTab === 'settings' || rawTab === 'enterprise'
          ? 'access'
          : 'overview';

  const setActiveTab = (tab: ProfileTab) => {
    router.replace(
      { pathname: router.pathname, query: { id, ...(tab !== 'overview' ? { tab } : {}) } },
      undefined,
      { shallow: true },
    );
  };

  const [grantOpen, setGrantOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const { data: tenant, isLoading } = useQuery<SaTenantProfile | null>({
    queryKey: ['super-admin-tenant', id],
    queryFn: () => fetchApi<SaTenantProfile>(`/super-admin/tenants/${id}`),
    enabled: Boolean(id),
  });

  const impersonateMutation = useMutation({
    mutationFn: () =>
      fetchApi<{ accessToken?: string }>('/auth/switch-tenant', {
        method: 'POST',
        body: JSON.stringify({ tenantId: id }),
      }),
    onSuccess: (res) => {
      if (res?.accessToken) {
        localStorage.setItem('accessToken', res.accessToken);
      }
      toast.success(`Switched to ${tenant?.name}`);
      router.push('/dashboard/service-desk');
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to switch workspace')),
  });

  const deleteMutation = useMutation({
    mutationFn: () => fetchApi(`/super-admin/tenants/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Business deleted');
      router.push('/super-admin/tenants');
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to delete business')),
  });

  if (isLoading) {
    return (
      <SuperAdminLayout
        pageTitle="Business Profile"
        breadcrumbs={[{ label: 'Businesses', href: '/super-admin/tenants' }, { label: 'Loading...' }]}
      >
        <div className="space-y-4 py-8">
          <div className="h-24 rounded-xl bg-surface-container animate-pulse" />
          <div className="h-72 rounded-xl bg-surface-container animate-pulse" />
        </div>
      </SuperAdminLayout>
    );
  }

  if (!tenant) {
    return (
      <SuperAdminLayout
        pageTitle="Business Not Found"
        breadcrumbs={[{ label: 'Businesses', href: '/super-admin/tenants' }, { label: 'Not Found' }]}
      >
        <EmptyState
          title="Workspace not found"
          description="The requested business does not exist or has been removed."
          action={
            <Link href="/super-admin/tenants">
              <Button variant="outline">Back to Businesses</Button>
            </Link>
          }
        />
      </SuperAdminLayout>
    );
  }

  const subMeta = getSubscriptionStatusMeta(tenant.subscriptionStatus);
  const portalUrl = getTenantUrl(tenant.subdomain, '/booking');
  const tenure = tenant.tenure || { formatted: '—', joinedAt: tenant.createdAt };
  const spend = tenant.platformSpend || { totalPaidMajor: 0, primaryCurrency: 'ZAR' };
  const cStats = tenant.customerStats || {
    uniqueCustomers: 0,
    avgCustomersPerMonth: 0,
    totalVisits: 0,
    totalAppointments: 0,
    last30dVisits: 0,
  };
  const cost = tenant.costBreakdown || {
    allTimeUsd: 0,
    last30dUsd: 0,
    whatsappMetaUsd: 0,
    emailUsd: 0,
    aiCopilotUsd: 0,
    whatsappMetaMessages: 0,
    whatsappEvoMessages: 0,
    emailMessages: 0,
    aiTokens: 0,
  };

  return (
    <SuperAdminLayout
      pageTitle={tenant.name}
      breadcrumbs={[
        { label: 'Businesses', href: '/super-admin/tenants' },
        { label: tenant.name },
      ]}
    >
      <Head>
        <title>{tenant.name} | Business Profile</title>
      </Head>

      <div className="space-y-6">
        {/* Clean Business Header */}
        <PageHeader
          title={tenant.name}
          description={
            <span className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono">{tenant.subdomain}</span>
              <span>·</span>
              <span>{tenant.industryMeta?.industryLabel || tenant.businessType}</span>
              <span>·</span>
              <span>{tenant.country?.name || 'South Africa'}</span>
              <span>·</span>
              <span>Joined {tenure.joinedAt ? format(new Date(tenure.joinedAt), 'MMM d, yyyy') : '—'}</span>
            </span>
          }
          badge={
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge tone={subMeta.tone} size="sm" dot>{subMeta.label}</Badge>
              {tenant.subscription?.isComplimentary && <Badge tone="info" size="sm">Complimentary</Badge>}
              {tenant.hasUsedTrial && <Badge tone="warning" size="sm">Trial Used</Badge>}
            </div>
          }
          actions={
            <>
              <a href={portalUrl} target="_blank" rel="noreferrer">
                <Button variant="outline" size="sm">
                  <ExternalLink className="size-3.5" />
                  <span>Customer Portal</span>
                </Button>
              </a>
              <Button variant="outline" size="sm" onClick={() => setGrantOpen(true)}>
                <Gift className="size-3.5" />
                <span>Grant Plan</span>
              </Button>
              <Button size="sm" loading={impersonateMutation.isPending} onClick={() => impersonateMutation.mutate()}>
                <LogIn className="size-3.5" />
                <span>Open Workspace</span>
              </Button>
            </>
          }
        />

        {/* Profile Summary KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <MetricTile
            label="Time on Platform"
            value={tenure.formatted}
            sublabel={`${tenure.daysActive ?? 0} total days`}
            icon={<Clock />}
          />
          <MetricTile
            label="Current Plan"
            value={tenant.subscription?.plan?.name || 'No Plan'}
            sublabel={
              tenant.subscription?.effectiveRenewalDate
                ? `Until ${format(new Date(tenant.subscription.effectiveRenewalDate), 'MMM d, yy')}`
                : 'Unassigned'
            }
            icon={<CreditCard />}
            tone="primary"
          />
          <MetricTile
            label="Platform Spend"
            value={formatMajorMoney(spend.totalPaidMajor, spend.primaryCurrency)}
            sublabel={`${spend.paidTransactionsCount || 0} receipts · ${spend.paidInvoicesCount || 0} inv`}
            icon={<Coins />}
            tone="success"
          />
          <MetricTile
            label="Customers / Month"
            value={cStats.avgCustomersPerMonth ?? 0}
            sublabel={`${cStats.uniqueCustomers ?? 0} unique · ${cStats.totalVisits ?? 0} visits`}
            icon={<Users />}
          />
          <MetricTile
            label="Team & Flows"
            value={`${tenant._count?.staffMembers ?? 0} staff · ${tenant._count?.users ?? 0} users`}
            sublabel={`${tenant.serviceFlows?.length ?? 0} booking flows · ${tenant.locations?.length ?? 0} branches`}
            icon={<GitBranch />}
          />
        </div>

        {/* Clean Single-Row Section Tabs */}
        <Tabs
          value={activeTab}
          onChange={setActiveTab}
          items={[
            { id: 'overview', label: 'Overview & Activity', icon: <Activity className="size-3.5" /> },
            {
              id: 'billing',
              label: 'Invoices & Receipts',
              icon: <Receipt className="size-3.5" />,
              badge: (
                <Badge tone="neutral" size="sm">
                  {(tenant.transactions?.length || 0) + (tenant.invoices?.length || 0)}
                </Badge>
              ),
            },
            {
              id: 'flows',
              label: 'Booking Flows',
              icon: <GitBranch className="size-3.5" />,
              badge: <Badge tone="neutral" size="sm">{tenant.serviceFlows?.length || 0}</Badge>,
            },
            { id: 'access', label: 'Access & Limits', icon: <Sliders className="size-3.5" /> },
          ]}
        />

        {activeTab === 'overview' && (
          <div className="space-y-5">
            {/* 12-Month Customer & Visit Trajectory */}
            <SectionCard>
              <SectionCardHeader
                title="Monthly Customers, Visits & Billing Spend"
                description="12-month longitudinal growth across unique monthly visitors, total visits, and paid receipts."
              />
              <SectionCardBody>
                <MultiSeriesChart
                  data={tenant.monthlyCustomersTrend || []}
                  height={280}
                  enablePreviousComparison={false}
                  series={[
                    { key: 'uniqueCustomers', label: 'Unique Customers', color: '#0ea5e9', type: 'area' },
                    { key: 'visits', label: 'Total Visits', color: '#8b5cf6', type: 'line' },
                    {
                      key: 'spendMajor',
                      label: `Spend (${spend.primaryCurrency})`,
                      color: '#10b981',
                      type: 'bar',
                      axis: 'right',
                      formatValue: (v) => formatMajorMoney(v, spend.primaryCurrency),
                    },
                  ]}
                />
              </SectionCardBody>
            </SectionCard>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* External Infrastructure Cost Footprint */}
              <SectionCard>
                <SectionCardHeader
                  title="Infrastructure Cost Footprint"
                  description="Tracked outbound messaging and Copilot AI API usage consumed by this tenant."
                  icon={<Coins />}
                />
                <SectionCardBody className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-border bg-surface-container-low p-3">
                    <p className="text-on-surface-variant">WhatsApp Meta Cost</p>
                    <p className="mt-1 text-base font-semibold font-mono text-on-surface">
                      {formatUsdCost(cost.whatsappMetaUsd)}
                    </p>
                    <p className="text-[11px] text-on-surface-variant">{cost.whatsappMetaMessages} Meta · {cost.whatsappEvoMessages} Evo msgs</p>
                  </div>
                  <div className="rounded-lg border border-border bg-surface-container-low p-3">
                    <p className="text-on-surface-variant">AI Copilot Spend</p>
                    <p className="mt-1 text-base font-semibold font-mono text-on-surface">
                      {formatUsdCost(cost.aiCopilotUsd)}
                    </p>
                    <p className="text-[11px] text-on-surface-variant">{(cost.aiTokens || 0).toLocaleString()} tokens</p>
                  </div>
                  <div className="rounded-lg border border-border bg-surface-container-low p-3">
                    <p className="text-on-surface-variant">AWS SES Email Cost</p>
                    <p className="mt-1 text-base font-semibold font-mono text-on-surface">
                      {formatUsdCost(cost.emailUsd)}
                    </p>
                    <p className="text-[11px] text-on-surface-variant">{cost.emailMessages} emails dispatched</p>
                  </div>
                  <div className="rounded-lg border border-border bg-surface-container-low p-3">
                    <p className="text-on-surface-variant">All-Time Total Infra</p>
                    <p className="mt-1 text-base font-semibold font-mono text-on-surface">
                      {formatUsdCost(cost.allTimeUsd)}
                    </p>
                    <p className="text-[11px] text-on-surface-variant">Last 30d: {formatUsdCost(cost.last30dUsd)}</p>
                  </div>
                </SectionCardBody>
              </SectionCard>

              {/* Branches & Danger Zone */}
              <div className="space-y-5">
                <SectionCard>
                  <SectionCardHeader
                    title={`Physical Locations (${tenant.locations?.length || 0})`}
                    icon={<MapPin />}
                  />
                  <SectionCardBody className="space-y-2">
                    {(tenant.locations || []).length === 0 ? (
                      <p className="text-xs text-on-surface-variant">No branches created yet.</p>
                    ) : (
                      tenant.locations.map((loc) => (
                        <div
                          key={loc.id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-container-low px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-medium text-on-surface truncate">{loc.name}</p>
                            <p className="text-[11px] text-on-surface-variant truncate">
                              {loc.city || loc.address || 'No address set'}
                            </p>
                          </div>
                          <Badge tone="neutral" size="sm">{loc.timezone}</Badge>
                        </div>
                      ))
                    )}
                  </SectionCardBody>
                </SectionCard>

                <SectionCard className="border-danger/30">
                  <SectionCardHeader
                    title="Danger Zone"
                    description="Irreversible deletion of this workspace and all nested records."
                  />
                  <SectionCardBody className="flex items-center justify-between gap-3">
                    <p className="text-xs text-on-surface-variant">
                      Removes tenant, visits, queues, customers, invoices, and flows permanently.
                    </p>
                    <Button variant="destructive" size="sm" onClick={() => setConfirmDeleteOpen(true)}>
                      <Trash2 className="size-3.5" />
                      <span>Delete Tenant</span>
                    </Button>
                  </SectionCardBody>
                </SectionCard>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'billing' && (
          <TenantBillingTab tenant={tenant} onOpenGrantModal={() => setGrantOpen(true)} />
        )}

        {activeTab === 'flows' && <TenantFlowsTab tenant={tenant} />}

        {activeTab === 'access' && <TenantAccessAndLimitsTab tenant={tenant} />}
      </div>

      <ComplimentaryGrantModal
        open={grantOpen}
        onOpenChange={setGrantOpen}
        tenant={tenant}
      />

      <ConfirmModal
        isOpen={confirmDeleteOpen}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={() => deleteMutation.mutate()}
        title="Delete Business Permanently"
        description={`Delete "${tenant.name}" and purge all visits, customers, receipts, and users?`}
        confirmText="Delete Permanently"
        variant="danger"
        isLoading={deleteMutation.isPending}
      />
    </SuperAdminLayout>
  );
}
