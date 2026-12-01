import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '../../../lib/api';
import {
  TrendingUp,
  DollarSign,
  Zap,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Search,
  Filter,
  Layers,
} from 'lucide-react';

export default function DeliveryAnalyticsTab() {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterChannel, setFilterChannel] = useState<string>('ALL');

  const { data: auditData, isLoading, refetch, isRefetching } = useQuery({
    queryKey: ['communication', 'audit-logs'],
    queryFn: () => fetchApi('/communication/audit-logs?limit=50'),
    refetchInterval: 15000,
  });

  const logs = auditData?.logs || [];
  const total = auditData?.total || 0;
  const totalCostUsd = Number(auditData?.totalCostUsd || 0);
  const breakdown = auditData?.breakdown || [];

  // Calculate estimated savings: each Web Push / Socket dispatch saved $0.0095 in WhatsApp utility costs
  const pushCount = breakdown.find((b: any) => b.channel === 'WEB_PUSH')?.count || 0;
  const estimatedSavingsUsd = pushCount * 0.0095;

  // Compute actual delivery success rate from non-skipped logs
  const attemptedLogs = logs.filter((l: any) => l.status !== 'SKIPPED');
  const deliveredLogs = attemptedLogs.filter((l: any) => l.status === 'SENT' || l.status === 'DELIVERED');
  const deliveryRateStr = attemptedLogs.length > 0
    ? `${((deliveredLogs.length / attemptedLogs.length) * 100).toFixed(1)}%`
    : '—';

  const filteredLogs = logs.filter((log: any) => {
    const matchesSearch =
      (log.eventType || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (log.ticketId || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesChannel = filterChannel === 'ALL' || log.channel === filterChannel;
    return matchesSearch && matchesChannel;
  });

  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      {/* =========================================================================
          KEY STATS CARDS
         ========================================================================= */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-surface dark:bg-dark-surface border border-border dark:border-dark-border shadow-sm">
          <div className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">
            Total Dispatches (All Channels)
          </div>
          <div className="text-2xl font-bold text-on-surface dark:text-white mt-2">
            {total.toLocaleString()}
          </div>
          <div className="text-[11px] text-zinc-400 mt-1">Multi-channel operations logged</div>
        </div>

        <div className="p-5 rounded-2xl bg-surface dark:bg-dark-surface border border-border dark:border-dark-border shadow-sm">
          <div className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">
            Total Spend (All Channels)
          </div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-2">
            ${totalCostUsd.toFixed(3)}
          </div>
          <div className="text-[11px] text-zinc-400 mt-1">Actual Meta + SES expenditure</div>
        </div>

        <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-500/10 to-teal-500/10 border border-emerald-500/20 shadow-sm">
          <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
            Cost-Zero Savings (PWA + Push)
          </div>
          <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 mt-2">
            ${estimatedSavingsUsd.toFixed(2)}
          </div>
          <div className="text-[11px] text-emerald-600/80 mt-1">Saved vs sending paid WhatsApp messages</div>
        </div>

        <div className="p-5 rounded-2xl bg-surface dark:bg-dark-surface border border-border dark:border-dark-border shadow-sm">
          <div className="text-[11px] font-bold text-zinc-500 uppercase tracking-wider">
            Delivery Success Rate
          </div>
          <div className="text-2xl font-bold text-on-surface dark:text-white mt-2">
            {deliveryRateStr}
          </div>
          <div className="text-[11px] text-zinc-400 mt-1">Across Web Push, Email & WhatsApp</div>
        </div>
      </div>

      {/* =========================================================================
          CHANNEL BREAKDOWN
         ========================================================================= */}
      <div className="p-6 rounded-2xl bg-surface dark:bg-dark-surface border border-border dark:border-dark-border shadow-sm">
        <h4 className="text-sm font-bold text-on-surface dark:text-white mb-4">Volume by Delivery Channel</h4>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {breakdown.map((b: any) => (
            <div key={b.channel} className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-border dark:border-dark-border">
              <div className="text-xs font-bold text-zinc-500">{b.channel}</div>
              <div className="text-lg font-bold text-on-surface dark:text-white mt-1">
                {b.count.toLocaleString()} <span className="text-xs font-normal text-zinc-400">sends</span>
              </div>
              <div className="text-[11px] text-zinc-500 mt-0.5">${Number(b.costUsd || 0).toFixed(4)} USD</div>
            </div>
          ))}
        </div>
      </div>

      {/* =========================================================================
          LOGS STREAM TABLE
         ========================================================================= */}
      <div className="bg-surface dark:bg-dark-surface border border-border dark:border-dark-border rounded-2xl shadow-sm overflow-hidden">
        <div className="p-6 border-b border-border dark:border-dark-border flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-on-surface dark:text-white">
              Real-Time Communication Audit Log
            </h3>
            <p className="text-xs text-on-surface-variant dark:text-zinc-400 mt-0.5">
              Live audit stream of all dispatched customer messages across every channel.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                placeholder="Filter event or ticket..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-primary outline-none"
              />
            </div>

            <select
              value={filterChannel}
              onChange={(e) => setFilterChannel(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-zinc-900 border border-border dark:border-dark-border focus:ring-2 focus:ring-primary outline-none"
            >
              <option value="ALL">All Channels</option>
              <option value="WEB_PUSH">Web Push</option>
              <option value="EMAIL">Email (SES / SMTP)</option>
              <option value="WHATSAPP_META">WhatsApp Meta</option>
              <option value="WHATSAPP_EVO">WhatsApp Evolution</option>
              <option value="SMS">Fallback SMS</option>
            </select>

            <button
              onClick={() => refetch()}
              disabled={isRefetching}
              className="p-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefetching ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-zinc-50 dark:bg-zinc-900/60 text-[11px] font-bold text-zinc-500 uppercase tracking-wider border-b border-border dark:border-dark-border">
                <th className="py-3 px-4">Event</th>
                <th className="py-3 px-4">Channel</th>
                <th className="py-3 px-4">Ticket ID</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Est. Cost</th>
                <th className="py-3 px-4">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border dark:divide-dark-border text-xs">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-zinc-400">
                    No communication logs matching current filters.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log: any) => (
                  <tr key={log.id} className="hover:bg-zinc-50/50 dark:hover:bg-zinc-900/30 transition-colors">
                    <td className="py-3 px-4 font-bold text-on-surface dark:text-white">
                      {log.eventType}
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                        {log.channel}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-zinc-500">
                      {log.ticketId || '—'}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          log.status === 'DELIVERED' || log.status === 'SENT'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : log.status === 'SKIPPED'
                            ? 'bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                            : 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                        }`}
                      >
                        {log.status === 'DELIVERED' || log.status === 'SENT' ? (
                          <CheckCircle2 className="w-2.5 h-2.5" />
                        ) : log.status === 'SKIPPED' ? (
                          <Zap className="w-2.5 h-2.5" />
                        ) : (
                          <XCircle className="w-2.5 h-2.5" />
                        )}
                        {log.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      ${Number(log.estimatedCostUsd || 0).toFixed(4)}
                    </td>
                    <td className="py-3 px-4 text-zinc-400 text-[11px]">
                      {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

