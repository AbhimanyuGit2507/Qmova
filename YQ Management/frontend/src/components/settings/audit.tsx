import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { ChevronDown, ChevronUp, Search, ShieldCheck } from 'lucide-react';
import { useAuth } from '../AuthContext';
import {
  Badge,
  Button,
  EmptyState,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Spinner,
  fieldBase,
} from '@/components/ui';
import { cn } from '@/lib/utils';

export default function AuditLogs() {
  const { user } = useAuth();
  const [page, setPage] = useState(0);
  const take = 10;

  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [filterAction, setFilterAction] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');

  const { data, isLoading } = useQuery({
    queryKey: ['auditLogs', page, filterAction, filterStatus],
    queryFn: () => {
      const queryParams = new URLSearchParams({
        skip: (page * take).toString(),
        take: take.toString(),
      });
      if (filterAction) queryParams.append('action', filterAction);
      if (filterStatus && filterStatus !== 'all') queryParams.append('status', filterStatus);
      return fetchApi(`/audit?${queryParams.toString()}`);
    },
    enabled: !!(user?.role === 'OWNER' || user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN'),
  });

  if (!user || (user.role !== 'OWNER' && user.role !== 'SUPER_ADMIN' && user.role !== 'ADMIN')) {
    return null;
  }

  return (
    <SectionCard>
      <SectionCardHeader
        icon={<ShieldCheck strokeWidth={1.75} />}
        title="Audit Logs"
        description="Inspect authentication events, configuration updates, and API security history."
      />
      <SectionCardBody className="space-y-4">
        {/* Filters */}
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-outline" strokeWidth={1.75} />
            <Input
              type="text"
              placeholder="Search by action (e.g. USER_LOGIN)"
              value={filterAction}
              onChange={(e) => {
                setFilterAction(e.target.value);
                setPage(0);
              }}
              className="pl-9"
            />
          </div>
          <select
            value={filterStatus}
            onChange={(e) => {
              setFilterStatus(e.target.value);
              setPage(0);
            }}
            aria-label="Filter by HTTP status"
            className={cn(fieldBase, 'h-9 w-full cursor-pointer py-1.5 sm:w-52')}
          >
            <option value="all">All Statuses</option>
            <option value="success">Successful (2xx-3xx)</option>
            <option value="error">Errors (4xx-5xx)</option>
          </select>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[760px] text-left">
            <thead className="border-b border-border bg-surface-container-low/70 text-xs font-medium text-on-surface-variant">
              <tr>
                <th className="w-40 px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Resource</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center">
                    <div className="flex flex-col items-center gap-2 text-xs text-on-surface-variant">
                      <Spinner />
                      <span>Loading audit logs...</span>
                    </div>
                  </td>
                </tr>
              ) : data?.data?.length > 0 ? (
                data.data.map((log: AnyFixMe) => {
                  const isOk = log.statusCode >= 200 && log.statusCode < 300;
                  const isExpanded = expandedId === log.id;
                  return (
                    <React.Fragment key={log.id}>
                      <tr className="transition-colors hover:bg-surface-container-low/50">
                        <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums text-on-surface-variant">
                          {new Date(log.createdAt).toLocaleString('en-US', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="px-4 py-3">
                          {log.user ? (
                            <div className="min-w-0">
                              <p
                                className="max-w-[160px] truncate text-sm font-medium text-on-surface"
                                title={log.user.personalSettings?.fullName || log.user.name || log.user.email}
                              >
                                {log.user.personalSettings?.fullName || log.user.name || log.user.email}
                              </p>
                              <p className="text-[11px] text-on-surface-variant">{log.user.role}</p>
                            </div>
                          ) : (
                            <span className="text-xs italic text-outline">System / Anonymous</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <code className="rounded border border-border bg-surface-container-low px-2 py-0.5 font-mono text-xs font-medium text-on-surface">
                            {log.action}
                          </code>
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-on-surface-variant">
                          {log.resource || log.endpoint || '—'}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={isOk ? 'success' : 'danger'} size="sm">
                            {log.statusCode || 'N/A'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-expanded={isExpanded}
                            aria-label="Toggle log details"
                            onClick={() => setExpandedId(isExpanded ? null : log.id)}
                          >
                            {isExpanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
                          </Button>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="bg-surface-container-low/50">
                          <td colSpan={6} className="px-4 py-4">
                            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                              <div className="space-y-2.5">
                                <h4 className="border-b border-border pb-1.5 text-xs font-semibold uppercase tracking-wider text-outline">
                                  Request Metadata
                                </h4>
                                <dl className="space-y-2 text-xs">
                                  <div className="flex justify-between gap-2 border-b border-border/60 pb-1.5">
                                    <dt className="text-on-surface-variant">Method</dt>
                                    <dd className="font-mono font-medium text-on-surface">{log.method || 'N/A'}</dd>
                                  </div>
                                  <div className="flex justify-between gap-2 border-b border-border/60 pb-1.5">
                                    <dt className="text-on-surface-variant">Endpoint</dt>
                                    <dd className="font-mono text-on-surface">{log.endpoint || 'N/A'}</dd>
                                  </div>
                                  <div className="flex justify-between gap-2 border-b border-border/60 pb-1.5">
                                    <dt className="text-on-surface-variant">Duration</dt>
                                    <dd className="font-mono tabular-nums text-on-surface">{log.durationMs}ms</dd>
                                  </div>
                                  <div className="space-y-1 pt-0.5">
                                    <dt className="text-on-surface-variant">User Agent</dt>
                                    <dd className="break-all rounded-lg border border-border bg-card p-2 font-mono text-[11px] text-on-surface">
                                      {log.userAgent || 'Unknown'}
                                    </dd>
                                  </div>
                                </dl>
                              </div>
                              <div className="space-y-2.5">
                                <h4 className="border-b border-border pb-1.5 text-xs font-semibold uppercase tracking-wider text-outline">
                                  Payload Details
                                </h4>
                                <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-card p-3 font-mono text-xs text-on-surface">
                                  {JSON.stringify(log.details, null, 2)}
                                </pre>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="px-4 py-6">
                    <EmptyState
                      icon={<ShieldCheck />}
                      title="No audit logs found"
                      description="Try clearing or adjusting your action and status filters."
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {data?.total > take && (
            <div className="flex flex-col items-center justify-between gap-3 border-t border-border bg-surface-container-low/60 px-4 py-3 sm:flex-row">
              <span className="text-xs text-on-surface-variant tabular-nums">
                Showing {page * take + 1} to {Math.min((page + 1) * take, data.total)} of {data.total} entries
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page === 0}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={(page + 1) * take >= data.total}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      </SectionCardBody>
    </SectionCard>
  );
}
