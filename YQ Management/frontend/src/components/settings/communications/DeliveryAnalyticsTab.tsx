import React, { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Inbox, RefreshCw } from 'lucide-react';
import { fetchApi } from '../../../lib/api';
import { messageKind } from '../../../lib/message-kind';
import { cn } from '@/lib/utils';
import {
  Badge,
  Button,
  EmptyState,
  MetricTile,
  Notice,
  SectionCard,
  SectionCardHeader,
  Spinner,
  Switch,
  fieldBase,
} from '../../ui';

interface LoggedMessage {
  id: string;
  eventType: string;
  channel: string;
  status: string;
  createdAt: string;
  ticket?: string;
  customerName?: string;
}

interface MessageLog {
  logs: LoggedMessage[];
  total: number;
  /** The last 30 days, counted per channel and result. */
  recent: { channel: string; status: string; count: number }[];
}

const CHANNELS: Record<string, string> = {
  WHATSAPP: 'WhatsApp',
  EMAIL: 'Email',
  SMS: 'SMS',
  WEB_PUSH: 'Phone alert',
};
const channelName = (channel: string) =>
  Object.entries(CHANNELS).find(([key]) => channel.startsWith(key))?.[1] ?? channel;

function result(status: string): { label: string; tone: 'success' | 'neutral' | 'danger' } {
  if (status === 'FAILED') return { label: 'Not delivered', tone: 'danger' };
  if (status === 'SKIPPED') return { label: 'Not needed', tone: 'neutral' };
  if (status === 'QUEUED') return { label: 'On its way', tone: 'neutral' };
  return { label: 'Sent', tone: 'success' };
}

const PAGE = 50;

/** Every message Qmova sent to a customer, newest first. */
export default function DeliveryAnalyticsTab() {
  const [channel, setChannel] = useState('');
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(0);

  const { data, isLoading, isError, refetch, isFetching } = useQuery<MessageLog>({
    queryKey: ['communication', 'audit-logs', channel, failed, page],
    queryFn: () =>
      fetchApi(
        `/communication/audit-logs?limit=${PAGE}&skip=${page * PAGE}&channel=${channel}&failed=${failed}`,
      ) as Promise<MessageLog>,
    refetchInterval: 15000,
    placeholderData: keepPreviousData,
  });

  const logs = data?.logs ?? [];
  const total = data?.total ?? 0;
  const count = (match: (r: MessageLog['recent'][number]) => boolean) =>
    (data?.recent ?? []).filter(match).reduce((sum, r) => sum + r.count, 0);
  const sent = (key: string) => count((r) => r.channel.startsWith(key) && !['SKIPPED', 'FAILED'].includes(r.status));
  const notDelivered = count((r) => r.status === 'FAILED');

  if (isError) {
    return (
      <Notice
        tone="danger"
        title="The message log could not be loaded"
        action={
          <Button type="button" size="sm" variant="outline" onClick={() => refetch()}>
            Try again
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <section aria-label="The last 30 days" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <MetricTile label="WhatsApp" value={sent('WHATSAPP').toLocaleString()} sublabel="sent in 30 days" />
        <MetricTile label="Email" value={sent('EMAIL').toLocaleString()} sublabel="sent in 30 days" />
        <MetricTile label="Phone alerts" value={sent('WEB_PUSH').toLocaleString()} sublabel="sent in 30 days" />
        <MetricTile
          label="Not delivered"
          value={notDelivered.toLocaleString()}
          sublabel="in 30 days"
          tone={notDelivered > 0 ? 'danger' : 'default'}
        />
      </section>

      <SectionCard>
        <SectionCardHeader
          title="Messages sent to customers"
          description="A message is not needed when the customer already had the page open or was told another way."
        />
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-border px-5 py-3">
          <select
            value={channel}
            onChange={(e) => {
              setChannel(e.target.value);
              setPage(0);
            }}
            aria-label="Show messages sent by"
            className={cn(fieldBase, 'h-11 w-auto cursor-pointer')}
          >
            <option value="">All messages</option>
            {Object.entries(CHANNELS).map(([key, name]) => (
              <option key={key} value={key}>
                {name}
              </option>
            ))}
          </select>
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-on-surface">
            <Switch
              aria-label="Only messages that were not delivered"
              checked={failed}
              onCheckedChange={(next) => {
                setFailed(next);
                setPage(0);
              }}
            />
            Only not delivered
          </label>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="ml-auto"
            onClick={() => refetch()}
            aria-label="Load the newest messages"
          >
            <RefreshCw className={cn('size-4', isFetching && 'animate-spin')} />
          </Button>
        </div>

        {isLoading ? (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        ) : logs.length === 0 ? (
          <EmptyState
            icon={<Inbox />}
            title={channel || failed ? 'Nothing found' : 'No messages yet'}
            description={
              channel || failed
                ? 'Try another choice above.'
                : 'Messages show here as soon as a customer books, joins a line or is called.'
            }
          />
        ) : (
          <ul className="divide-y divide-border">
            {logs.map((log) => {
              const { label, tone } = result(log.status);
              return (
                <li key={log.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-on-surface">
                      {messageKind({ isAutomated: true, automatedType: log.eventType })}
                      <span className="font-normal text-on-surface-variant"> by {channelName(log.channel)}</span>
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {[
                        log.customerName,
                        log.ticket && `ticket ${log.ticket}`,
                        new Date(log.createdAt).toLocaleString([], {
                          day: 'numeric',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        }),
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                  </div>
                  <Badge tone={tone} size="sm">
                    {label}
                  </Badge>
                </li>
              );
            })}
          </ul>
        )}

        {total > PAGE && (
          <div className="flex items-center justify-between gap-3 border-t border-border px-5 py-3 text-sm text-on-surface-variant">
            <span className="tabular-nums">
              {page * PAGE + 1} to {Math.min((page + 1) * PAGE, total)} of {total.toLocaleString()}
            </span>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant="outline" disabled={page === 0} onClick={() => setPage(page - 1)}>
                Newer
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={(page + 1) * PAGE >= total}
                onClick={() => setPage(page + 1)}
              >
                Older
              </Button>
            </div>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
