import React, { useState } from 'react';
import Head from 'next/head';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import SuperAdminLayout from '../../components/SuperAdminLayout';
import { fetchApi } from '../../lib/api';
import {
  Sparkles,
  Zap,
  Activity,
  Search,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Coins,
  RefreshCw,
  Sliders,
  X,
  Layers,
  ChevronRight,
  TrendingUp,
  Cpu,
  BarChart3,
  Building2,
  Eye,
  SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';

export default function SuperAdminCopilotPage() {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'normal' | 'warning' | 'exceeded'>('all');
  const [scopeFilter, setScopeFilter] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'overview' | 'tenants' | 'logs'>('overview');

  // Selected Tenant for Quota Adjustment Modal
  const [editingTenant, setEditingTenant] = useState<any | null>(null);
  const [tokenQuotaInput, setTokenQuotaInput] = useState<number>(250000);
  const [requestQuotaInput, setRequestQuotaInput] = useState<number>(500);

  // Selected Log for Inspection Modal
  const [inspectingLog, setInspectingLog] = useState<any | null>(null);

  // Fetch Super Admin Stats
  const { data, isLoading, isRefetching, refetch } = useQuery({
    queryKey: ['super-admin-copilot-stats'],
    queryFn: () => fetchApi('/copilot/admin/stats'),
    refetchInterval: 30000,
  });

  // Mutation to update tenant AI quota
  const updateQuotaMutation = useMutation({
    mutationFn: async ({
      tenantId,
      monthlyTokenQuota,
      monthlyRequestQuota,
    }: {
      tenantId: string;
      monthlyTokenQuota: number;
      monthlyRequestQuota: number;
    }) => {
      return fetchApi(`/copilot/admin/tenant/${tenantId}/quota`, {
        method: 'POST',
        body: JSON.stringify({ monthlyTokenQuota, monthlyRequestQuota }),
      });
    },
    onSuccess: () => {
      toast.success('Tenant AI credit quota updated successfully');
      setEditingTenant(null);
      queryClient.invalidateQueries({ queryKey: ['super-admin-copilot-stats'] });
    },
    onError: (err: any) => {
      toast.error(`Failed to update quota: ${err.message || 'Unknown error'}`);
    },
  });

  const summary = data?.summary || {
    totalRequests: 0,
    requestsToday: 0,
    requestsMonth: 0,
    totalTokens: 0,
    tokensToday: 0,
    tokensMonth: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    avgLatencyMs: 240,
    estimatedSavingsUsd: 0,
    activeTenantsCount: 0,
  };

  const engines = data?.engines || [];
  const tenantUsage: any[] = data?.tenantUsage || [];
  const recentLogs: any[] = data?.recentLogs || [];

  // Filtered tenants
  const filteredTenants = tenantUsage.filter((t) => {
    const matchesSearch =
      t.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.subdomain.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.plan.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesStatus = statusFilter === 'all' || t.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  // Filtered logs
  const filteredLogs = recentLogs.filter((l) => {
    if (scopeFilter === 'all') return true;
    return l.scope === scopeFilter;
  });

  const handleOpenQuotaModal = (tenant: any) => {
    setEditingTenant(tenant);
    setTokenQuotaInput(tenant.tokenQuota || 250000);
    setRequestQuotaInput(tenant.requestQuota || 500);
  };

  const handleSaveQuota = () => {
    if (!editingTenant) return;
    updateQuotaMutation.mutate({
      tenantId: editingTenant.tenantId,
      monthlyTokenQuota: Number(tokenQuotaInput),
      monthlyRequestQuota: Number(requestQuotaInput),
    });
  };

  return (
    <SuperAdminLayout
      pageTitle="Copilot AI & Token Intelligence"
      pageSubtitle="Platform-wide LLM token throughput, multi-tier engine telemetry, and tenant credit quota controls"
    >
      <Head>
        <title>Copilot AI & Tokens | Super Admin</title>
      </Head>

      <div className="w-full mx-auto px-4 sm:px-6 lg:px-8 space-y-8 pb-16 animate-in fade-in duration-300">
        {/* ── TOP HERO HEADER & CONTROLS ── */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 dark:border-white/10 pb-6">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-sky-500 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-sky-500/20">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-2xl font-black tracking-tight text-gray-900 dark:text-white uppercase flex items-center gap-2">
                  <span>Qmova Copilot Engine Intelligence</span>
                </h1>
                <p className="text-xs text-gray-500 dark:text-zinc-400">
                  Adaptive Multi-Tier Architecture • Google Gemini 3.5 Lite + Groq LPUs + Neural Fallback
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>3 Inference Engines Active</span>
            </div>

            <button
              onClick={() => refetch()}
              disabled={isLoading || isRefetching}
              className="p-2 rounded-xl border border-gray-200 dark:border-white/10 hover:bg-gray-100 dark:hover:bg-white/5 text-gray-600 dark:text-zinc-300 transition-colors disabled:opacity-50"
              title="Refresh Telemetry"
            >
              <RefreshCw className={`w-4 h-4 ${isRefetching ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* ── TOP BENTO KPI CARDS ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Card 1: Total Invocations */}
          <div className="p-5 rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/70 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-indigo-600 dark:text-indigo-400 mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                Total Invocations
              </span>
              <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-500/10">
                <Activity className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-black text-gray-900 dark:text-white">
                {isLoading ? '...' : summary.totalRequests.toLocaleString()}
              </div>
              <div className="text-[11px] text-gray-500 dark:text-zinc-400 mt-1 flex items-center gap-1.5 font-medium">
                <span className="text-emerald-500 font-semibold">{summary.requestsToday} today</span>
                <span>•</span>
                <span>{summary.requestsMonth} this month</span>
              </div>
            </div>
          </div>

          {/* Card 2: Token Throughput */}
          <div className="p-5 rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/70 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-sky-600 dark:text-sky-400 mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                Token Throughput
              </span>
              <div className="p-2 rounded-xl bg-sky-50 dark:bg-sky-500/10">
                <BarChart3 className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-black text-gray-900 dark:text-white">
                {isLoading ? '...' : summary.totalTokens.toLocaleString()}
              </div>
              <div className="text-[11px] text-gray-500 dark:text-zinc-400 mt-1 font-mono">
                IN: {summary.totalInputTokens.toLocaleString()} | OUT: {summary.totalOutputTokens.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Card 3: Engine Latency */}
          <div className="p-5 rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/70 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                Avg Response Latency
              </span>
              <div className="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/10">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-black text-gray-900 dark:text-white flex items-baseline gap-1.5">
                <span>{isLoading ? '...' : summary.avgLatencyMs}</span>
                <span className="text-xs font-bold text-gray-500 dark:text-zinc-400">ms</span>
              </div>
              <div className="text-[11px] text-emerald-500 font-medium mt-1">
                ⚡ Groq LPU sub-200ms active
              </div>
            </div>
          </div>

          {/* Card 4: Commercial Value Saved */}
          <div className="p-5 rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/70 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-amber-600 dark:text-amber-400 mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                Free-Tier Savings
              </span>
              <div className="p-2 rounded-xl bg-amber-50 dark:bg-amber-500/10">
                <Coins className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-black text-emerald-500">
                ${isLoading ? '...' : summary.estimatedSavingsUsd.toFixed(2)}
              </div>
              <div className="text-[11px] text-gray-500 dark:text-zinc-400 mt-1">
                vs GPT-4o commercial rates
              </div>
            </div>
          </div>

          {/* Card 5: Active Workspaces */}
          <div className="p-5 rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/70 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between text-purple-600 dark:text-purple-400 mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-gray-500 dark:text-zinc-400">
                Active Workspaces
              </span>
              <div className="p-2 rounded-xl bg-purple-50 dark:bg-purple-500/10">
                <Building2 className="w-4 h-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-black text-gray-900 dark:text-white">
                {isLoading ? '...' : summary.activeTenantsCount}
              </div>
              <div className="text-[11px] text-gray-500 dark:text-zinc-400 mt-1">
                Businesses utilizing AI this month
              </div>
            </div>
          </div>
        </div>

        {/* ── NAVIGATION TABS ── */}
        <div className="flex items-center gap-2 border-b border-gray-200 dark:border-white/10">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-4 py-3 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 ${
              activeTab === 'overview'
                ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                : 'border-transparent text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <Cpu className="w-4 h-4" />
            <span>Engines & Architecture</span>
          </button>
          <button
            onClick={() => setActiveTab('tenants')}
            className={`px-4 py-3 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 ${
              activeTab === 'tenants'
                ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                : 'border-transparent text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Tenant Quotas & Usage ({tenantUsage.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('logs')}
            className={`px-4 py-3 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-2 ${
              activeTab === 'logs'
                ? 'border-indigo-600 text-indigo-600 dark:border-indigo-400 dark:text-indigo-400'
                : 'border-transparent text-gray-500 dark:text-zinc-400 hover:text-gray-900 dark:hover:text-white'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>Live Audit Stream</span>
          </button>
        </div>

        {/* ── SECTION 1: ENGINES & ARCHITECTURE ── */}
        {activeTab === 'overview' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-black text-gray-900 dark:text-white uppercase tracking-tight">
                Inference Engines & Model Health
              </h2>
              <p className="text-xs text-gray-500 dark:text-zinc-400 mt-1">
                Real-time provider routing, token allowances, latency benchmarks, and operational status.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {engines.map((eng: any) => (
                <div
                  key={eng.id}
                  className="rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 flex flex-col justify-between space-y-5 shadow-sm"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/20">
                        {eng.tier}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                          eng.status === 'OPERATIONAL'
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            eng.status === 'OPERATIONAL' ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'
                          }`}
                        />
                        <span>{eng.status}</span>
                      </span>
                    </div>

                    <div>
                      <h3 className="text-base font-extrabold text-gray-900 dark:text-white">
                        {eng.name}
                      </h3>
                      <div className="text-xs font-mono text-gray-500 dark:text-zinc-400 mt-0.5">
                        {eng.engineCode}
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 space-y-1.5 text-xs">
                      <div className="flex justify-between text-gray-600 dark:text-zinc-400">
                        <span>Provider:</span>
                        <span className="font-semibold text-gray-900 dark:text-zinc-200">{eng.provider}</span>
                      </div>
                      <div className="flex justify-between text-gray-600 dark:text-zinc-400">
                        <span>Daily Allowance:</span>
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400 font-mono">
                          {eng.dailyLimit}
                        </span>
                      </div>
                      <div className="flex justify-between text-gray-600 dark:text-zinc-400">
                        <span>Throughput Limit:</span>
                        <span className="font-semibold text-gray-900 dark:text-zinc-200 font-mono">
                          {eng.rpmLimit} | {eng.tpmLimit}
                        </span>
                      </div>
                      <div className="flex justify-between text-gray-600 dark:text-zinc-400">
                        <span>Cost Incurred:</span>
                        <span className="font-semibold text-emerald-500">{eng.costActual}</span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-gray-200 dark:border-zinc-800/80 flex items-center justify-between text-xs">
                    <div>
                      <div className="text-[10px] text-gray-400 dark:text-zinc-500 uppercase font-semibold">
                        Invocations
                      </div>
                      <div className="text-sm font-black text-gray-900 dark:text-white">
                        {eng.requests.toLocaleString()}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] text-gray-400 dark:text-zinc-500 uppercase font-semibold">
                        Speed Benchmark
                      </div>
                      <div className="text-sm font-black text-emerald-500 font-mono">
                        {eng.avgLatencyMs}ms
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* White-Label Assurance Banner */}
            <div className="p-5 rounded-2xl border border-sky-500/20 bg-sky-500/5 flex items-start gap-3">
              <div className="p-2 rounded-xl bg-sky-500/10 text-sky-400 shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4 className="text-sm font-bold text-gray-900 dark:text-white">
                  100% White-Labeled Customer Experience Active
                </h4>
                <p className="text-xs text-gray-600 dark:text-zinc-400 leading-relaxed">
                  Tenant workspaces and business owners only see proprietary branding (<strong>Qmova Copilot</strong>, <strong>Qmova Copilot Ultra-Fast</strong>, and <strong>Qmova Copilot Deep Reasoning</strong>). All underlying Google Gemini and Groq model names are strictly contained within this Super Admin telemetry view.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ── SECTION 2: TENANT QUOTAS & MONITORING ── */}
        {activeTab === 'tenants' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-black text-gray-900 dark:text-white uppercase tracking-tight">
                  Tenant AI Quota & Consumption
                </h2>
                <p className="text-xs text-gray-500 dark:text-zinc-400 mt-1">
                  Track tokens used per workspace this billing month and adjust custom token limits.
                </p>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search tenant or plan..."
                    className="pl-8 pr-3 py-1.5 rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-gray-900 dark:text-zinc-100 placeholder:text-gray-400 outline-none focus:border-indigo-500 w-52"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(e: any) => setStatusFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-gray-900 dark:text-zinc-100 outline-none"
                >
                  <option value="all">All Health States</option>
                  <option value="normal">Normal (&lt;80%)</option>
                  <option value="warning">Warning (&gt;80%)</option>
                  <option value="exceeded">Exceeded (100%)</option>
                </select>
              </div>
            </div>

            {/* Table */}
            <div className="rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 dark:bg-zinc-900/60 border-b border-gray-200 dark:border-zinc-800 text-gray-500 dark:text-zinc-400 font-semibold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-5 py-3.5">Business / Tenant</th>
                      <th className="px-4 py-3.5">Subscription Plan</th>
                      <th className="px-4 py-3.5">Requests (Month)</th>
                      <th className="px-4 py-3.5">Tokens Used</th>
                      <th className="px-4 py-3.5">Monthly Quota</th>
                      <th className="px-4 py-3.5 min-w-[160px]">Quota Utilization</th>
                      <th className="px-4 py-3.5">Status</th>
                      <th className="px-5 py-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-zinc-800/80 text-gray-700 dark:text-zinc-300">
                    {filteredTenants.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-5 py-10 text-center text-gray-400 dark:text-zinc-500">
                          No tenants matching filters
                        </td>
                      </tr>
                    ) : (
                      filteredTenants.map((t) => (
                        <tr key={t.tenantId} className="hover:bg-gray-50/50 dark:hover:bg-white/[0.02] transition-colors">
                          <td className="px-5 py-4">
                            <div className="font-bold text-gray-900 dark:text-white">{t.name}</div>
                            <div className="text-[11px] text-gray-500 dark:text-zinc-500 font-mono">
                              {t.subdomain}.qmova.com
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            <span className="font-semibold text-gray-900 dark:text-zinc-200">{t.plan}</span>
                            <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-zinc-800 text-gray-500 dark:text-zinc-400">
                              {t.subscriptionStatus}
                            </span>
                          </td>
                          <td className="px-4 py-4 font-mono font-medium">{t.requestsMonth.toLocaleString()}</td>
                          <td className="px-4 py-4 font-mono font-bold text-gray-900 dark:text-zinc-100">
                            {t.tokensMonth.toLocaleString()}
                          </td>
                          <td className="px-4 py-4 font-mono text-gray-500 dark:text-zinc-400">
                            {t.tokenQuota.toLocaleString()}
                          </td>
                          <td className="px-4 py-4">
                            <div className="space-y-1">
                              <div className="flex justify-between text-[10px] font-mono">
                                <span>{t.percentUsed}%</span>
                                <span className="text-gray-400">
                                  {Math.max(0, t.tokenQuota - t.tokensMonth).toLocaleString()} left
                                </span>
                              </div>
                              <div className="h-1.5 w-full bg-gray-100 dark:bg-zinc-800 rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full transition-all duration-300 ${
                                    t.percentUsed >= 100
                                      ? 'bg-rose-500'
                                      : t.percentUsed >= 80
                                      ? 'bg-amber-500'
                                      : 'bg-indigo-500'
                                  }`}
                                  style={{ width: `${Math.min(100, t.percentUsed)}%` }}
                                />
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-4">
                            {t.status === 'exceeded' ? (
                              <span className="px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-500 border border-rose-500/20 text-[10px] font-bold uppercase">
                                Limit Reached
                              </span>
                            ) : t.status === 'warning' ? (
                              <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500 border border-amber-500/20 text-[10px] font-bold uppercase">
                                Near Quota
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 text-[10px] font-bold uppercase">
                                Normal
                              </span>
                            )}
                          </td>
                          <td className="px-5 py-4 text-right">
                            <button
                              onClick={() => handleOpenQuotaModal(t)}
                              className="px-2.5 py-1 rounded-lg border border-gray-200 dark:border-zinc-800 hover:border-indigo-500 text-gray-700 dark:text-zinc-300 hover:text-indigo-600 dark:hover:text-indigo-400 text-xs font-semibold transition-colors flex items-center gap-1.5 ml-auto"
                            >
                              <SlidersHorizontal className="w-3.5 h-3.5" />
                              <span>Adjust</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ── SECTION 3: LIVE AUDIT STREAM ── */}
        {activeTab === 'logs' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-black text-gray-900 dark:text-white uppercase tracking-tight">
                  Live AI Execution Audit Stream
                </h2>
                <p className="text-xs text-gray-500 dark:text-zinc-400 mt-1">
                  Real-time audit log of the latest 50 Copilot invocations across all business workspaces.
                </p>
              </div>

              {/* Scope filter */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500 dark:text-zinc-400 font-medium">Scope:</span>
                <select
                  value={scopeFilter}
                  onChange={(e) => setScopeFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-gray-900 dark:text-zinc-100 outline-none"
                >
                  <option value="all">All Scopes</option>
                  <option value="operations">Operations & Catalog</option>
                  <option value="analytics">Analytics & Causality</option>
                  <option value="onboarding">Dynamic Onboarding</option>
                </select>
              </div>
            </div>

            <div className="rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 dark:bg-zinc-900/60 border-b border-gray-200 dark:border-zinc-800 text-gray-500 dark:text-zinc-400 font-semibold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-5 py-3.5">Timestamp</th>
                      <th className="px-4 py-3.5">Workspace</th>
                      <th className="px-4 py-3.5">Scope</th>
                      <th className="px-4 py-3.5">Underlying Model</th>
                      <th className="px-4 py-3.5">Latency</th>
                      <th className="px-4 py-3.5">Tokens (IN/OUT)</th>
                      <th className="px-5 py-3.5">Response Preview</th>
                      <th className="px-4 py-3.5 text-right">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200 dark:divide-zinc-800/80 text-gray-700 dark:text-zinc-300 font-mono text-[11px]">
                    {filteredLogs.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-5 py-10 text-center text-gray-400 dark:text-zinc-500 font-sans">
                          No execution logs found
                        </td>
                      </tr>
                    ) : (
                      filteredLogs.map((log) => (
                        <tr key={log.id} className="hover:bg-gray-50/50 dark:hover:bg-white/[0.02] transition-colors">
                          <td className="px-5 py-3 text-gray-500 dark:text-zinc-400 whitespace-nowrap">
                            {new Date(log.createdAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })}
                          </td>
                          <td className="px-4 py-3 font-sans font-semibold text-gray-900 dark:text-white whitespace-nowrap">
                            {log.tenantName}
                          </td>
                          <td className="px-4 py-3 font-sans">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                                log.scope === 'analytics'
                                  ? 'bg-sky-500/10 text-sky-400 border border-sky-500/20'
                                  : log.scope === 'onboarding'
                                  ? 'bg-purple-500/10 text-purple-400 border border-purple-500/20'
                                  : 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                              }`}
                            >
                              {log.scope}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-gray-600 dark:text-zinc-400">
                            {log.modelUsed}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`font-semibold ${
                                log.latencyMs < 300
                                  ? 'text-emerald-500'
                                  : log.latencyMs < 1000
                                  ? 'text-sky-400'
                                  : 'text-amber-500'
                              }`}
                            >
                              {log.latencyMs}ms
                            </span>
                          </td>
                          <td className="px-4 py-3 text-gray-500 dark:text-zinc-400">
                            {log.inputTokens} / {log.outputTokens} ({log.totalTokens})
                          </td>
                          <td className="px-5 py-3 font-sans text-gray-600 dark:text-zinc-300 max-w-xs truncate">
                            {log.previewText}
                          </td>
                          <td className="px-4 py-3 text-right font-sans">
                            <button
                              onClick={() => setInspectingLog(log)}
                              className="p-1 rounded-lg hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-500 dark:text-zinc-400 hover:text-indigo-500 transition-colors"
                              title="Inspect Execution Trace"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ── MODAL: ADJUST TENANT AI QUOTA ── */}
        {editingTenant && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="bg-white dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800 rounded-2xl w-full max-w-md p-6 shadow-2xl space-y-5 animate-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between pb-3 border-b border-gray-200 dark:border-zinc-800">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                    <Sliders className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-gray-900 dark:text-white">
                      Adjust AI Credit Quota
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-zinc-400">
                      {editingTenant.name} ({editingTenant.subdomain})
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setEditingTenant(null)}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4">
                {/* Monthly Token Quota */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-zinc-400 mb-1.5">
                    Monthly Token Quota
                  </label>
                  <input
                    type="number"
                    value={tokenQuotaInput}
                    onChange={(e) => setTokenQuotaInput(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-900 text-sm font-mono text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                  />
                  {/* Preset Buttons */}
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {[100000, 250000, 500000, 1000000, 5000000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setTokenQuotaInput(preset)}
                        className={`text-[10px] font-mono px-2 py-1 rounded-lg border transition-colors ${
                          tokenQuotaInput === preset
                            ? 'bg-indigo-500 text-white border-indigo-500'
                            : 'border-gray-200 dark:border-zinc-800 hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-600 dark:text-zinc-300'
                        }`}
                      >
                        {preset >= 1000000 ? `${preset / 1000000}M` : `${preset / 1000}k`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Monthly Request Quota */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-zinc-400 mb-1.5">
                    Monthly Request Quota
                  </label>
                  <input
                    type="number"
                    value={requestQuotaInput}
                    onChange={(e) => setRequestQuotaInput(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-zinc-800 bg-gray-50 dark:bg-zinc-900 text-sm font-mono text-gray-900 dark:text-white outline-none focus:border-indigo-500"
                  />
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {[200, 500, 1000, 2500, 10000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setRequestQuotaInput(preset)}
                        className={`text-[10px] font-mono px-2 py-1 rounded-lg border transition-colors ${
                          requestQuotaInput === preset
                            ? 'bg-indigo-500 text-white border-indigo-500'
                            : 'border-gray-200 dark:border-zinc-800 hover:bg-gray-100 dark:hover:bg-zinc-800 text-gray-600 dark:text-zinc-300'
                        }`}
                      >
                        {preset.toLocaleString()} reqs
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-gray-200 dark:border-zinc-800 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingTenant(null)}
                  className="px-4 py-2 rounded-xl border border-gray-200 dark:border-zinc-800 text-xs font-semibold text-gray-600 dark:text-zinc-300 hover:bg-gray-100 dark:hover:bg-zinc-800 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveQuota}
                  disabled={updateQuotaMutation.isPending}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition-all shadow-md shadow-indigo-500/20 disabled:opacity-50"
                >
                  {updateQuotaMutation.isPending ? 'Saving...' : 'Save AI Quota'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── MODAL: INSPECT EXECUTION TRACE ── */}
        {inspectingLog && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150">
            <div className="bg-white dark:bg-zinc-950 border border-gray-200 dark:border-zinc-800 rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl animate-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between p-5 border-b border-gray-200 dark:border-zinc-800">
                <div className="flex items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400">
                    <Eye className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-gray-900 dark:text-white">
                      Copilot Execution Trace
                    </h3>
                    <p className="text-xs text-gray-500 dark:text-zinc-400">
                      {inspectingLog.tenantName} • {inspectingLog.scope} • {inspectingLog.modelUsed}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setInspectingLog(null)}
                  className="p-1.5 rounded-lg text-gray-400 hover:text-gray-900 dark:hover:text-white transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4 text-xs font-sans">
                {/* Metrics Bar */}
                <div className="grid grid-cols-4 gap-3 p-3 rounded-xl bg-gray-50 dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 font-mono">
                  <div>
                    <div className="text-[10px] text-gray-400 dark:text-zinc-500 font-sans uppercase">
                      Latency
                    </div>
                    <div className="font-bold text-emerald-500">{inspectingLog.latencyMs}ms</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-gray-400 dark:text-zinc-500 font-sans uppercase">
                      Input Tokens
                    </div>
                    <div className="font-bold text-gray-900 dark:text-white">
                      {inspectingLog.inputTokens}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-gray-400 dark:text-zinc-500 font-sans uppercase">
                      Output Tokens
                    </div>
                    <div className="font-bold text-gray-900 dark:text-white">
                      {inspectingLog.outputTokens}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-gray-400 dark:text-zinc-500 font-sans uppercase">
                      Staged Drafts
                    </div>
                    <div className="font-bold text-sky-400">{inspectingLog.draftCount}</div>
                  </div>
                </div>

                {/* Generated Text */}
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-gray-600 dark:text-zinc-400 mb-1.5">
                    Generated Response
                  </div>
                  <div className="p-4 rounded-xl bg-gray-50 dark:bg-zinc-900/80 border border-gray-200 dark:border-zinc-800 text-gray-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto">
                    {inspectingLog.fullText}
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-gray-200 dark:border-zinc-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => setInspectingLog(null)}
                  className="px-4 py-2 rounded-xl bg-gray-100 dark:bg-zinc-800 hover:bg-gray-200 dark:hover:bg-zinc-700 text-gray-900 dark:text-white text-xs font-bold transition-colors"
                >
                  Close Trace
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </SuperAdminLayout>
  );
}

