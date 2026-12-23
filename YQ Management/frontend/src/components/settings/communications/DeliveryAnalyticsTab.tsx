import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  CheckCircle2,
  DollarSign,
  Layers,
  RefreshCw,
  Search,
  TrendingUp,
  XCircle,
  Zap,
} from 'lucide-react';
import { fetchApi } from '../../../lib/api';
import { cn } from '@/lib/utils';
import {
  Badge,
  Button,
  Input,
  MetricTile,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  fieldBase,
} from '../../ui';

const CHANNEL_LABELS: Record<string, string> = {
  WEB_PUSH: 'Phone and browser alerts',
  EMAIL: 'Email',
  SMS: 'SMS',
  WHATSAPP_META: 'WhatsApp (official)',
  WHATSAPP_EVO: 'WhatsApp (QR code)',
};
const channelLabel = (channel: string) => CHANNEL_LABELS[channel] || channel;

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

  const pushCount = breakdown.find((b: AnyFixMe) => b.channel === 'WEB_PUSH')?.count || 0;
  const estimatedSavingsUsd = pushCount * 0.0095;

  const attemptedLogs = logs.filter((l: AnyFixMe) => l.status !== 'SKIPPED');
  const deliveredLogs = attemptedLogs.filter(
    (l: AnyFixMe) => l.status === 'SENT' || l.status === 'DELIVERED',
  );
  const deliveryRateStr =
    attemptedLogs.length > 0
      ? `${((deliveredLogs.length / attemptedLogs.length) * 100).toFixed(1)}%`
      : '—';

  const filteredLogs = logs.filter((log: AnyFixMe) => {
    const matchesSearch =
      (log.eventType || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (log.ticketId || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesChannel = filterChannel === 'ALL' || log.channel === filterChannel;
    return matchesSearch && matchesChannel;
  });

  return (
    <div className="space-y-6">
      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricTile
          label="Total Dispatches"
          value={isLoading ? '—' : total.toLocaleString()}
          sublabel="Multi-channel operations logged"
          icon={<Layers />}
        />
        <MetricTile
          label="Total Channel Spend"
          value={`$${totalCostUsd.toFixed(3)}`}
          sublabel="Actual Meta & SES expenditure"
          icon={<DollarSign />}
          tone="success"
        />
        <MetricTile
          label="Cost-Zero Savings"
          value={`$${estimatedSavingsUsd.toFixed(2)}`}
          sublabel="Saved via PWA & Web Push"
          icon={<Zap />}
          tone="success"
        />
        <MetricTile
          label="Delivery Success Rate"
          value={deliveryRateStr}
          sublabel="Across Web Push, Email & WhatsApp"
          icon={<TrendingUp />}
          tone="primary"
        />
      </div>

      {/* Volume by Channel */}
      <SectionCard>
        <SectionCardHeader
          title="Volume by Delivery Channel"
          description="Cumulative send counts and attributed provider costs."
        />
        <SectionCardBody>
          {breakdown.length === 0 ? (
            <p className="text-xs text-on-surface-variant">
              No channel delivery metrics recorded yet.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {breakdown.map((b: AnyFixMe) => (
                <div
                  key={b.channel}
                  className="rounded-xl border border-border bg-surface-container-low p-3.5"
                >
                  <div className="text-xs font-medium text-on-surface-variant">{channelLabel(b.channel)}</div>
                  <div className="mt-1 text-lg font-semibold tabular-nums text-on-surface">
                    {Number(b.count || 0).toLocaleString()}{' '}
                    <span className="text-xs font-normal text-on-surface-variant">sends</span>
                  </div>
                  <div className="mt-0.5 font-mono text-xs text-on-surface-variant">
                    ${Number(b.costUsd || 0).toFixed(4)} USD
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCardBody>
      </SectionCard>

      {/* Live Communication Audit Log */}
      <SectionCard>
        <SectionCardHeader
          title="Real-Time Communication Audit Log"
          description="Live stream of all dispatched customer messages across every channel."
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-on-surface-variant" />
                <Input
                  type="text"
                  placeholder="Filter event or ticket..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 w-44 pl-8 text-xs sm:w-52"
                />
              </div>

              <select
                value={filterChannel}
                onChange={(e) => setFilterChannel(e.target.value)}
                aria-label="Filter communication logs by channel"
                className={cn(fieldBase, 'h-8 w-auto cursor-pointer px-2.5 text-xs')}
              >
                <option value="ALL">All Channels</option>
                <option value="WEB_PUSH">Web Push</option>
                <option value="EMAIL">Email (SES / SMTP)</option>
                <option value="WHATSAPP_META">WhatsApp (official)</option>
                <option value="WHATSAPP_EVO">WhatsApp (QR code)</option>
              </select>

              <Button
                type="button"
                variant="outline"
                size="icon-sm"
                onClick={() => refetch()}
                disabled={isRefetching}
                aria-label="Refresh communication audit logs"
              >
                <RefreshCw className={cn('size-3.5', isRefetching && 'animate-spin')} />
              </Button>
            </div>
          }
        />

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead className="sticky top-0 bg-surface-container-low">
              <tr className="border-b border-border text-xs font-medium text-on-surface-variant">
                <th className="px-5 py-3">Event</th>
                <th className="px-4 py-3">Channel</th>
                <th className="px-4 py-3">Ticket ID</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Est. Cost</th>
                <th className="px-5 py-3 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-xs">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-on-surface-variant">
                    No communication logs matching current filters.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((log: AnyFixMe) => {
                  const delivered = log.status === 'DELIVERED' || log.status === 'SENT';
                  const skipped = log.status === 'SKIPPED';
                  return (
                    <tr
                      key={log.id}
                      className="transition-colors hover:bg-surface-container-low/60"
                    >
                      <td className="px-5 py-3 font-medium text-on-surface">{log.eventType}</td>
                      <td className="px-4 py-3">
                        <Badge tone="neutral" size="sm">
                          {channelLabel(log.channel)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-on-surface-variant">
                        {log.ticketId || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={delivered ? 'success' : skipped ? 'info' : 'danger'}
                          size="sm"
                        >
                          {delivered ? (
                            <CheckCircle2 className="size-3" />
                          ) : skipped ? (
                            <Zap className="size-3" />
                          ) : (
                            <XCircle className="size-3" />
                          )}
                          {log.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-on-surface">
                        ${Number(log.estimatedCostUsd || 0).toFixed(4)}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums text-on-surface-variant">
                        {new Date(log.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
}
