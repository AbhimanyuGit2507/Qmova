import React, { useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format } from 'date-fns';
import {
  Activity,
  Cpu,
  CreditCard,
  Mail,
  MessageSquare,
  Power,
  RefreshCw,
  Send,
  ShieldAlert,
  Sliders,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { toast } from 'sonner';
import SuperAdminLayout from '@/components/SuperAdminLayout';
import { fetchApi, fetchSa } from '@/lib/api';
import { getErrorMessage } from '@/lib/super-admin';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Field,
  Input,
  MetricTile,
  PageHeader,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Select,
  SelectItem,
  Switch,
  Tabs,
  Textarea,
} from '@/components/ui';

type SystemTab = 'controls' | 'diagnostics' | 'copilot' | 'logs';

interface SystemStatusPayload {
  email?: { connected?: boolean; region?: string };
  whatsapp?: { configured?: boolean; provider?: string };
  payments?: { configured?: boolean; provider?: string };
}

interface WaInstanceRow {
  id: string;
  name: string;
  instanceId?: string | null;
  dbConnected: boolean;
  evoActive: boolean;
  status: string;
}

interface CopilotTenantQuotaRow {
  tenantId: string;
  name: string;
  plan: string;
  requestsMonth: number;
  requestQuota: number;
  tokensMonth: number;
  tokenQuota: number;
  percentUsed: number;
  status: string;
}

interface CopilotStatsPayload {
  summary?: {
    totalRequests?: number;
    requestsMonth?: number;
    totalTokens?: number;
    tokensMonth?: number;
    avgLatencyMs?: number;
  };
  tenantUsage?: CopilotTenantQuotaRow[];
}

interface SystemLogRow {
  id: string;
  createdAt?: string;
  level: string;
  message: string;
  tenantId?: string | null;
}

interface CommLogRow {
  id: string;
  channel: string;
  recipient: string;
  error?: string | null;
  status: string;
  createdAt?: string;
}

const SERVICE_SWITCHES = [
  { key: 'keepAliveBackend', name: 'Backend Keep-Alive Cron', desc: 'Automated 14-min health check heartbeat.' },
  { key: 'keepAliveWhatsapp', name: 'WhatsApp Keep-Alive Cron', desc: '14-min ping to Evolution API gateway.' },
  { key: 'emailService', name: 'AWS SES Transactional Email', desc: 'OTP emails, receipts, and reminders.' },
  { key: 'whatsappService', name: 'Evolution WhatsApp API', desc: 'Queue turn notifications & broadcasts.' },
  { key: 'paymentGateway', name: 'Payment Checkouts (Ozow / Global)', desc: 'Bank EFT & card checkout links.' },
  { key: 'otpVerification', name: 'Redis OTP Engine', desc: 'Ephemeral 5-min login verification codes.' },
  { key: 'kioskCheckin', name: 'Public Kiosk & QR Check-in', desc: 'Self-serve walk-in check-in portals.' },
  { key: 'automatedWebhooks', name: 'Enterprise Webhook Relay', desc: 'Real-time event callbacks to tenants.' },
];

export default function SuperAdminSystemHubPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const rawTab = typeof router.query.tab === 'string' ? router.query.tab : 'controls';
  const activeTab: SystemTab =
    rawTab === 'diagnostics'
      ? 'diagnostics'
      : rawTab === 'copilot'
        ? 'copilot'
        : rawTab === 'logs'
          ? 'logs'
          : 'controls';

  const setActiveTab = (tab: SystemTab) => {
    router.replace(
      { pathname: router.pathname, query: { tab } },
      undefined,
      { shallow: true },
    );
  };

  // Controls & Diagnostics state
  const [emailTo, setEmailTo] = useState('');
  const [emailType, setEmailType] = useState<'standard' | 'otp'>('standard');
  const [waPhone, setWaPhone] = useState('');
  const [waMsg, setWaMsg] = useState('Qmova diagnostic WhatsApp check');
  const [paymentTestAmount, setPaymentTestAmount] = useState('10');

  // Copilot Quota modal
  const [quotaTenant, setQuotaTenant] = useState<CopilotTenantQuotaRow | null>(null);
  const [tokenQuotaInput, setTokenQuotaInput] = useState('250000');
  const [reqQuotaInput, setReqQuotaInput] = useState('500');

  // Logs filter
  const [logsSource, setLogsSource] = useState<'system' | 'delivery'>('system');
  const [logLevel, setLogLevel] = useState('all');

  const { data: toggles = {} } = useQuery<Record<string, boolean>>({
    queryKey: ['super-admin-toggles'],
    queryFn: () => fetchSa<Record<string, boolean>>('/super-admin/system-toggles', {}),
  });

  const { data: sysStatus, refetch: refetchStatus, isFetching: checkingStatus } = useQuery<SystemStatusPayload | null>({
    queryKey: ['super-admin-comm-status'],
    queryFn: () => fetchApi<SystemStatusPayload>('/super-admin/communication/status'),
  });

  const { data: waInstances = [] } = useQuery<WaInstanceRow[]>({
    queryKey: ['super-admin-wa-instances'],
    queryFn: () => fetchSa<WaInstanceRow[]>('/super-admin/whatsapp-instances', []),
    enabled: activeTab === 'diagnostics',
  });

  const { data: copilotStats } = useQuery<CopilotStatsPayload | null>({
    queryKey: ['super-admin-copilot-stats'],
    queryFn: () => fetchApi<CopilotStatsPayload>('/copilot/admin/stats'),
    enabled: activeTab === 'copilot',
  });

  const { data: systemLogsData } = useQuery<{ data?: SystemLogRow[] } | null>({
    queryKey: ['super-admin-system-logs', logLevel],
    queryFn: () =>
      fetchApi<{ data?: SystemLogRow[] }>(`/system-logs?take=50${logLevel !== 'all' ? `&level=${logLevel}` : ''}`),
    enabled: activeTab === 'logs' && logsSource === 'system',
  });

  const { data: failedCommLogs = [] } = useQuery<CommLogRow[]>({
    queryKey: ['super-admin-failed-comm-logs'],
    queryFn: () => fetchSa<CommLogRow[]>('/super-admin/communication/logs', []),
    enabled: activeTab === 'logs' && logsSource === 'delivery',
  });

  const toggleMutation = useMutation({
    mutationFn: ({ service, enabled }: { service: string; enabled: boolean }) =>
      fetchApi('/super-admin/system-toggles', {
        method: 'POST',
        body: JSON.stringify({ service, enabled }),
      }),
    onSuccess: () => {
      toast.success('Updated service state');
      queryClient.invalidateQueries({ queryKey: ['super-admin-toggles'] });
    },
    onError: () => toast.error('Failed to update toggle'),
  });

  const testEmailMutation = useMutation({
    mutationFn: () =>
      fetchApi<{ otp?: string }>('/super-admin/communication/test-email', {
        method: 'POST',
        body: JSON.stringify({ to: emailTo, type: emailType }),
      }),
    onSuccess: (res) =>
      toast.success(res?.otp ? `Test OTP (${res.otp}) queued to ${emailTo}` : `Test email sent to ${emailTo}`),
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Test email failed')),
  });

  const testWaMutation = useMutation({
    mutationFn: () =>
      fetchApi('/super-admin/communication/test-whatsapp', {
        method: 'POST',
        body: JSON.stringify({ phone: waPhone, message: waMsg }),
      }),
    onSuccess: () => toast.success(`WhatsApp diagnostic queued for ${waPhone}`),
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Test WhatsApp failed')),
  });

  const testPaymentMutation = useMutation({
    mutationFn: () =>
      fetchApi<{ url?: string }>('/super-admin/payments/test-redirect', {
        method: 'POST',
        body: JSON.stringify({ amount: Number(paymentTestAmount) || 10, isTestMode: true }),
      }),
    onSuccess: (res) => {
      if (res?.url) {
        window.open(res.url, '_blank', 'noopener,noreferrer');
      }
      toast.success('Generated test gateway session');
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Payment test failed')),
  });

  const saveQuotaMutation = useMutation({
    mutationFn: () => {
      if (!quotaTenant) throw new Error('No tenant selected');
      return fetchApi(`/copilot/admin/tenant/${quotaTenant.tenantId}/quota`, {
        method: 'POST',
        body: JSON.stringify({
          monthlyTokenQuota: Number(tokenQuotaInput),
          monthlyRequestQuota: Number(reqQuotaInput),
        }),
      });
    },
    onSuccess: () => {
      toast.success('Updated AI credit quota');
      setQuotaTenant(null);
      queryClient.invalidateQueries({ queryKey: ['super-admin-copilot-stats'] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to update AI quota')),
  });

  const copSummary = copilotStats?.summary || {};
  const tenantQuotas = copilotStats?.tenantUsage || [];

  return (
    <SuperAdminLayout pageTitle="System & AI Operations">
      <Head>
        <title>System &amp; AI | Super Admin</title>
      </Head>

      <div className="space-y-5">
        <PageHeader
          title="System & AI Operations"
          description="Service kill-switches, gateway diagnostics, Copilot AI quotas, and delivery/error telemetry."
          actions={
            <Button variant="outline" size="sm" onClick={() => refetchStatus()} disabled={checkingStatus}>
              <RefreshCw className={`size-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
              <span>Ping Infrastructure</span>
            </Button>
          }
        />

        <Tabs
          value={activeTab}
          onChange={setActiveTab}
          items={[
            { id: 'controls', label: 'Service Toggles', icon: <Sliders className="size-3.5" /> },
            { id: 'diagnostics', label: 'Channel & Payment Diagnostics', icon: <Activity className="size-3.5" /> },
            { id: 'copilot', label: 'Copilot AI & Quotas', icon: <Sparkles className="size-3.5" /> },
            { id: 'logs', label: 'Logs & Failures', icon: <Terminal className="size-3.5" /> },
          ]}
        />

        {activeTab === 'controls' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {SERVICE_SWITCHES.map((svc) => {
              const enabled = Boolean(toggles[svc.key] ?? true);
              return (
                <SectionCard key={svc.key}>
                  <SectionCardBody className="flex items-center justify-between gap-4">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Power className={`size-3.5 ${enabled ? 'text-success' : 'text-on-surface-variant'}`} />
                        <p className="text-sm font-medium text-on-surface">{svc.name}</p>
                      </div>
                      <p className="text-xs text-on-surface-variant">{svc.desc}</p>
                    </div>
                    <Switch
                      aria-label={svc.name}
                      checked={enabled}
                      onCheckedChange={(checked) => toggleMutation.mutate({ service: svc.key, enabled: checked })}
                    />
                  </SectionCardBody>
                </SectionCard>
              );
            })}
          </div>
        )}

        {activeTab === 'diagnostics' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* AWS SES Email Tester */}
              <SectionCard>
                <SectionCardHeader
                  title="Email Delivery Test"
                  description={`Region: ${sysStatus?.email?.region || 'af-south-1'}`}
                  icon={<Mail />}
                  actions={
                    <Badge tone={sysStatus?.email?.connected ? 'success' : 'warning'} size="sm" dot>
                      {sysStatus?.email?.connected ? 'Connected' : 'Standby'}
                    </Badge>
                  }
                />
                <SectionCardBody className="space-y-3">
                  <Field label="Recipient Email">
                    <Input value={emailTo} onChange={(e) => setEmailTo(e.target.value)} />
                  </Field>
                  <Field label="Template">
                    <Select value={emailType} onValueChange={(v) => setEmailType((v as 'standard' | 'otp') || 'standard')}>
                      <SelectItem value="standard">Platform Verification Email</SelectItem>
                      <SelectItem value="otp">6-Digit Login OTP</SelectItem>
                    </Select>
                  </Field>
                  <Button
                    block
                    size="sm"
                    disabled={!emailTo}
                    loading={testEmailMutation.isPending}
                    onClick={() => testEmailMutation.mutate()}
                  >
                    <Send className="size-3.5" /> Send Test Email
                  </Button>
                </SectionCardBody>
              </SectionCard>

              {/* WhatsApp Evolution Tester */}
              <SectionCard>
                <SectionCardHeader
                  title="WhatsApp Dispatch Test"
                  description={sysStatus?.whatsapp?.provider || 'Evolution API'}
                  icon={<MessageSquare />}
                  actions={
                    <Badge tone={sysStatus?.whatsapp?.configured ? 'success' : 'danger'} size="sm" dot>
                      {sysStatus?.whatsapp?.configured ? 'Configured' : 'Unset'}
                    </Badge>
                  }
                />
                <SectionCardBody className="space-y-3">
                  <Field label="Phone Number (E.164)">
                    <Input
                      value={waPhone}
                      onChange={(e) => setWaPhone(e.target.value)}
                      placeholder="+27820000000"
                    />
                  </Field>
                  <Field label="Message">
                    <Textarea rows={2} value={waMsg} onChange={(e) => setWaMsg(e.target.value)} />
                  </Field>
                  <Button
                    block
                    size="sm"
                    disabled={!waPhone.trim()}
                    loading={testWaMutation.isPending}
                    onClick={() => testWaMutation.mutate()}
                  >
                    <Send className="size-3.5" /> Queue WhatsApp Test
                  </Button>
                </SectionCardBody>
              </SectionCard>

              {/* Ozow / Gateway Test */}
              <SectionCard>
                <SectionCardHeader
                  title="Payment Gateway Checkout"
                  description={sysStatus?.payments?.provider || 'Multi-provider'}
                  icon={<CreditCard />}
                  actions={
                    <Badge tone={sysStatus?.payments?.configured ? 'success' : 'warning'} size="sm" dot>
                      {sysStatus?.payments?.configured ? 'Configured' : 'Test Mode'}
                    </Badge>
                  }
                />
                <SectionCardBody className="space-y-3">
                  <Field label="Test Checkout Amount (ZAR)">
                    <Input
                      type="number"
                      value={paymentTestAmount}
                      onChange={(e) => setPaymentTestAmount(e.target.value)}
                    />
                  </Field>
                  <Button
                    block
                    variant="outline"
                    size="sm"
                    loading={testPaymentMutation.isPending}
                    onClick={() => testPaymentMutation.mutate()}
                  >
                    Generate Sandbox Redirect Link
                  </Button>
                </SectionCardBody>
              </SectionCard>
            </div>

            {/* Tenant WhatsApp Instances Health */}
            <SectionCard>
              <SectionCardHeader
                title={`WhatsApp Instance Health Monitor (${waInstances.length})`}
                description="Compares PostgreSQL connection flag against live Evolution API sessions."
              />
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="WhatsApp instances">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Business</th>
                      <th className="px-4 py-2.5 font-medium">Instance ID</th>
                      <th className="px-4 py-2.5 font-medium">DB Connected</th>
                      <th className="px-4 py-2.5 font-medium">Evolution Session</th>
                      <th className="px-4 py-2.5 font-medium text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {waInstances.map((inst) => (
                      <tr key={inst.id}>
                        <td className="px-4 py-2.5 font-medium text-on-surface">{inst.name}</td>
                        <td className="px-4 py-2.5 font-mono text-on-surface-variant">{inst.instanceId || '—'}</td>
                        <td className="px-4 py-2.5">{inst.dbConnected ? 'Yes' : 'No'}</td>
                        <td className="px-4 py-2.5">{inst.evoActive ? 'Active' : 'Offline'}</td>
                        <td className="px-4 py-2.5 text-right">
                          <Badge
                            tone={inst.status === 'healthy' ? 'success' : inst.status === 'unconfigured' ? 'neutral' : 'warning'}
                            size="sm"
                          >
                            {inst.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          </div>
        )}

        {activeTab === 'copilot' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <MetricTile
                label="Total AI Requests"
                value={(copSummary.totalRequests ?? 0).toLocaleString()}
                sublabel={`This month: ${copSummary.requestsMonth ?? 0}`}
                icon={<Cpu />}
                tone="primary"
              />
              <MetricTile
                label="Total Tokens Processed"
                value={(copSummary.totalTokens ?? 0).toLocaleString()}
                sublabel={`This month: ${(copSummary.tokensMonth ?? 0).toLocaleString()}`}
                icon={<Sparkles />}
              />
              <MetricTile
                label="Average Latency"
                value={`${copSummary.avgLatencyMs ?? 0} ms`}
                sublabel="Across Gemini / Groq tiers"
                icon={<Activity />}
              />
              <MetricTile
                label="Active AI Workspaces"
                value={tenantQuotas.length}
                sublabel="Per-tenant monthly quota tracking"
                icon={<Sliders />}
              />
            </div>

            <SectionCard>
              <SectionCardHeader
                title="Tenant Copilot Token Quotas"
                description="Inspect monthly AI credit consumption and adjust tenant allowances."
              />
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Copilot AI quotas">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Business</th>
                      <th className="px-4 py-2.5 font-medium">Plan</th>
                      <th className="px-4 py-2.5 font-medium text-right">Requests / Quota</th>
                      <th className="px-4 py-2.5 font-medium text-right">Tokens / Quota</th>
                      <th className="px-4 py-2.5 font-medium text-right">Usage</th>
                      <th className="px-4 py-2.5 font-medium text-right">Manage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {tenantQuotas.map((row) => (
                      <tr key={row.tenantId}>
                        <td className="px-4 py-2.5 font-medium text-on-surface">{row.name}</td>
                        <td className="px-4 py-2.5"><Badge tone="neutral" size="sm">{row.plan}</Badge></td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {row.requestsMonth} / {row.requestQuota}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {(row.tokensMonth || 0).toLocaleString()} / {(row.tokenQuota || 0).toLocaleString()}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Badge
                            tone={row.status === 'exceeded' ? 'danger' : row.status === 'warning' ? 'warning' : 'success'}
                            size="sm"
                          >
                            {row.percentUsed}%
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <Button
                            variant="outline"
                            size="xs"
                            onClick={() => {
                              setQuotaTenant(row);
                              setTokenQuotaInput(String(row.tokenQuota || 250000));
                              setReqQuotaInput(String(row.requestQuota || 500));
                            }}
                          >
                            Edit Quota
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          </div>
        )}

        {activeTab === 'logs' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card px-3.5 py-2.5">
              <div className="inline-flex rounded-lg border border-border bg-surface-container-low p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setLogsSource('system')}
                  className={`rounded-md px-3 py-1 font-medium cursor-pointer ${
                    logsSource === 'system' ? 'bg-card text-on-surface shadow-xs' : 'text-on-surface-variant'
                  }`}
                >
                  Backend System Exceptions
                </button>
                <button
                  type="button"
                  onClick={() => setLogsSource('delivery')}
                  className={`rounded-md px-3 py-1 font-medium cursor-pointer ${
                    logsSource === 'delivery' ? 'bg-card text-on-surface shadow-xs' : 'text-on-surface-variant'
                  }`}
                >
                  Failed Email / WA Deliveries
                </button>
              </div>

              {logsSource === 'system' && (
                <div className="w-[160px]">
                  <Select value={logLevel} onValueChange={(v) => setLogLevel(v || 'all')}>
                    <SelectItem value="all">All Levels</SelectItem>
                    <SelectItem value="ERROR">Errors</SelectItem>
                    <SelectItem value="WARN">Warnings</SelectItem>
                    <SelectItem value="INFO">Info</SelectItem>
                  </Select>
                </div>
              )}
            </div>

            <SectionCard>
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Operational logs">
                {logsSource === 'system' ? (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Timestamp</th>
                        <th className="px-4 py-2.5 font-medium">Level</th>
                        <th className="px-4 py-2.5 font-medium">Message</th>
                        <th className="px-4 py-2.5 font-medium">Tenant</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border font-mono">
                      {(systemLogsData?.data || []).length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-4 py-8 text-center font-sans text-on-surface-variant">
                            <EmptyState icon={<ShieldAlert />} title="No system exceptions recorded" />
                          </td>
                        </tr>
                      ) : (
                        (systemLogsData?.data || []).map((log) => (
                          <tr key={log.id}>
                            <td className="px-4 py-2.5 text-on-surface-variant whitespace-nowrap tabular-nums">
                              {log.createdAt ? format(new Date(log.createdAt), 'MMM d HH:mm:ss') : '—'}
                            </td>
                            <td className="px-4 py-2.5">
                              <Badge
                                tone={log.level === 'ERROR' ? 'danger' : log.level === 'WARN' ? 'warning' : 'neutral'}
                                size="sm"
                              >
                                {log.level}
                              </Badge>
                            </td>
                            <td className="px-4 py-2.5 text-on-surface max-w-xl truncate">{log.message}</td>
                            <td className="px-4 py-2.5 text-on-surface-variant">{log.tenantId || 'Platform'}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Channel</th>
                        <th className="px-4 py-2.5 font-medium">Recipient</th>
                        <th className="px-4 py-2.5 font-medium">Error Reason</th>
                        <th className="px-4 py-2.5 font-medium">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {failedCommLogs.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="px-4 py-8 text-center text-on-surface-variant">
                            Zero failed notification deliveries recorded.
                          </td>
                        </tr>
                      ) : (
                        failedCommLogs.map((l) => (
                          <tr key={l.id}>
                            <td className="px-4 py-2.5 font-mono">{l.channel}</td>
                            <td className="px-4 py-2.5 font-mono text-on-surface-variant">{l.recipient}</td>
                            <td className="px-4 py-2.5 text-danger max-w-md truncate">{l.error || l.status}</td>
                            <td className="px-4 py-2.5 text-on-surface-variant tabular-nums">
                              {l.createdAt ? format(new Date(l.createdAt), 'MMM d HH:mm') : '—'}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                )}
              </div>
            </SectionCard>
          </div>
        )}
      </div>

      {/* Adjust AI Copilot Quota Modal */}
      <Dialog open={Boolean(quotaTenant)} onOpenChange={(v) => !v && setQuotaTenant(null)} size="sm" flush>
        <DialogHeader onClose={() => setQuotaTenant(null)}>
          <DialogTitle>Adjust Copilot AI Quota</DialogTitle>
          <DialogDescription>{quotaTenant?.name}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3.5">
          <Field label="Monthly Token Limit">
            <Input type="number" value={tokenQuotaInput} onChange={(e) => setTokenQuotaInput(e.target.value)} />
          </Field>
          <Field label="Monthly Request Limit">
            <Input type="number" value={reqQuotaInput} onChange={(e) => setReqQuotaInput(e.target.value)} />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setQuotaTenant(null)}>Cancel</Button>
          <Button loading={saveQuotaMutation.isPending} onClick={() => saveQuotaMutation.mutate()}>
            Save Quota
          </Button>
        </DialogFooter>
      </Dialog>
    </SuperAdminLayout>
  );
}
