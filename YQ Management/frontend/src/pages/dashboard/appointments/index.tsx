import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { useBoardQuery } from '@/hooks/useBoardQuery';
import { LoadProblem } from '@/components/offline/LoadProblem';
import Head from 'next/head';
import { useRouter } from 'next/router';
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
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../../lib/api';
import { csvCell, isBooking, matchesStatus, scheduleDayStats, STATUS_FILTERS } from '@/lib/schedule-stats';
import { stepDate, viewRange, type CalendarView } from '@/lib/booking-time';
import { locationZone, toBranchWall, daySpan, onWallDay } from '@/lib/branch-time';
import { VisitSheet } from '../../../components/visit-sheet';
import { useMediaQuery } from '../../../components/visit-sheet/useMediaQuery';
import { CreateAppointmentModal, type MadeBooking, type WaitingCustomer } from '../../../components/modals/CreateAppointmentModal';
import { CalendarV2, type CalendarHandle } from '../../../components/calendar/CalendarV2';
import { ScheduleSidebar } from '../../../components/ScheduleSidebar';
import { format } from 'date-fns';
import { getStatusChipClasses, getStatusMeta } from '@/lib/visit-status';
import { useAuth } from '@/components/AuthContext';
import { isExecutiveRole } from '@/lib/navigation';
import { useLocation } from '../../../components/LocationContext';
import { Button, Input, Tabs, fieldBase } from '@/components/ui';
import { cn } from '@/lib/utils';
import { openRecord } from '@/components/visit-sheet/helpers';

function isSameDay(a: Date, b: Date) {
  return a.getDate() === b.getDate() && a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
}

export default function AppointmentsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { activeLocationId, setActiveLocationId } = useLocation();
  const { user } = useAuth();
  const calendar = useRef<CalendarHandle>(null);
  /** Someone from the waitlist the form is open for. */
  const [waiting, setWaiting] = useState<WaitingCustomer | null>(null);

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
  const [createAt, setCreateAt] = useState<{
    date: string;
    time: string;
    staffId?: string | null;
    resourceId?: string | null;
  } | null>(null);
  /** The booking just made, or followed from a "Show" link: brought into view and ringed. */
  const [highlightId, setHighlightId] = useState<string | null>(null);

  const showBooking = (id: string | null, day: Date) => {
    setCurrentDate(day);
    setHighlightId(id);
    setDossierVisit(null);
    // A filter could hide the very booking we are pointing at.
    setSearchQuery('');
    setStatusFilter('ALL');
    setServiceFilter('ALL');
  };

  // /dashboard/appointments?date=2026-12-30&booking=…&location=…
  const { date: linkDate, booking: linkBooking, location: linkLocation } = router.query;
  const link = typeof linkDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(linkDate) ? router.asPath : null;
  const [followed, setFollowed] = useState<string | null>(null);
  if (link && link !== followed) {
    setFollowed(link);
    const [y, m, d] = (linkDate as string).split('-').map(Number);
    showBooking(typeof linkBooking === 'string' ? linkBooking : null, new Date(y, m - 1, d));
  }
  useEffect(() => {
    if (link && typeof linkLocation === 'string' && activeLocationId && !['all', linkLocation].includes(activeLocationId))
      setActiveLocationId(linkLocation);
    // Once per link: the branch can be changed freely afterwards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [link]);


  const locParam = activeLocationId && activeLocationId !== 'all' ? `&locationId=${activeLocationId}` : '';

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
  const zones =
    activeLocationId && activeLocationId !== 'all'
      ? [zone]
      : locationsData.length
        ? locationsData.map((l) => l.timezone)
        : [zone];
  const [firstDay, lastDay] = viewRange(currentDate, view);
  const span = { start: daySpan(firstDay, zones).start, end: daySpan(lastDay, zones).end };
  const spanStart = span.start.toISOString();
  const spanEnd = span.end.toISOString();

  const {
    data: scheduleViewData,
    isLoading: scheduleLoading,
    unavailable: scheduleUnavailable,
    refetch: refetchSchedule,
  } = useBoardQuery({
    what: 'the calendar',
    queryKey: ['schedule-view', activeLocationId, spanStart, spanEnd],
    queryFn: () =>
      fetchApi(
        `/appointments/schedule-view?date=${dateStr}&start=${encodeURIComponent(spanStart)}&end=${encodeURIComponent(spanEnd)}${locParam}`,
      ),
    // Bookings arrive live; this catches visits moving on, and a dropped connection.
    refetchInterval: 60_000,
  });

  // ...and each item then counts only on its own branch's day.
  const scheduleDay = useMemo(() => {
    if (!scheduleViewData || view !== 'day') return null;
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
  }, [scheduleViewData, locationsData, activeLocationId, currentDate, view]);

  const appointmentsData: AnyFixMe[] = useMemo(() => scheduleViewData?.appointments ?? [], [scheduleViewData]);
  const services: AnyFixMe[] = useMemo(() => scheduleViewData?.services ?? [], [scheduleViewData]);
  const staffData: AnyFixMe[] = useMemo(() => scheduleViewData?.staff ?? [], [scheduleViewData]);
  const resourcesData: AnyFixMe[] = useMemo(() => scheduleViewData?.resources ?? [], [scheduleViewData]);
  const blockOffsData: AnyFixMe[] = useMemo(() => scheduleViewData?.blockOffs ?? [], [scheduleViewData]);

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
    enabled: view !== 'month',
    staleTime: 20_000,
  });

  const calendarUnavailable = scheduleUnavailable;
  const isLoading = scheduleLoading;

  const handleRefresh = () => {
    refetchSchedule();
    void queryClient.invalidateQueries({ queryKey: ['waitlist-count'] });
  };

  /** Bookings, and the walk-ins that have no booking, on screen after the filters. */
  const filteredAppointments = useMemo(() => {
    // `day` is the branch's own clock, worked out once here: it is slow to ask for again in every cell.
    const items: AnyFixMe[] = [
      ...appointmentsData.map((a) => ({
        ...a,
        _type: 'Appointment',
        scheduledTime: a.scheduledStart || a.createdAt,
        currentState: a.status,
      })),
      ...(scheduleViewData?.visits ?? [])
        .filter((v: AnyFixMe) => !v.appointmentId)
        .map((v: AnyFixMe) => ({ ...v, _type: 'Visit', scheduledTime: v.scheduledTime || v.createdAt })),
    ].map((item) => ({ ...item, day: wallTime(item.scheduledTime, item.locationId) }));
    const q = searchQuery.toLowerCase();
    return items.filter((item) => {
      const { day } = item;
      const inView = day >= firstDay && day < new Date(lastDay.getFullYear(), lastDay.getMonth(), lastDay.getDate() + 1);
      return (
        inView &&
        (!q ||
          item.customer?.name?.toLowerCase().includes(q) ||
          item.customer?.phone?.includes(searchQuery) ||
          item.customerName?.toLowerCase().includes(q)) &&
        matchesStatus(statusFilter, item.currentState) &&
        (serviceFilter === 'ALL' || item.serviceId === serviceFilter)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the two days follow from currentDate and view
  }, [appointmentsData, scheduleViewData, searchQuery, currentDate, view, statusFilter, serviceFilter, wallTime]);
  // A month also draws the edges of its neighbours, which are not part of the count or the export.
  const bookedItems = filteredAppointments.filter(
    (a) =>
      a.currentState !== 'BLOCKED' &&
      (view !== 'month' || a.day.getMonth() === currentDate.getMonth()),
  );

  const calendarData = useMemo(() => {
    if (view === 'month') return { shown: [] as AnyFixMe[], all: [] as AnyFixMe[] };
    const source: AnyFixMe[] =
      view === 'day' && Array.isArray(scheduleDay?.appointments) ? scheduleDay.appointments : appointmentsData;
    const [rangeStart, last] = viewRange(currentDate, view);
    const rangeEnd = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1);
    const inRange = source.filter((a: AnyFixMe) => {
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
        matchesStatus(statusFilter, a.status) &&
        (serviceFilter === 'ALL' || a.serviceId === serviceFilter)
      );
    });
    return { shown, all: inRange };
  }, [view, scheduleDay, appointmentsData, currentDate, searchQuery, statusFilter, serviceFilter, wallTime]);

  const calendarCount = calendarData.shown.filter((a: AnyFixMe) => isBooking(a.status)).length;

  const exportToCSV = () => {
    const headers = ['Type', 'Customer Name', 'Phone', 'Service', 'Date & Time', 'Status'];
    const rows = bookedItems.map((apt: AnyFixMe) => {
      const d = wallTime(apt.scheduledTime || apt.createdAt, apt.locationId);
      return [
        apt._type,
        apt.customer?.name || apt.customerName || '',
        apt.customer?.phone || '',
        apt.service?.name || '',
        format(d, 'yyyy-MM-dd HH:mm'),
        getStatusMeta(apt.currentState).label,
      ]
        .map(csvCell)
        .join(',');
    });
    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `appointments_${view === 'day' ? '' : `${view}_`}${format(view === 'month' ? currentDate : firstDay, view === 'month' ? 'yyyy-MM' : 'yyyy-MM-dd')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const goTo = (day: Date) => {
    setHighlightId(null);
    setCurrentDate(day);
  };
  const navigate = (dir: 1 | -1) => goTo(stepDate(currentDate, view, dir));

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
      const [ws, we] = [firstDay, lastDay];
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

  const calendarDays = Array.from(
    { length: 42 },
    (_, i) => new Date(firstDay.getFullYear(), firstDay.getMonth(), firstDay.getDate() + i),
  );

  const openCreateAt = (start: Date, column: { staffId?: string | null; resourceId?: string | null }) => {
    setCreateAt({ date: format(start, 'yyyy-MM-dd'), time: format(start, 'HH:mm'), ...column });
    setIsModalOpen(true);
  };

  /** Go to a booking that was just made. False when it is at a branch that is not on screen. */
  const onCreated = (b: MadeBooking) => {
    if (activeLocationId && activeLocationId !== 'all' && b.locationId !== activeLocationId) return false;
    showBooking(b.id, wallTime(b.start, b.locationId));
    return true;
  };

  const waitingCustomer = (entry: AnyFixMe): WaitingCustomer => ({
    ...entry,
    name: entry.customer?.name || 'Customer',
    phone: entry.customer?.phone,
  });
  const bookWaiting = (entry: AnyFixMe) => {
    setWaiting(waitingCustomer(entry));
    // Start on the day on screen, or the first day they asked for when that is later.
    const wanted = entry.windowStart && wallTime(entry.windowStart, entry.locationId);
    const day = wanted && wanted > currentDate ? wanted : currentDate;
    setCreateAt({ date: format(day, 'yyyy-MM-dd'), time: '' });
    setIsModalOpen(true);
  };
  const dragWaiting = (e: React.PointerEvent, entry: AnyFixMe) => {
    const who = waitingCustomer(entry);
    const service = services.find((s) => s.id === entry.serviceId);
    calendar.current?.dragIn(
      e,
      {
        id: entry.id,
        name: who.name,
        service: service?.name ?? '',
        minutes: service?.expectedDuration || 15,
        locationId: entry.locationId,
        staffId: entry.staffId,
      },
      (start, column) => {
        setWaiting(who);
        openCreateAt(start, column);
      },
    );
  };

  const handleCardClick = (apt: AnyFixMe) => {
    setHighlightId(null);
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
        {STATUS_FILTERS.map((f) => (
          <option key={f.id} value={f.id}>
            {f.label}
          </option>
        ))}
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

  const waitlistPanel = (
    <ScheduleSidebar
      services={services}
      appointments={appointmentsData.filter((a) => isSameDay(wallTime(a.scheduledStart, a.locationId), currentDate))}
      locations={locationsData}
      staff={staffData}
      currentDate={currentDate}
      onClose={() => setShowSidebar(false)}
      onBook={bookWaiting}
      onDragEntry={dragWaiting}
    />
  );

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
                    { label: 'Booked', value: dayStats.booked, color: 'text-info', Icon: Calendar },
                    { label: 'Walk-ins', value: dayStats.walkins, color: 'text-success', Icon: Users },
                    { label: 'Active', value: dayStats.inProgress, color: 'text-amber-600 dark:text-orange-400', Icon: Zap },
                    { label: 'Done', value: dayStats.completed, color: 'text-on-surface-variant', Icon: CheckCircle2 },
                  ].map((stat) => (
                    <span
                      key={stat.label}
                      className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5 text-xs"
                    >
                      <stat.Icon className={cn('size-3', stat.color)} strokeWidth={2} />
                      <span className={cn('font-semibold tabular-nums', stat.color)}>{stat.value}</span>
                      <span className="text-on-surface-variant">{stat.label}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-xs text-on-surface-variant">
                  {bookedItems.length} appointment{bookedItems.length !== 1 ? 's' : ''}
                </span>
              )
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-2 py-0.5 text-xs text-on-surface-variant">
                <Calendar className="size-3" />
                <span className="font-semibold tabular-nums text-on-surface">
                  {view === 'week' ? calendarCount : bookedItems.filter((a) => isBooking(a.currentState)).length}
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
                onClick={() => goTo(toBranchWall(new Date(), zone))}
                title="Go to today"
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

          {!calendarUnavailable && view !== 'month' && (
              <Button
                type="button"
                variant={showSidebar ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => setShowSidebar((s) => !s)}
                title="Waitlist and capacity"
                aria-label={waitlistBadgeCount > 0 ? `Waitlist, ${waitlistBadgeCount} waiting` : 'Waitlist'}
                aria-pressed={showSidebar}
              >
                <Clock className="size-3.5" />
                <span className="hidden sm:inline">Waitlist</span>
                {waitlistBadgeCount > 0 && (
                  <span className="ml-0.5 inline-flex min-w-4 items-center justify-center rounded-full bg-primary px-1 py-0.5 text-xs font-semibold leading-none text-primary-foreground tabular-nums">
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
                setWaiting(null);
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
                  blockOffs={blockOffsData}
                  services={services}
                  locations={locationsData}
                  activeLocationId={activeLocationId}
                  selectedId={dossierVisit?.id ?? null}
                  isLoading={scheduleLoading}
                  onSelect={handleCardClick}
                  onCreateAt={openCreateAt}
                  highlightId={highlightId}
                  canBlock={isExecutiveRole(user?.role)}
                  handle={calendar}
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
                waitlistPanel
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
                  highlightId={highlightId}
                  canBlock={isExecutiveRole(user?.role)}
                  handle={calendar}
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
                waitlistPanel
              ) : null}
            </div>
          )}

          {!calendarUnavailable && view === 'month' && (
            <div className="flex min-h-0 flex-1 flex-col gap-3 md:flex-row md:overflow-hidden">
              <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
                <div className="mb-px grid shrink-0 grid-cols-7">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                    <div
                      key={d}
                      className="py-1.5 text-center text-xs font-semibold uppercase tracking-wider text-on-surface-variant"
                    >
                      {d}
                    </div>
                  ))}
                </div>

                <div className="grid min-h-[420px] flex-1 grid-cols-7 grid-rows-6 gap-px overflow-hidden rounded-xl border border-border bg-border shadow-xs md:min-h-0">
                  {calendarDays.map((day) => {
                    const isCurrentMonth = day.getMonth() === currentDate.getMonth();
                    const isT = isSameDay(day, toBranchWall(new Date(), zone));
                    const dayApts = filteredAppointments
                      .filter((apt) => isSameDay(apt.day, day))
                      .sort((a, b) => Number(b.id === highlightId) - Number(a.id === highlightId));
                    return (
                      <div
                        key={day.toISOString()}
                        onClick={() => {
                          goTo(day);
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
                            isT ? 'bg-primary text-primary-foreground shadow-xs' : 'text-on-surface hover:bg-primary/10',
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
                                  'cursor-pointer truncate rounded px-1.5 py-0.5 text-xs font-medium transition-opacity hover:opacity-85',
                                  getStatusChipClasses(s),
                                  highlightId === apt.id && 'ring-2 ring-primary',
                                )}
                              >
                                {s === 'BLOCKED'
                                  ? apt.customerNotes || 'Blocked time'
                                  : apt.customer?.name || apt.customerName || 'Walk-in'}
                              </div>
                            );
                          })}
                          {dayApts.length > 3 && (
                            <div className="pl-1 text-xs font-medium text-on-surface-variant">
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
          setWaiting(null);
        }}
        initialDate={createAt?.date ?? dateStr}
        initialTime={createAt?.time}
        initialStaffId={createAt?.staffId}
        initialResourceId={createAt?.resourceId}
        staff={staffData}
        resources={resourcesData}
        onCreated={onCreated}
        waiting={waiting}
        initialLocationId={activeLocationId}
      />
    </AdminLayout>
  );
}
