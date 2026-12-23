import { toast } from 'sonner';
import { useBoardQuery } from '@/hooks/useBoardQuery';
import { LoadProblem } from '@/components/offline/LoadProblem';
import React, { useState, useMemo } from 'react';
import { useRouter } from 'next/router';
import Head from 'next/head';
import Link from 'next/link';
import AdminLayout from '../../components/AdminLayout';
import dynamic from 'next/dynamic';
import { fetchApi, getBackendUrl, AuthStorage } from '../../lib/api';
import { FeatureGuard } from '../../components/guards/FeatureGuard';
import { useLocation } from '../../components/LocationContext';
import type { AnalyticsResponse } from '@yq/shared';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import {
  Activity,
  AlertTriangle,
  Calendar as CalendarIcon,
  Clock,
  Download,
  Lock,
  Medal,
  Star,
  Timer,
  TrendingDown,
  Users,
} from 'lucide-react';
import { VisitSheet } from '../../components/visit-sheet';
import { LastWeek } from '../../components/analytics/LastWeek';
import { BranchRollup } from '../../components/analytics/BranchRollup';
import {
  Badge,
  Button,
  EmptyState,
  MetricTile,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Tabs,
} from '@/components/ui';
import { cn } from '@/lib/utils';

const VisitsAreaChart = dynamic(
  () => import('../../components/charts/VisitsAreaChart').then((mod) => mod.VisitsAreaChart),
  { ssr: false },
);

type TimeframeOption = 'Today' | 'Week' | 'Month' | 'Year' | 'All' | 'Custom';

const SLA_THRESHOLD_MINS = 15;

function PeakHourHeatmap({ data }: { data: { matrix: number[][]; maxValue: number } }) {
  if (!data || !data.matrix) return null;
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const hours = Array.from({ length: 24 }, (_, i) => i);

  return (
    <div className="overflow-x-auto pb-2">
      <div className="min-w-[780px]">
        <div className="mb-1.5 flex items-center">
          <div className="w-10 shrink-0 text-[11px] font-medium text-on-surface-variant">Day</div>
          {hours.map((h) => (
            <div key={h} className="flex-1 text-center font-mono text-[10px] tabular-nums text-on-surface-variant">
              {h < 10 ? `0${h}` : h}
            </div>
          ))}
        </div>
        {days.map((day, dIdx) => (
          <div key={day} className="mb-1 flex items-center">
            <div className="w-10 shrink-0 text-xs font-medium text-on-surface-variant">{day}</div>
            {hours.map((h) => {
              const val = data.matrix[dIdx]?.[h] || 0;
              const intensity = data.maxValue > 0 ? val / data.maxValue : 0;

              let bg = 'bg-muted/60';
              let text = 'text-transparent hover:text-emerald-900';
              if (intensity > 0) {
                if (intensity > 0.7) {
                  bg = 'bg-emerald-600 dark:bg-emerald-500';
                  text = 'text-white';
                } else if (intensity > 0.4) {
                  bg = 'bg-emerald-400 dark:bg-emerald-400/80';
                  text = 'text-emerald-950 font-semibold';
                } else if (intensity > 0.1) {
                  bg = 'bg-emerald-200 dark:bg-emerald-300/40';
                  text = 'text-emerald-900 dark:text-emerald-200 font-semibold';
                } else {
                  bg = 'bg-emerald-100 dark:bg-emerald-200/20';
                  text = 'text-emerald-800 dark:text-emerald-300';
                }
              }

              return (
                <div key={h} className="flex-1 px-0.5">
                  <div
                    className={cn(
                      'flex h-6 cursor-default items-center justify-center rounded border border-transparent font-mono text-[10px] font-semibold tabular-nums transition-colors hover:border-emerald-400/50',
                      bg,
                      text,
                    )}
                    title={`${val} visit${val === 1 ? '' : 's'} on ${day} at ${h}:00`}
                  >
                    {val > 0 ? val : ''}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
        <div className="mt-3 flex items-center justify-end gap-2 text-[11px] text-on-surface-variant">
          <span>Less</span>
          <div className="size-3 rounded bg-muted/60" />
          <div className="size-3 rounded bg-emerald-100 dark:bg-emerald-200/20" />
          <div className="size-3 rounded bg-emerald-200 dark:bg-emerald-300/40" />
          <div className="size-3 rounded bg-emerald-400 dark:bg-emerald-400/80" />
          <div className="size-3 rounded bg-emerald-600 dark:bg-emerald-500" />
          <span>More (24h window)</span>
        </div>
      </div>
    </div>
  );
}

export default function Analytics() {
  const { activeLocationId } = useLocation();
  const [timeRange, setTimeRange] = useState<TimeframeOption>('Today');
  const [dateRange, setDateRange] = useState<[Date | null, Date | null]>([null, null]);
  const [startDate, endDate] = dateRange;
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const router = useRouter();

  // Open the customer named in ?customerId= once per new value.
  const queryCustomerId = typeof router.query.customerId === 'string' ? router.query.customerId : null;
  const [openedQueryCustomerId, setOpenedQueryCustomerId] = useState<string | null>(null);
  if (queryCustomerId && queryCustomerId !== openedQueryCustomerId) {
    setOpenedQueryCustomerId(queryCustomerId);
    setSelectedCustomerId(queryCustomerId);
  }

  const handleTimeRangeChange = (r: TimeframeOption) => {
    setTimeRange(r);
    if (r === 'Custom' && !startDate) {
      const now = new Date();
      const past = new Date();
      past.setDate(now.getDate() - 6);
      setDateRange([past, now]);
    }
  };

  const timeParam =
    timeRange === 'Today'
      ? 'today'
      : timeRange === 'Week'
      ? '7d'
      : timeRange === 'Month'
      ? '30d'
      : timeRange === 'Year'
      ? 'year'
      : timeRange === 'All'
      ? 'all'
      : 'custom';
  const locParam = activeLocationId && activeLocationId !== 'all' ? `&locationId=${activeLocationId}` : '';

  const effectiveEndDate = endDate || startDate;
  const customRangeParam =
    timeRange === 'Custom' && startDate && effectiveEndDate
      ? `&startDate=${startDate.toISOString()}&endDate=${effectiveEndDate.toISOString()}`
      : '';

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const {
    data: analytics = null,
    isLoading: isAnalyticsLoading,
    unavailable: analyticsUnavailable,
    refetch: refetchAnalytics,
  } = useBoardQuery<AnalyticsResponse | null>({
    what: 'reports',
    queryKey: ['analytics', timeParam, customRangeParam, activeLocationId, tz],
    queryFn: (): Promise<AnalyticsResponse | null> =>
      fetchApi<AnalyticsResponse>(
        `/analytics?timeframe=${timeParam}${locParam}${customRangeParam}&tz=${encodeURIComponent(tz)}`,
      ),
    enabled: timeRange !== 'Custom' || !!startDate,
  });

  const {
    kpis,
    chartData: rawChartData,
    servicePerformance,
    heatmapData,
    staffPerformance,
    customerReviews = [],
  } = (analytics as AnyFixMe) || {
    kpis: {
      totalVisits: 0,
      totalScheduled: 0,
      averageWaitTimeMins: 0,
      averageServiceTimeMins: 0,
      slaViolations: 0,
      dropOffRate: 0,
      csatScore: 0,
      totalCancelled: 0,
      totalNoShow: 0,
    },
    chartData: [],
    servicePerformance: [],
    heatmapData: null,
    staffPerformance: [],
    customerReviews: [],
  };

  const handleExportCSV = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const baseUrl = getBackendUrl();
      const url = `${baseUrl}/analytics/export?timeframe=${timeParam}${locParam}${customRangeParam}&tz=${encodeURIComponent(tz)}`;
      const token = AuthStorage.get();

      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch(url, {
        headers,
        credentials: 'include',
      });

      if (!res.ok) {
        let errorMsg = 'Failed to export CSV';
        try {
          const errJson = await res.json();
          if (errJson?.message) errorMsg = errJson.message;
        } catch {
          // not json
        }
        throw new Error(errorMsg);
      }

      const blob = await res.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `qmova-analytics-${timeParam}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);
      toast.success('Analytics CSV exported successfully.');
    } catch (e: AnyFixMe) {
      console.error('Export error:', e);
      toast.error(e?.message || 'Failed to export CSV. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const timeframeLabel =
    timeRange === 'Today'
      ? 'Today'
      : timeRange === 'Week'
      ? 'Past 7 days'
      : timeRange === 'Month'
      ? 'Past 30 days'
      : timeRange === 'Year'
      ? 'Past 12 months'
      : timeRange === 'Custom'
      ? startDate && effectiveEndDate && startDate.toDateString() === effectiveEndDate.toDateString()
        ? startDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
        : startDate && effectiveEndDate
        ? `${startDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} - ${effectiveEndDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
        : 'Selected range'
      : 'Since account creation';

  const chartData = useMemo(() => {
    return (rawChartData || []).map((d: AnyFixMe) => ({
      time: d.timeLabel,
      visits: d.actualVisits !== undefined ? d.actualVisits : d.volume,
      actualVisits: d.actualVisits !== undefined ? d.actualVisits : d.volume,
      scheduled: d.scheduledBookings || 0,
    }));
  }, [rawChartData]);

  return (
    <AdminLayout pageTitle="Analytics">
      <Head>
        <title>Analytics | Qmova</title>
      </Head>

      <div className="w-full space-y-4">
        <h1 className="sr-only">Analytics</h1>
        <LastWeek />
        {analyticsUnavailable && <LoadProblem what="reports" onRetry={() => void refetchAnalytics()} />}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-on-surface-variant">
              Overview of queue throughput, service velocity, customer drop-off, and staff performance.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Tabs<TimeframeOption>
                variant="pills"
                value={timeRange}
                onChange={handleTimeRangeChange}
                items={[
                  { id: 'Today', label: 'Today' },
                  { id: 'Week', label: 'Week' },
                  { id: 'Month', label: 'Month' },
                  { id: 'Year', label: 'Year' },
                  { id: 'All', label: 'All Time' },
                  { id: 'Custom', label: 'Custom' },
                ]}
              />

              {timeRange === 'Custom' && (
                <div className="flex h-8 items-center gap-2 rounded-lg border border-input bg-card px-2.5 shadow-xs">
                  <CalendarIcon className="size-3.5 shrink-0 text-primary" />
                  <DatePicker
                    selectsRange={true}
                    startDate={startDate}
                    endDate={endDate}
                    onChange={(update: [Date | null, Date | null]) => setDateRange(update)}
                    placeholderText="Select date range"
                    className="w-[170px] bg-transparent text-xs font-medium text-on-surface outline-none"
                    isClearable={true}
                    maxDate={new Date()}
                    popperPlacement="bottom-end"
                  />
                </div>
              )}

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleExportCSV}
                disabled={isExporting}
                loading={isExporting}
              >
                <Download className="size-3.5" />
                {isExporting ? 'Exporting...' : 'Export CSV'}
              </Button>
            </div>
          </div>

          {/* Compact KPI Ribbon */}
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6">
            <MetricTile
              density="compact"
              label="Total Visits"
              value={<span className="tabular-nums">{kpis.totalVisits}</span>}
              icon={<Users className="size-3.5" />}
              sublabel={
                timeRange === 'Today'
                  ? `${kpis.totalVisits} arr · ${kpis.totalScheduled || 0} sch`
                  : timeframeLabel
              }
            />
            <MetricTile
              density="compact"
              label="Avg Wait Time"
              value={
                <span className="whitespace-nowrap tabular-nums">
                  {kpis.averageWaitTimeMins > 0
                    ? `${kpis.averageWaitTimeMins}m`
                    : Number(kpis.totalCompleted ?? 0) > 0 || Number(kpis.totalServed ?? 0) > 0
                    ? '< 1m'
                    : '—'}
                </span>
              }
              icon={<Clock className="size-3.5" />}
              sublabel="Queue to counter"
            />
            <MetricTile
              density="compact"
              label="Avg Service Time"
              value={
                <span className="tabular-nums">
                  {kpis.averageServiceTimeMins > 0
                    ? `${kpis.averageServiceTimeMins}m`
                    : Number(kpis.totalCompleted ?? 0) > 0
                    ? '< 1m'
                    : '—'}
                </span>
              }
              icon={<Timer className="size-3.5" />}
              sublabel="Consultation"
            />
            <MetricTile
              density="compact"
              tone="primary"
              label="Avg CSAT Score"
              value={
                <span className="inline-flex items-center gap-1 tabular-nums">
                  {kpis.csatScore > 0 ? kpis.csatScore : '—'}
                  {kpis.csatScore > 0 && <Star className="size-3.5 fill-primary text-primary" />}
                </span>
              }
              icon={<Star className="size-3.5" />}
              sublabel="Rating"
            />
            <MetricTile
              density="compact"
              tone={Number(kpis.slaViolations ?? 0) > 0 ? 'danger' : 'default'}
              label="SLA Violations"
              value={<span className="tabular-nums">{kpis.slaViolations}</span>}
              icon={<AlertTriangle className="size-3.5" />}
              sublabel={`> ${SLA_THRESHOLD_MINS}m wait`}
            />
            <MetricTile
              density="compact"
              label="Walkaway Rate"
              value={<span className="tabular-nums">{kpis.dropOffRate}%</span>}
              icon={<TrendingDown className="size-3.5" />}
              sublabel={
                kpis.totalCancelled !== undefined || kpis.totalNoShow !== undefined
                  ? `${kpis.totalCancelled || 0} can · ${kpis.totalNoShow || 0} ns`
                  : 'No-shows'
              }
            />
          </div>

          {(!activeLocationId || activeLocationId === 'all') && (
            <FeatureGuard
              featureKey="crossBranchAnalytics"
              featureName="Cross-Branch Analytics"
              description="Compare wait times, throughput, and SLA performance across all locations on Plus and Enterprise plans."
              fallback={
                <div className="flex justify-end">
                  <Link
                    href="/dashboard/settings/billing"
                    className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-on-surface-variant hover:bg-surface-container hover:text-primary"
                  >
                    <Lock className="size-3.5" strokeWidth={1.75} aria-hidden />
                    Unlock branch comparison
                  </Link>
                </div>
              }
            >
              <BranchRollup
                timeframe={timeParam}
                startDate={timeRange === 'Custom' && startDate ? startDate.toISOString() : undefined}
                endDate={timeRange === 'Custom' && effectiveEndDate ? effectiveEndDate.toISOString() : undefined}
              />
            </FeatureGuard>
          )}

          {/* Visit Volume Chart */}
          <SectionCard>
            <SectionCardHeader
              title="Visit Volume"
              description={
                timeRange === 'Today'
                  ? 'Hourly customer footfall & scheduled appointments today'
                  : timeRange === 'Week'
                  ? 'Daily visits over past 7 days'
                  : timeRange === 'Month'
                  ? 'Daily visits over past 30 days'
                  : timeRange === 'Year'
                  ? 'Monthly visits over past 12 months'
                  : timeRange === 'Custom'
                  ? 'Visits across selected date range'
                  : 'Visits since account creation'
              }
              actions={
                isAnalyticsLoading ? (
                  <Badge tone="info" dot size="sm">
                    <Activity className="size-3 animate-pulse" />
                    Updating
                  </Badge>
                ) : undefined
              }
            />
            <SectionCardBody>
              <div className="h-[300px] w-full">
                <VisitsAreaChart data={chartData} />
              </div>
            </SectionCardBody>
          </SectionCard>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* Heatmap */}
            <SectionCard className="overflow-hidden">
              <SectionCardHeader
                title="Peak Hours Heatmap"
                description="Busiest times by customer volume across a 24-hour window."
              />
              <SectionCardBody>
                <PeakHourHeatmap data={heatmapData} />
              </SectionCardBody>
            </SectionCard>

            {/* Operator Leaderboard */}
            <SectionCard className="flex flex-col">
              <SectionCardHeader
                icon={<Medal className="size-4 text-amber-500" />}
                title="Operator Leaderboard"
                description="Served visits, handle times, and satisfaction by team member."
              />
              <SectionCardBody className="flex-1">
                {staffPerformance && staffPerformance.length > 0 ? (
                  <div className="max-h-[300px] space-y-2.5 overflow-y-auto pr-1">
                    {staffPerformance.map((op: AnyFixMe, i: number) => (
                      <div
                        key={op.email || op.id || i}
                        className="flex items-center gap-3 rounded-lg border border-border bg-muted/30 p-3 transition-colors hover:border-primary/30"
                      >
                        <div
                          className={cn(
                            'flex size-8 shrink-0 items-center justify-center rounded-lg border text-xs font-semibold tabular-nums',
                            i === 0
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400'
                              : i === 1
                              ? 'border-border bg-muted text-on-surface'
                              : i === 2
                              ? 'border-orange-500/30 bg-orange-500/10 text-orange-600 dark:text-orange-400'
                              : 'border-border bg-card text-on-surface-variant',
                          )}
                        >
                          #{i + 1}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-semibold text-on-surface">{op.name}</p>
                            {op.role && (
                              <Badge tone="neutral" size="sm">
                                {op.title || op.role}
                              </Badge>
                            )}
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 text-xs text-on-surface-variant">
                            {op.served > 0 ? (
                              <>
                                <span className="font-medium text-on-surface">{op.served} served</span>
                                <span>·</span>
                                <span className="tabular-nums">
                                  {op.avgServiceTimeMins > 0 ? `${op.avgServiceTimeMins}m avg` : '< 1m avg'}
                                </span>
                              </>
                            ) : (
                              <span className="font-medium text-success">Ready on duty</span>
                            )}
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="flex items-center justify-end gap-1 text-sm font-semibold tabular-nums text-on-surface">
                            {op.csat > 0 ? op.csat : '—'}
                            <Star
                              className={cn(
                                'size-3.5',
                                op.csat > 0 ? 'fill-amber-400 text-amber-400' : 'text-outline/40',
                              )}
                            />
                          </p>
                          {op.noShows > 0 && (
                            <p className="text-[11px] text-danger">{op.noShows} walkaways</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    className="border-0 py-8"
                    icon={<Medal className="size-6 text-on-surface-variant" />}
                    title="No operator activity logged"
                    description="Staff will appear on this leaderboard as customer visits are served."
                  />
                )}
              </SectionCardBody>
            </SectionCard>
          </div>

          {/* Customer Reviews & Feedback */}
          <SectionCard>
            <SectionCardHeader
              icon={<Star className="size-4 fill-amber-400 text-amber-500" />}
              title="Customer Reviews & Feedback"
              description="Direct customer ratings and submitted review comments."
              actions={
                <Badge tone="neutral" size="sm" className="tabular-nums">
                  {customerReviews.length} {customerReviews.length === 1 ? 'review' : 'reviews'}
                </Badge>
              }
            />
            <SectionCardBody>
              {customerReviews && customerReviews.length > 0 ? (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                  {customerReviews.map((rev: AnyFixMe) => (
                    <div
                      key={rev.id}
                      className="flex flex-col justify-between space-y-2.5 rounded-lg border border-border bg-muted/30 p-3.5 transition-colors hover:border-primary/40"
                    >
                      <div>
                        <div className="mb-2 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={cn(
                                  'size-3.5',
                                  s <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-outline/30',
                                )}
                              />
                            ))}
                            <span className="ml-1 text-xs font-semibold tabular-nums text-on-surface">
                              {rev.rating}/5
                            </span>
                          </div>
                          {rev.displayId && (
                            <Badge tone="info" size="sm" className="font-mono">
                              {rev.displayId}
                            </Badge>
                          )}
                        </div>

                        {rev.feedbackText ? (
                          <p className="line-clamp-3 border-l-2 border-amber-400 pl-2.5 text-xs italic text-on-surface">
                            &ldquo;{rev.feedbackText}&rdquo;
                          </p>
                        ) : (
                          <p className="text-xs italic text-on-surface-variant">No written comment provided.</p>
                        )}
                      </div>

                      <div className="flex items-center justify-between border-t border-border/60 pt-2 text-[11px] text-on-surface-variant">
                        <span className="max-w-[140px] truncate font-medium text-on-surface">
                          {rev.customerName}
                        </span>
                        <span className="tabular-nums">
                          {new Date(rev.date).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                          })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  className="py-8"
                  icon={<Star className="size-6 text-on-surface-variant" />}
                  title="No reviews recorded for this timeframe"
                  description="Customer ratings and comments submitted on their ticket status page will appear here."
                />
              )}
            </SectionCardBody>
          </SectionCard>

          {/* Service & Queue Performance */}
          <div className="space-y-4">
            <h2 className="text-base font-semibold text-on-surface">Service Performance</h2>
            {servicePerformance.length === 0 ? (
              <EmptyState
                title="No services found"
                description="Service throughput and queue SLA breakdowns will appear once visits are recorded."
              />
            ) : (
              <div className="space-y-4">
                {servicePerformance
                  .filter((svc: AnyFixMe) => !(svc.name === 'Archived Services' && svc.count === 0))
                  .map((svc: AnyFixMe) => (
                    <SectionCard key={svc.id}>
                      <SectionCardHeader
                        title={svc.name}
                        description={`${svc.count} total visits · ${svc.walkaways} walkaways · ${svc.violations} SLA violations`}
                        actions={
                          <div className="text-right">
                            <span className="block text-[11px] font-medium uppercase tracking-wider text-on-surface-variant">
                              Avg Wait
                            </span>
                            <span className="font-mono text-xl font-bold tabular-nums text-primary">
                              {svc.avgMins !== null ? `${svc.avgMins}m` : '—'}
                            </span>
                          </div>
                        }
                      />
                      <SectionCardBody>
                        <h4 className="mb-3 text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                          Queue Breakdown
                        </h4>
                        {svc.queues.length === 0 ? (
                          <p className="text-sm text-on-surface-variant">No queue data for this service yet.</p>
                        ) : (
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                            {svc.queues.map((q: AnyFixMe, j: number) => {
                              const isViolating = q.avgMins !== null && q.avgMins > SLA_THRESHOLD_MINS;
                              const hasData = q.avgMins !== null;
                              return (
                                <div
                                  key={q.id || j}
                                  className={cn(
                                    'flex flex-col justify-between rounded-lg border p-4',
                                    !hasData
                                      ? 'border-border bg-muted/30'
                                      : isViolating
                                      ? 'border-danger/30 bg-danger-soft/50'
                                      : 'border-success/30 bg-success-soft/50',
                                  )}
                                >
                                  <p
                                    className={cn(
                                      'truncate text-sm font-semibold',
                                      !hasData
                                        ? 'text-on-surface-variant'
                                        : isViolating
                                        ? 'text-danger'
                                        : 'text-success',
                                    )}
                                  >
                                    {q.name}
                                  </p>
                                  <div className="mt-3 flex items-end justify-between">
                                    <span
                                      className={cn(
                                        'font-mono text-xl font-bold tabular-nums',
                                        !hasData
                                          ? 'text-on-surface-variant'
                                          : isViolating
                                          ? 'text-danger'
                                          : 'text-success',
                                      )}
                                    >
                                      {hasData ? `${q.avgMins}m` : '—'}
                                    </span>
                                  </div>
                                  {q.count > 0 && (
                                    <p className="mt-1 text-[11px] tabular-nums text-on-surface-variant">
                                      {q.count} served · {q.violations} violations · {q.walkaways} walkaways
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </SectionCardBody>
                    </SectionCard>
                  ))}
              </div>
            )}
          </div>
        </div>
      {selectedCustomerId && (
        <VisitSheet
          key={selectedCustomerId}
          customerId={selectedCustomerId}
          initialTab="history"
          onClose={() => setSelectedCustomerId(null)}
        />
      )}
    </AdminLayout>
  );
}
