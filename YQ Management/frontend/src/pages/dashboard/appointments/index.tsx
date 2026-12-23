import React, { useState, useCallback, useMemo } from 'react';
import { useBoardQuery } from '@/hooks/useBoardQuery';
import { LoadProblem } from '@/components/offline/LoadProblem';
import Head from 'next/head';
import AdminLayout from '../../../components/AdminLayout';
import {
  Search,
  Plus,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Download,
  RefreshCw,
  Clock,
  Users,
  CheckCircle2,
  Zap,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { fetchApi } from '../../../lib/api';
import { scheduleDayStats } from '@/lib/schedule-stats';
import { locationZone, toBranchWall, daySpan, onWallDay } from '@/lib/branch-time';
import { VisitSheet } from '../../../components/visit-sheet';
import { useMediaQuery } from '../../../components/visit-sheet/useMediaQuery';
import { CreateAppointmentModal } from '../../../components/modals/CreateAppointmentModal';
import { CalendarV2 } from '../../../components/calendar/CalendarV2';
import { ScheduleSidebar } from '../../../components/ScheduleSidebar';
import { format } from 'date-fns';
import { getStatusChipClasses } from '@/lib/visit-status';
import { useLocation } from '../../../components/LocationContext';
import { useAuth } from '../../../components/AuthContext';
import { Button, Input, Tabs, fieldBase } from '@/components/ui';
import { cn } from '@/lib/utils';
import { openRecord } from '@/components/visit-sheet/helpers';

type CalendarView = 'day' | 'week' | 'month';

function isSameDay(a: Date, b: Date) {
  return a.getDate() === b.getDate() && a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
}

function getWeekStart(date: Date) {
  const d = new Date(date);
  const day = d.getDay();
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
}

function getMonthStart(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function getMonthEnd(date: Date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0);
}

export default function AppointmentsPage() {
  const { user } = useAuth();
  const { activeLocationId } = useLocation();

  const [dossierVisit, setDossierVisit] = useState<AnyFixMe | null>(null);
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const [isModalOpen, setIsModalOpen] = useState(false);
  // Nothing picked yet means today, by the branch's calendar.
  const [pickedDate, setCurrentDate] = useState<Date | null>(null);
  const [openedAt] = useState(() => new Date());
  const [searchQuery, setSearchQuery] = useState('');
  const [view, setView] = useState<CalendarView>('day');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [serviceFilter, setServiceFilter] = useState<string>('ALL');
  const [showSidebar, setShowSidebar] = useState(false);
  const [createAt, setCreateAt] = useState<{ date: string; time: string } | null>(null);

  const locParam = activeLocationId && activeLocationId !== 'all' ? `&locationId=${activeLocationId}` : '';
  const locParamPrefix = activeLocationId && activeLocationId !== 'all' ? `?locationId=${activeLocationId}` : '';

  const { data: locationsData = [] } = useQuery<AnyFixMe[]>({
    queryKey: ['locations'],
    queryFn: () =>
      fetchApi('/location')
        .then((res: AnyFixMe) => (Array.isArray(res) ? res : (res?.data ?? []))),
  });
  // Calendar days and times are the branch's, whatever zone this device is in.
  const wallTime = useCallback(
    (value: string | Date, locationId?: string | null) =>
      toBranchWall(value, locationZone(locationsData, locationId, activeLocationId)),
    [locationsData, activeLocationId],
  );
  const zone = locationZone(locationsData, undefined, activeLocationId);
  const currentDate = useMemo(() => pickedDate ?? toBranchWall(openedAt, zone), [pickedDate, openedAt, zone]);

  const dateStr = format(currentDate, 'yyyy-MM-dd');
  // With all branches selected the fetch has to reach each one's midnights.
  const span = daySpan(
    currentDate,
    activeLocationId && activeLocationId !== 'all' ? [zone] : locationsData.length ? locationsData.map((l) => l.timezone) : [zone],
  );
  const spanStart = span.start.toISOString();
  const spanEnd = span.end.toISOString();

  const {
    data: scheduleViewData,
    isLoading: scheduleLoading,
    unavailable: scheduleUnavailable,
    refetch: refetchSchedule,
  } = useBoardQuery({
    what: 'the calendar',
    queryKey: ['schedule-view', dateStr, activeLocationId, spanStart, spanEnd],
    queryFn: () =>
      fetchApi(
        `/appointments/schedule-view?date=${dateStr}&start=${encodeURIComponent(spanStart)}&end=${encodeURIComponent(spanEnd)}${locParam}`,
      ),
    enabled: view === 'day',
  });

  // ...and each item then counts only on its own branch's day.
  const scheduleDay = useMemo(() => {
    if (!scheduleViewData) return null;
    const onDay = (locationId: string | undefined, ...times: (string | null | undefined)[]) => {
      const tz = locationZone(locationsData, locationId, activeLocationId);
      return times.some((t) => onWallDay(t, currentDate, tz));
    };
    return {
      ...scheduleViewData,
      appointments: (scheduleViewData.appointments ?? []).filter((a: AnyFixMe) => onDay(a.locationId, a.scheduledStart)),
      visits: (scheduleViewData.visits ?? []).filter((v: AnyFixMe) =>
        onDay(v.locationId, v.scheduledTime ?? v.createdAt, v.checkInTime, v.actualArrival, v.serviceStart),
      ),
    };
  }, [scheduleViewData, locationsData, activeLocationId, currentDate]);

  const {
    data: visitsData = [],
    isLoading: visitsLoading,
    unavailable: visitsUnavailable,
    refetch: refetchVisits,
  } = useBoardQuery({
    what: 'the calendar',
    queryKey: ['visits', activeLocationId],
    queryFn: () => fetchApi(`/visits${locParamPrefix}`).then((res: AnyFixMe) => res.data || res),
    enabled: view !== 'day',
  });

  const {
    data: appointmentsData = [],
    isLoading: appointmentsLoading,
    unavailable: appointmentsUnavailable,
    refetch: refetchAppointments,
  } = useBoardQuery({
    what: 'the calendar',
    queryKey: ['appointments', activeLocationId],
    queryFn: () => fetchApi(`/appointments${locParamPrefix}`),
  });

  const { data: queuesData = [], isLoading: queuesLoading, refetch: refetchQueues } = useBoardQuery({
    what: 'the calendar',
    queryKey: ['queues', activeLocationId],
    queryFn: () => fetchApi(`/queue${locParamPrefix}`),
    enabled: view !== 'day',
  });

  const { data: services = [] } = useQuery({
    queryKey: ['services', activeLocationId],
    queryFn: () => fetchApi(`/service${locParamPrefix}`),
  });

  const asList = (res: AnyFixMe): AnyFixMe[] => (Array.isArray(res) ? res : res?.data ?? []);

  const { data: staffData = [] } = useBoardQuery({
    what: 'the team',
    queryKey: ['staff', activeLocationId],
    queryFn: () => fetchApi(`/staff${locParamPrefix}`).then(asList),
    enabled: view !== 'month',
  });

  const { data: resourcesData = [] } = useQuery({
    queryKey: ['resources', activeLocationId],
    queryFn: () => fetchApi(`/resource${locParamPrefix}`).then(asList),
    enabled: view === 'day',
  });

  const { data: blockOffsData = [] } = useBoardQuery({
    what: 'blocked times',
    queryKey: ['block-offs', activeLocationId],
    queryFn: () => fetchApi(`/block-offs${locParamPrefix}`).then(asList),
    enabled: view !== 'month',
  });

  const { data: waitlistBadgeCount = 0 } = useQuery({
    queryKey: ['waitlist-count', activeLocationId],
    queryFn: async () => {
      const [waiting, offers] = await Promise.all([
        fetchApi(`/waitlist?status=WAITING${locParam}`),
        fetchApi('/waitlist/offers?status=PENDING'),
      ]);
      const wLen = Array.isArray(waiting) ? waiting.length : 0;
      const oLen = Array.isArray(offers) ? offers.length : 0;
      return wLen + oLen;
    },
    enabled: view === 'day',
    staleTime: 20_000,
  });

  const calendarUnavailable =
    view === 'day' ? scheduleUnavailable : visitsUnavailable || appointmentsUnavailable;
  const isLoading = view === 'day' ? scheduleLoading : visitsLoading || appointmentsLoading || queuesLoading;

  const handleRefresh = () => {
    refetchSchedule();
    refetchVisits();
    refetchAppointments();
    refetchQueues();
  };

  const combinedItems = useMemo(() => {
    const items: AnyFixMe[] = [];
    appointmentsData.forEach((apt: AnyFixMe) => {
      items.push({
        ...apt,
        _type: 'Appointment',
        scheduledTime: apt.scheduledStart || apt.createdAt,
        currentState: apt.status,
      });
    });
    visitsData.forEach((v: AnyFixMe) => {
      if (!v.appointmentId) {
        items.push({ ...v, _type: 'Visit', scheduledTime: v.scheduledTime || v.createdAt, currentState: v.status || v.currentState });
      }
    });
    queuesData.forEach((q: AnyFixMe) => {
      if (q.tokens) {
        q.tokens.forEach((t: AnyFixMe) => {
          items.push({
            ...t,
            _type: t.isAppointment ? 'Token (Scheduled)' : 'Token (Walk-in)',
            locationId: q.locationId,
            scheduledTime: t.scheduledFor || t.createdAt,
            currentState: t.status,
            customer: { name: t.customerName, phone: t.phone },
            service: { name: q.name, id: q.serviceId },
            serviceId: q.serviceId,
          });
        });
      }
    });

    if (user && user.role === 'MANAGER' && user.allowedServiceIds && user.allowedServiceIds.length > 0) {
      return items.filter((item) => user.allowedServiceIds!.includes(item.serviceId));
    }
    return items;
  }, [appointmentsData, visitsData, queuesData, user]);

  const filteredAppointments = useMemo(() => {
    return combinedItems.filter((apt: AnyFixMe) => {
      const searchMatch =
        !searchQuery ||
        apt.customer?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        apt.customer?.phone?.includes(searchQuery) ||
        apt.customerName?.toLowerCase().includes(searchQuery.toLowerCase());

      const aptDate = wallTime(apt.scheduledTime || apt.createdAt, apt.locationId);

      let dateMatch = false;
      if (view === 'day') {
        dateMatch = isSameDay(aptDate, currentDate);
      } else if (view === 'week') {
        const ws = getWeekStart(currentDate);
        const we = new Date(ws);
        we.setDate(we.getDate() + 6);
        we.setHours(23, 59, 59, 999);
        dateMatch = aptDate >= ws && aptDate <= we;
      } else {
        const ms = getMonthStart(currentDate);
        const me = getMonthEnd(currentDate);
        me.setHours(23, 59, 59, 999);
        dateMatch = aptDate >= ms && aptDate <= me;
      }

      const statusMatch = statusFilter === 'ALL' || apt.currentState === statusFilter;
      const serviceMatch = serviceFilter === 'ALL' || apt.serviceId === serviceFilter;

      return searchMatch && dateMatch && statusMatch && serviceMatch;
    });
  }, [combinedItems, searchQuery, currentDate, view, statusFilter, serviceFilter, wallTime]);

  const calendarData = useMemo(() => {
    if (view === 'month') return { shown: [] as AnyFixMe[], all: [] as AnyFixMe[] };
    const source: AnyFixMe[] =
      view === 'day' && Array.isArray(scheduleDay?.appointments) ? scheduleDay.appointments : appointmentsData;
    const scoped =
      user && user.role === 'MANAGER' && user.allowedServiceIds && user.allowedServiceIds.length > 0
        ? source.filter((a: AnyFixMe) => user.allowedServiceIds!.includes(a.serviceId))
        : source;
    const rangeStart =
      view === 'week' ? getWeekStart(currentDate) : new Date(new Date(currentDate).setHours(0, 0, 0, 0));
    const rangeEnd = new Date(rangeStart);
    rangeEnd.setDate(rangeEnd.getDate() + (view === 'week' ? 7 : 1));
    const inRange = scoped.filter((a: AnyFixMe) => {
      const t = wallTime(a.scheduledStart || a.createdAt, a.locationId);
      return t >= rangeStart && t < rangeEnd;
    });
    const q = searchQuery.toLowerCase();
    const shown = inRange.filter((a: AnyFixMe) => {
      if (a.status === 'BLOCKED') return true;
      const searchMatch =
        !q ||
        a.customer?.name?.toLowerCase().includes(q) ||
        a.customer?.phone?.includes(searchQuery) ||
        a.customerName?.toLowerCase().includes(q);
      return (
        searchMatch &&
        (statusFilter === 'ALL' || a.status === statusFilter) &&
        (serviceFilter === 'ALL' || a.serviceId === serviceFilter)
      );
    });
    return { shown, all: inRange };
  }, [view, scheduleDay, appointmentsData, user, currentDate, searchQuery, statusFilter, serviceFilter, wallTime]);

  const calendarCount = calendarData.shown.filter((a: AnyFixMe) => a.status !== 'BLOCKED').length;

  const exportToCSV = () => {
    const headers = ['Type', 'Customer Name', 'Phone', 'Service', 'Date & Time', 'Status'];
    const rows = filteredAppointments.map((apt: AnyFixMe) => {
      const d = wallTime(apt.scheduledTime || apt.createdAt, apt.locationId);
      return [
        apt._type,
        apt.customer?.name || apt.customerName || '',
        apt.customer?.phone || '',
        apt.service?.name || '',
        format(d, 'yyyy-MM-dd HH:mm'),
        apt.currentState || 'Scheduled',
      ]
        .map((field) => `"${String(field).replace(/"/g, '""')}"`)
        .join(',');
    });
    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `appointments_${format(currentDate, 'yyyy-MM-dd')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const navigate = (dir: 1 | -1) => {
    const d = new Date(currentDate);
    if (view === 'day') d.setDate(d.getDate() + dir);
    else if (view === 'week') d.setDate(d.getDate() + dir * 7);
    else d.setMonth(d.getMonth() + dir);
    setCurrentDate(d);
  };

  const dateLabel = () => {
    if (view === 'day') {
      return currentDate.toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
    if (view === 'week') {
      const ws = getWeekStart(currentDate);
      const we = new Date(ws);
      we.setDate(we.getDate() + 6);
      return `${ws.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${we.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })}`;
    }
    return currentDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  };

  const isToday = view === 'day' && isSameDay(currentDate, toBranchWall(new Date(), zone));

  const dayStats = useMemo(() => {
    if (!scheduleDay) return null;
    return scheduleDayStats(scheduleDay);
  }, [scheduleDay]);

  const calendarDays = useMemo(() => {
    const monthStart = getMonthStart(currentDate);
    const gridStart = new Date(monthStart);
    gridStart.setDate(gridStart.getDate() - gridStart.getDay());
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(gridStart);
      d.setDate(d.getDate() + i);
      return d;
    });
  }, [currentDate]);

  const openCreateAt = (start: Date) => {
    setCreateAt({ date: format(start, 'yyyy-MM-dd'), time: format(start, 'HH:mm') });
    setIsModalOpen(true);
  };

  const handleCardClick = (apt: AnyFixMe) => {
    setDossierVisit(apt);
  };

  const hasActiveFilter = Boolean(searchQuery || statusFilter !== 'ALL' || serviceFilter !== 'ALL');

  const filterControls = (
    <>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-on-surface-variant" />
        <Input
          type="text"
          placeholder="Search customer or phone..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="h-8 w-40 pl-8 text-xs sm:w-48"
        />
      </div>

      <select
        value={statusFilter}
        onChange={(e) => setStatusFilter(e.target.value)}
        aria-label="Status filter"
        className={cn(fieldBase, 'h-8 w-auto max-w-[130px] text-xs')}
      >
        <option value="ALL">All Statuses</option>
        <option value="PENDING_APPROVAL">Pending</option>
        <option value="PENDING_VERIFICATION">Unverified</option>
        <option value="CONFIRMED">Confirmed</option>
        <option value="IN_PROGRESS">In Progress</option>
        <option value="COMPLETED">Completed</option>
        <option value="CANCELLED">Cancelled</option>
      </select>

      <select
        value={serviceFilter}
        onChange={(e) => setServiceFilter(e.target.value)}
        aria-label="Service filter"
        className={cn(fieldBase, 'h-8 w-auto max-w-[145px] truncate text-xs')}
      >
        <option value="ALL">All Services</option>
        {services.map((s: AnyFixMe) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </>
  );

  const resetAllFilters = () => {
    setSearchQuery('');
    setStatusFilter('ALL');
    setServiceFilter('ALL');
  };

  return (
    <AdminLayout pageTitle="Schedule" noPadding>
      <Head>
        <title>Schedule | Qmova</title>
      </Head>

      <div className="flex w-full flex-1 flex-col overflow-x-hidden md:h-full md:min-h-0 md:overflow-hidden">
        {/* Compact Header Strip */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-border bg-card px-4 py-2 sm:px-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="sr-only">Schedule</h1>

            {view === 'day' ? (
              scheduleLoading ? (
                <span className="inline-flex items-center gap-1.5 text-xs text-on-surface-variant">
                  <RefreshCw className="size-3 animate-spin text-primary" />
                  Loading...
                </span>
              ) : dayStats ? (
                <div className="hidden flex-wrap items-center gap-1.5 md:flex">
                  {[
                    { label: 'Booked', value: dayStats.booked, color: 'text-sky-600 dark:text-sky-400', Icon: Calendar },
                    { label: 'Walk-ins', value: dayStats.walkins, color: 'text-emerald-600 dark:text-emerald-400', Icon: Users },
                    { label: 'Active', value: dayStats.inProgress, color: 'text-amber-600 dark:text-amber-400', Icon: Zap },
                    { label: 'Done', value: dayStats.completed, color: 'text-on-surface-variant', Icon: CheckCircle2 },
                  ].map((stat) => (
                    <span
                      key={stat.label}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5 text-[11px]"
                    >
                      <stat.Icon className={cn('size-3', stat.color)} strokeWidth={2} />
                      <span className={cn('font-semibold tabular-nums', stat.color)}>{stat.value}</span>
                      <span className="text-on-surface-variant">{stat.label}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-xs text-on-surface-variant">
                  {filteredAppointments.length} appointment{filteredAppointments.length !== 1 ? 's' : ''}
                </span>
              )
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5 text-[11px] text-on-surface-variant">
                <Calendar className="size-3" />
                <span className="font-semibold tabular-nums text-on-surface">
                  {view === 'week' ? calendarCount : filteredAppointments.length}
                </span>{' '}
                this {view}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Tabs<CalendarView>
              variant="pills"
              value={view}
              onChange={setView}
              items={[
                { id: 'day', label: 'Day' },
                { id: 'week', label: 'Week' },
                { id: 'month', label: 'Month' },
              ]}
            />

            {/* Date navigator */}
            <div className="flex h-8 items-center gap-0.5 rounded-lg border border-border bg-card px-1">
              <button
                type="button"
                onClick={handleRefresh}
                title="Refresh Data"
                aria-label="Refresh Data"
                className="mr-0.5 rounded border-r border-border py-1 pl-1 pr-1.5 text-on-surface-variant transition-colors hover:text-on-surface"
              >
                <RefreshCw className={cn('size-3.5', isLoading && 'animate-spin text-primary')} />
              </button>
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Previous"
                className="rounded p-1 text-on-surface-variant transition-colors hover:bg-muted hover:text-on-surface"
              >
                <ChevronLeft className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentDate(toBranchWall(new Date(), zone))}
                className={cn(
                  'min-w-[128px] rounded px-2 py-0.5 text-center text-xs font-medium transition-colors hover:bg-muted',
                  isToday ? 'font-semibold text-primary' : 'text-on-surface',
                )}
              >
                {dateLabel()}
              </button>
              <button
                type="button"
                onClick={() => navigate(1)}
                aria-label="Next"
                className="rounded p-1 text-on-surface-variant transition-colors hover:bg-muted hover:text-on-surface"
              >
                <ChevronRight className="size-3.5" />
              </button>
            </div>

            {calendarUnavailable && <LoadProblem what="the calendar" onRetry={handleRefresh} className="flex flex-1 items-center justify-center" />}

          {!calendarUnavailable && view === 'day' && (
              <Button
                type="button"
                variant={showSidebar ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => setShowSidebar((s) => !s)}
                title="Toggle Waitlist & Capacity drawer"
              >
                <Clock className="size-3.5" />
                <span className="hidden sm:inline">Waitlist</span>
                {waitlistBadgeCount > 0 && (
                  <span className="ml-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 py-0.5 text-[10px] font-semibold leading-none text-white tabular-nums">
                    {waitlistBadgeCount}
                  </span>
                )}
              </Button>
            )}

            <Button type="button" variant="outline" size="sm" onClick={exportToCSV} title="Export CSV">
              <Download className="size-3.5" />
              <span className="hidden md:inline">Export</span>
            </Button>

            <Button
              type="button"
              size="sm"
              onClick={() => {
                setCreateAt(null);
                setIsModalOpen(true);
              }}
            >
              <Plus className="size-3.5" />
              <span className="hidden sm:inline">New Appointment</span>
              <span className="sm:hidden">New</span>
            </Button>
          </div>
        </div>

        {/* Workspace body */}
        <div className="flex min-h-0 flex-1 flex-col gap-2.5 p-3 sm:p-4 md:overflow-hidden">
          {!calendarUnavailable && view === 'month' && (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {filterControls}
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="h-8 cursor-pointer rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-on-surface-variant transition-colors hover:bg-muted hover:text-on-surface"
                >
                  Reset
                </button>
              )}
            </div>
          )}

          {view === 'day' && (
            <div className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row md:overflow-hidden">
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <CalendarV2
                  view="day"
                  fillHeight
                  currentDate={currentDate}
                  appointments={calendarData.shown}
                  allAppointments={calendarData.all}
                  staff={staffData}
                  resources={resourcesData}
                  blockOffs={[...(scheduleViewData?.blockOffs ?? []), ...blockOffsData]}
                  services={scheduleViewData?.services ?? services}
                  locations={locationsData}
                  activeLocationId={activeLocationId}
                  selectedId={dossierVisit?.id ?? null}
                  isLoading={scheduleLoading}
                  onSelect={handleCardClick}
                  onCreateAt={openCreateAt}
                  serviceFilter={serviceFilter}
                  hasExtraFilters={hasActiveFilter}
                  onResetFilters={resetAllFilters}
                  extraFilters={filterControls}
                />
              </div>

              {dossierVisit ? (
                <div className="shrink-0 md:flex md:h-full md:min-h-0">
                  <VisitSheet
                    key={dossierVisit.id}
                    layout={isDesktop ? 'pane' : 'sheet'}
                    visit={openRecord(dossierVisit)}
                    onClose={() => setDossierVisit(null)}
                  />
                </div>
              ) : showSidebar ? (
                <ScheduleSidebar
                  services={scheduleViewData?.services ?? services}
                  appointments={scheduleDay?.appointments ?? appointmentsData}
                  locations={locationsData}
                  currentDate={currentDate}
                  onClose={() => setShowSidebar(false)}
                />
              ) : null}
            </div>
          )}

          {!calendarUnavailable && view === 'week' && (
            <div className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row md:overflow-hidden">
              <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <CalendarV2
                  view="week"
                  fillHeight
                  currentDate={currentDate}
                  appointments={calendarData.shown}
                  allAppointments={calendarData.all}
                  staff={staffData}
                  resources={resourcesData}
                  blockOffs={blockOffsData}
                  services={services}
                  locations={locationsData}
                  activeLocationId={activeLocationId}
                  selectedId={dossierVisit?.id ?? null}
                  isLoading={isLoading}
                  onSelect={handleCardClick}
                  onCreateAt={openCreateAt}
                  serviceFilter={serviceFilter}
                  hasExtraFilters={hasActiveFilter}
                  onResetFilters={resetAllFilters}
                  extraFilters={filterControls}
                />
              </div>

              {dossierVisit && (
                <div className="shrink-0 md:flex md:h-full md:min-h-0">
                  <VisitSheet
                    key={dossierVisit.id}
                    layout={isDesktop ? 'pane' : 'sheet'}
                    visit={openRecord(dossierVisit)}
                    onClose={() => setDossierVisit(null)}
                  />
                </div>
              )}
            </div>
          )}

          {!calendarUnavailable && view === 'month' && (
            <div className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row md:overflow-hidden">
              <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                <div className="mb-px grid shrink-0 grid-cols-7">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                    <div
                      key={d}
                      className="py-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant"
                    >
                      {d}
                    </div>
                  ))}
                </div>

                <div className="grid min-h-[420px] flex-1 grid-cols-7 grid-rows-6 gap-px overflow-hidden rounded-xl border border-border bg-border shadow-xs md:min-h-0">
                  {calendarDays.map((day) => {
                    const isCurrentMonth = day.getMonth() === currentDate.getMonth();
                    const isT = isSameDay(day, toBranchWall(new Date(), zone));
                    const dayApts = combinedItems.filter((apt) =>
                      isSameDay(wallTime(apt.scheduledTime || apt.createdAt, apt.locationId), day),
                    );
                    return (
                      <div
                        key={day.toISOString()}
                        onClick={() => {
                          setCurrentDate(new Date(day));
                          setView('day');
                        }}
                        className={cn(
                          'min-h-[72px] cursor-pointer overflow-hidden bg-card p-1.5 transition-colors hover:bg-muted/40 md:min-h-0',
                          !isCurrentMonth && 'opacity-35',
                        )}
                      >
                        <div
                          className={cn(
                            'mb-1 flex size-6 items-center justify-center rounded-md text-xs font-semibold tabular-nums transition-colors',
                            isT ? 'bg-primary text-white shadow-xs' : 'text-on-surface hover:bg-primary/10',
                          )}
                        >
                          {format(day, 'd')}
                        </div>
                        <div className="space-y-0.5">
                          {dayApts.slice(0, 3).map((apt) => {
                            const s = apt.currentState || apt.status || 'SCHEDULED';
                            return (
                              <div
                                key={apt.id}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleCardClick(apt);
                                }}
                                className={cn(
                                  'cursor-pointer truncate rounded px-1.5 py-0.5 text-[10px] font-medium transition-opacity hover:opacity-85',
                                  getStatusChipClasses(s),
                                )}
                              >
                                {apt.customer?.name || apt.customerName || 'Walk-in'}
                              </div>
                            );
                          })}
                          {dayApts.length > 3 && (
                            <div className="pl-1 text-[10px] font-medium text-on-surface-variant">
                              +{dayApts.length - 3} more
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {dossierVisit && (
                <div className="shrink-0 md:flex md:h-full md:min-h-0">
                  <VisitSheet
                    key={dossierVisit.id}
                    layout={isDesktop ? 'pane' : 'sheet'}
                    visit={openRecord(dossierVisit)}
                    onClose={() => setDossierVisit(null)}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <CreateAppointmentModal
        isOpen={isModalOpen}
        onClose={() => {
          setIsModalOpen(false);
          setCreateAt(null);
        }}
        initialDate={createAt?.date}
        initialTime={createAt?.time}
        initialLocationId={activeLocationId}
      />
    </AdminLayout>
  );
}
