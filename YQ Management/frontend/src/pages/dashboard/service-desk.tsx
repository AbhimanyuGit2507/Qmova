import { Badge, Button, Input, Skeleton } from '@/components/ui';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import { useRouter } from 'next/router';
import AdminLayout from '../../components/AdminLayout';
import { useQuery, useQueryClient, useMutation } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { cn } from '../../lib/utils';
import { CreateVisitModal } from '../../components/modals/CreateVisitModal';
import { ScannerModal } from '../../components/modals/ScannerModal';
import { Columns3, List, Megaphone, Plus, ScanLine, Search, X } from 'lucide-react';
import { toast } from 'sonner';
import { useLocation } from '../../components/LocationContext';
import { useIndustry } from '../../hooks/useIndustry';
import { useAuth } from '../../components/AuthContext';
import { useSocket } from '../../components/SocketProvider';
import { useUI } from '../../components/UIContext';
import { VisitSheet, useVisitActions } from '../../components/visit-sheet';
import { useMediaQuery } from '../../components/visit-sheet/useMediaQuery';
import { daySpan, toBranchWall } from '@/lib/branch-time';
import { useListZone } from '@/hooks/useBranchZone';
import { useNow } from '../../components/visit-sheet/useNow';
import { BoardColumns, type BoardColumn } from '../../components/live-board/BoardColumns';
import { ListView } from '../../components/live-board/ListView';
import {
  DONE_STAGE,
  FLOW_COLUMNS,
  bookingsWithoutVisit,
  groupByFlow,
  groupByStage,
  hasStagePipeline,
  stageColumnsFromFlow,
  type FlowColumnId,
} from '../../components/live-board/board-model';
import { SampleCustomersBar, TrySampleCustomers } from '@/components/sample/SampleCustomers';
import { departmentsOf } from '@/lib/departments';
import { locationZone } from '@/lib/branch-time';
import { sayCalled } from '@/lib/called-toast';
import { useBoardQuery } from '@/hooks/useBoardQuery';
import { LoadProblem } from '@/components/offline/LoadProblem';
import { overlayActions } from '@/lib/offline/action-queue';
import { boardQueues, boardServices, boardVisits } from '@/lib/offline/device-cache';
import { useLineOutlook } from '@/hooks/useLineOutlook';
import { useQueuedActions } from '@/lib/offline/store';

type BoardView = 'flow' | 'stage' | 'list';

const SOCKET_EVENTS = [
  'VISIT_CREATED',
  'VISIT_CALLED',
  'VISIT_COMPLETED',
  'VISIT_CHECKED_IN',
  'VISIT_MISSED',
  'VISIT_CANCELLED',
  'APPOINTMENT_CREATED',
  'queue_status_changed',
  'QUEUE_EMERGENCY_PAUSED',
  'visit_updated',
  'visit_step_activated',
  'visit_step_completed',
  'VISIT_UPDATED',
  'visit_created',
  'visit_called',
  'visit_completed',
  'visit_checked_in',
  'visit_missed',
  'visit_cancelled',
];

const PAUSED = ['PAUSED', 'PAUSED_FOR_EMERGENCY', 'CLOSED'];

const one = (q: string | string[] | undefined) => (Array.isArray(q) ? q[0] : q) || '';

/** Legacy queue tokens, shaped like visits so they can sit on the board. */
function tokensFromQueues(queues: AnyFixMe[]): AnyFixMe[] {
  return queues.flatMap((q: AnyFixMe) =>
    (q.tokens || []).map((t: AnyFixMe) => ({
      ...t,
      isToken: true,
      customer: { name: t.customerName, phone: t.phone },
      waitingStart: t.joinedAt,
      service: q.services?.[0] || { name: q.name },
      serviceId: q.services?.[0]?.id,
      location: q.location || { name: 'Queue' },
      ticketNumber: `#TKT-${t.id.substring(0, 4)}`,
      currentState: t.status === 'SERVING' ? 'IN_SERVICE' : t.status === 'COMPLETED' ? 'COMPLETED' : 'WAITING',
    })),
  );
}

export default function LiveBoard() {
  const router = useRouter();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { activeLocationId, allowedLocations } = useLocation();
  const industry = useIndustry();
  const { isSidebarCollapsed, setSidebarCollapsed } = useUI();
  const { socket } = useSocket();
  const isDesktop = useMediaQuery('(min-width: 768px)');
  const now = useNow(30_000); // keeps waiting times on the cards fresh

  // ── URL state: view, service filter, list column ──
  const view: BoardView = (['flow', 'stage', 'list'] as const).find((v) => v === one(router.query.view)) ?? 'flow';
  const serviceFilter = one(router.query.serviceId) || null;
  const departmentParam = one(router.query.department) || null;
  const listColumn = one(router.query.col) || null;
  const setQuery = (patch: Record<string, string | null>) => {
    const next: Record<string, string> = {};
    for (const [k, v] of Object.entries({ ...router.query, ...patch })) {
      const val = Array.isArray(v) ? v[0] : v;
      if (val) next[k] = val;
    }
    router.replace({ pathname: router.pathname, query: next }, undefined, { shallow: true });
  };

  const [search, setSearch] = useState('');
  const [selectedRaw, setSelected] = useState<AnyFixMe | null>(null);
  const [walkIn, setWalkIn] = useState<{ mode: 'walkin' | 'appointment'; name?: string; phone?: string } | null>(
    null,
  );
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [showApprovals, setShowApprovals] = useState(false);
  const [confirmPause, setConfirmPause] = useState(false);

  // The Inbox links here with ?new=true&name=&phone= to start a walk-in.
  const newKey = router.query.new === 'true' ? `${one(router.query.name)}|${one(router.query.phone)}` : null;
  const [handledNewKey, setHandledNewKey] = useState<string | null>(null);
  if (newKey && newKey !== handledNewKey) {
    setHandledNewKey(newKey);
    setWalkIn({ mode: 'walkin', name: one(router.query.name), phone: one(router.query.phone) });
  }
  useEffect(() => {
    if (newKey) setQuery({ new: null, name: null, phone: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [newKey]);

  const controller = useVisitActions({
    onVisitClosed: (id) => setSelected((prev: AnyFixMe) => (prev?.id === id ? null : prev)),
    onOpenScanner: () => setIsScannerOpen(true),
  });

  // ── Data ──
  const locId = activeLocationId && activeLocationId !== 'all' ? activeLocationId : null;
  const tz = useListZone(locId);
  const branchKey = locId ?? 'all';
  const {
    data: visitsRes,
    isLoading,
    unavailable: boardUnavailable,
    failed: visitsFailed,
    isFetching,
    refetch: refetchBoard,
  } = useBoardQuery({
    queryKey: ['visits', 'today', activeLocationId, tz],
    queryFn: () =>
      fetchApi(`/visits?scope=today&limit=500${locId ? `&locationId=${locId}` : ''}&tz=${encodeURIComponent(tz)}`),
    what: 'the queue',
    // Changes come live. This is for the one that got lost on the way.
    refetchInterval: 60_000,
    device: {
      name: `desk.visits.${branchKey}`,
      toDevice: (res) => ({ data: boardVisits(Array.isArray(res) ? res : res?.data), meta: { total: res?.meta?.total } }),
    },
  });
  // The day's list stops at 500 visits. Past that, the department is asked for by itself.
  const truncated = (visitsRes?.meta?.total ?? 0) > (visitsRes?.data?.length ?? 0);
  const { data: departmentRes } = useBoardQuery({
    queryKey: ['visits', 'today', activeLocationId, tz, 'department', departmentParam],
    queryFn: () =>
      fetchApi(
        `/visits?scope=today&limit=500&department=${encodeURIComponent(departmentParam ?? '')}${locId ? `&locationId=${locId}` : ''}&tz=${encodeURIComponent(tz)}`,
      ),
    enabled: Boolean(departmentParam) && truncated,
  });
  const boardRes = (departmentParam && truncated && departmentRes) || visitsRes;
  const queuedActions = useQueuedActions();
  const visits: AnyFixMe[] = useMemo(
    () => overlayActions(Array.isArray(boardRes) ? boardRes : boardRes?.data || [], queuedActions),
    [boardRes, queuedActions],
  );
  const visitTotal: number = boardRes?.meta?.total ?? visits.length;

  // Worked out again on every draw, so a board left open overnight shows the new day.
  const span = daySpan(toBranchWall(now, tz), [tz]);
  const dayRange = { start: span.start.toISOString(), end: span.end.toISOString() };
  const { data: schedule } = useBoardQuery({
    queryKey: ['schedule-view', 'board', activeLocationId, dayRange.start],
    queryFn: () =>
      fetchApi(
        `/appointments/schedule-view?start=${encodeURIComponent(dayRange.start)}&end=${encodeURIComponent(dayRange.end)}${locId ? `&locationId=${locId}` : ''}`,
      ),
    what: "today's bookings",
    device: {
      name: `desk.bookings.${branchKey}`,
      toDevice: (res) => ({ appointments: boardVisits(res?.appointments) }),
    },
  });

  const { data: tenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
  });
  const { data: queues = [] } = useBoardQuery({
    queryKey: ['queues', activeLocationId],
    queryFn: async () => (await fetchApi(`/queue${locId ? `?locationId=${locId}` : ''}`)) ?? [],
    what: 'the queue',
    device: { name: `desk.queues.${branchKey}`, toDevice: boardQueues },
  });
  const { data: pendingAppointments = [] } = useBoardQuery({
    queryKey: ['appointments', 'pending', activeLocationId],
    queryFn: () =>
      fetchApi(`/appointments?status=PENDING_APPROVAL${locId ? `&locationId=${locId}` : ''}`).then((r) => r ?? []),
    what: 'booking requests',
  });
  const { data: services = [] } = useBoardQuery({
    queryKey: ['services', activeLocationId],
    queryFn: () => fetchApi(`/service${locId ? `?locationId=${locId}` : ''}`).then((r) => r ?? []),
    what: 'services',
    device: { name: `desk.services.${branchKey}`, toDevice: boardServices },
  });
  const { data: stageFlow } = useQuery({
    queryKey: ['service-flow', 'board', serviceFilter],
    queryFn: () => fetchApi(`/service-flows/by-service/${serviceFilter}`),
    enabled: Boolean(serviceFilter),
  });

  // Live updates
  useEffect(() => {
    if (!socket || !tenant?.id) return;
    socket.emit('joinTenantRoom', tenant.id);
    const refresh = () => {
      queryClient.invalidateQueries({ queryKey: ['visit-detail'] });
      queryClient.invalidateQueries({ queryKey: ['visits', 'today', activeLocationId] });
      queryClient.invalidateQueries({ queryKey: ['queues', activeLocationId] });
      queryClient.invalidateQueries({ queryKey: ['appointments', 'pending', activeLocationId] });
      queryClient.invalidateQueries({ queryKey: ['schedule-view', 'board', activeLocationId] });
    };
    SOCKET_EVENTS.forEach((ev) => socket.on(ev, refresh));
    return () => SOCKET_EVENTS.forEach((ev) => socket.off(ev, refresh));
  }, [socket, tenant?.id, queryClient, activeLocationId]);

  // Say so once per browser session when a WhatsApp that worked before has dropped out.
  useEffect(() => {
    if (!tenant?.whatsappPhone || tenant.whatsappConnected) return;
    const KEY = 'qmova_whatsapp_warned';
    if (sessionStorage.getItem(KEY)) return;
    const timer = setTimeout(() => {
      sessionStorage.setItem(KEY, '1');
      toast.warning('WhatsApp is no longer connected. Customers get email and phone alerts until it is back.');
    }, 10_000);
    return () => clearTimeout(timer);
  }, [tenant]);

  // ── Scope: managers only see their services ──
  const allowedServiceIds = user?.role === 'MANAGER' ? user.allowedServiceIds || [] : [];
  const inScope = (serviceId?: string) => allowedServiceIds.length === 0 || allowedServiceIds.includes(serviceId || '');
  const scopedQueues = (queues as AnyFixMe[]).filter(
    (q) => allowedServiceIds.length === 0 || (q.services || []).some((s: AnyFixMe) => inScope(s.id)),
  );
  const scopedServices = (services as AnyFixMe[]).filter((s) => !s.isArchived && inScope(s.id));
  const departments = departmentsOf(scopedServices);
  // A link to a department that no longer exists shows everyone, not an empty board.
  const department = departmentParam && departments.includes(departmentParam) ? departmentParam : null;
  const departmentServices = department ? scopedServices.filter((s) => s.department === department) : scopedServices;
  const inDepartment = (serviceId?: string) => !department || departmentServices.some((s) => s.id === serviceId);
  const approvals = (pendingAppointments as AnyFixMe[]).filter((a) => inScope(a.serviceId));

  const items = [
    ...visits,
    ...bookingsWithoutVisit(schedule?.appointments || [], visits),
    ...tokensFromQueues(scopedQueues),
  ].filter((v) => inScope(v.serviceId) && inDepartment(v.serviceId));
  const isEmptyDay = visits.length === 0 && items.length === 0 && !department && !visitsFailed;

  const filters = { search, serviceId: serviceFilter };
  const flow = groupByFlow(items, filters);
  const stageCols = stageColumnsFromFlow(stageFlow);
  const stageAvailable = Boolean(serviceFilter) && hasStagePipeline(stageFlow);
  const effectiveView: BoardView = view === 'stage' && !stageAvailable ? 'flow' : view;

  const selected = selectedRaw?.id ? items.find((v) => v.id === selectedRaw.id) || selectedRaw : selectedRaw;

  // Give the docked drawer room by folding the main sidebar while it is open.
  const autoCollapsed = useRef(false);
  const collapsedRef = useRef(isSidebarCollapsed);
  useEffect(() => {
    collapsedRef.current = isSidebarCollapsed;
  }, [isSidebarCollapsed]);
  useEffect(() => {
    if (selected && isDesktop && !collapsedRef.current) {
      autoCollapsed.current = true;
      setSidebarCollapsed(true, { persist: false });
    } else if (!selected && autoCollapsed.current) {
      autoCollapsed.current = false;
      setSidebarCollapsed(false, { persist: false });
    }
  }, [selected, isDesktop, setSidebarCollapsed]);
  useEffect(
    () => () => {
      if (autoCollapsed.current) setSidebarCollapsed(false, { persist: false });
    },
    [setSidebarCollapsed],
  );

  // ── Queue controls ──
  const openQueues = scopedQueues.filter((q) => !PAUSED.includes(q.status));
  const walkInsOpen = scopedQueues.length === 0 || openQueues.length > 0;
  const toggleWalkIns = useMutation({
    mutationFn: async () => {
      const status = walkInsOpen ? 'PAUSED' : 'ACTIVE';
      const targets = walkInsOpen ? openQueues : scopedQueues;
      await Promise.all(
        targets.map((q) =>
          fetchApi(`/queue/${q.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
        ),
      );
      return status;
    },
    onSuccess: (status) => {
      toast.success(status === 'PAUSED' ? 'Walk-ins paused. People already waiting stay in line.' : 'Walk-ins open');
      queryClient.invalidateQueries({ queryKey: ['queues'] });
    },
    onError: () => toast.error('Could not change walk-ins'),
  });

  const callNext = useMutation({
    mutationFn: (queueId: string) => fetchApi(`/queue/${queueId}/announce-next`, { method: 'POST' }),
    onSuccess: (result: AnyFixMe) => {
      const previous = result?.previous;
      if (previous && !previous.completed) {
        toast.warning(
          previous.reason === 'UNPAID'
            ? 'Previous customer still has to pay. Use Take payment on their card.'
            : previous.reason === 'STAGES_LEFT'
              ? 'Previous customer has stages left, so their visit stays open.'
              : 'Could not complete the previous customer. Complete them by hand.',
        );
      } else if (previous?.completed) {
        toast.success('Previous customer completed.');
      }
      if (result?.announced) {
        sayCalled(result);
      } else {
        toast.info(result?.message || 'Nobody is waiting in this line.');
      }
      queryClient.invalidateQueries({ queryKey: ['visits'] });
    },
    onError: () => toast.error('Could not call the next customer.'),
  });
  const callQueues = serviceFilter
    ? openQueues.filter((q) => (q.services || []).some((s: AnyFixMe) => s.id === serviceFilter))
    : department
      ? openQueues.filter((q) => (q.services || []).some((s: AnyFixMe) => inDepartment(s.id)))
      : openQueues;

  const decide = useMutation({
    mutationFn: ({ id, approve }: { id: string; approve: boolean }) =>
      fetchApi(`/appointments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(approve ? { status: 'SCHEDULED' } : { status: 'REJECTED', notes: 'Schedule conflict' }),
      }),
    onSuccess: (_d, { approve }) => {
      toast.success(approve ? 'Booking approved' : 'Booking declined');
      queryClient.invalidateQueries({ queryKey: ['appointments'] });
      queryClient.invalidateQueries({ queryKey: ['schedule-view'] });
    },
    onError: () => toast.error('Could not update the booking'),
  });

  // ── Columns ──
  const addWalkIn = () => setWalkIn({ mode: 'walkin' });
  const flowColumns: BoardColumn[] = FLOW_COLUMNS.map((c) => ({
    id: c.id,
    label: c.label,
    items: flow[c.id],
    onAdd:
      c.id === 'waiting' ? addWalkIn : c.id === 'booked' ? () => setWalkIn({ mode: 'appointment' }) : undefined,
  }));
  const byStage = groupByStage(items, stageCols, filters);
  const stageColumns: BoardColumn[] = [
    ...stageCols.map((c, i) => ({ id: c.id, label: c.name, items: byStage[c.id] || [], onAdd: i === 0 ? addWalkIn : undefined })),
    { id: DONE_STAGE, label: 'Done', items: byStage[DONE_STAGE] || [] },
  ];
  const listItems =
    listColumn && listColumn in flow
      ? flow[listColumn as FlowColumnId]
      : [...flow.waiting, ...flow.inService, ...flow.booked, ...flow.done];
  const listNote =
    visitTotal > visits.length ? `Showing ${visits.length} of ${visitTotal} visits today. Search to find the rest.` : null;

  const onPickService = (id: string) => {
    if (!id) return setQuery({ serviceId: null, view: view === 'stage' ? 'flow' : view });
    setQuery({ serviceId: id, view: view === 'flow' ? 'stage' : view });
  };

  const openVisit = (v: AnyFixMe) => setSelected(v);
  const today = new Date().toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

  const outlook = useLineOutlook(locId).filter((l) => l.warning);

  return (
    <AdminLayout pageTitle="Service Desk" noPadding={true}>
      <Head>
        <title>Service Desk | Qmova</title>
      </Head>

      <div className="flex h-full min-h-0 w-full flex-1 overflow-hidden bg-canvas">
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="sr-only">Service desk</h1>
          {/* Control bar */}
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-card px-3 py-2.5">
            <div className="relative min-w-0 flex-1 basis-40 sm:max-w-64">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-on-surface-variant" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`Search ${industry.visitorLabelPlural.toLowerCase()}`}
                aria-label="Search"
                className="h-9 pl-8 text-base sm:text-sm"
              />
            </div>
            {departments.length > 0 && (
              <select
                value={department || ''}
                onChange={(e) =>
                  setQuery({ department: e.target.value || null, serviceId: null, view: view === 'stage' ? 'flow' : view })
                }
                aria-label="Filter by department"
                className="h-9 max-w-44 cursor-pointer rounded-lg border border-input bg-surface-container-lowest px-2 text-base text-on-surface sm:text-sm"
              >
                <option value="">All departments</option>
                {departments.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            )}
            <select
              value={serviceFilter || ''}
              onChange={(e) => onPickService(e.target.value)}
              aria-label="Filter by service"
              className="h-9 max-w-44 cursor-pointer rounded-lg border border-input bg-surface-container-lowest px-2 text-base text-on-surface sm:text-sm"
            >
              <option value="">All services</option>
              {departmentServices.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <div role="group" aria-label="View" className="flex rounded-lg border border-border p-0.5">
              <ViewButton active={effectiveView !== 'list'} onClick={() => setQuery({ view: stageAvailable ? 'stage' : 'flow', col: null })}>
                <Columns3 className="size-4" /> Board
              </ViewButton>
              <ViewButton active={effectiveView === 'list'} onClick={() => setQuery({ view: 'list', col: null })}>
                <List className="size-4" /> List
              </ViewButton>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setSearch('');
                setQuery({ department: null, serviceId: null, col: null, view: null });
              }}
              title="Show everyone today"
            >
              Today · {today}
            </Button>
            <div className="ml-auto flex flex-wrap items-center gap-2">
              {scopedQueues.length > 0 && (
                <button
                  type="button"
                  onClick={() => (walkInsOpen ? setConfirmPause(true) : toggleWalkIns.mutate())}
                  disabled={toggleWalkIns.isPending}
                  aria-pressed={!walkInsOpen}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full border border-border px-3 text-xs font-semibold text-on-surface hover:bg-surface-container disabled:opacity-60"
                  title={walkInsOpen ? 'Pause walk-ins' : 'Open walk-ins'}
                >
                  <span className={cn('size-2 rounded-full', walkInsOpen ? 'bg-success' : 'bg-warning')} />
                  {walkInsOpen ? 'Walk-ins open · Pause' : 'Walk-ins paused · Open'}
                </button>
              )}
              {callQueues.length > 0 && (
                <CallNextButton queues={callQueues} pending={callNext.isPending} onCall={(id) => callNext.mutate(id)} />
              )}
              <Button variant="outline" size="sm" onClick={() => setIsScannerOpen(true)}>
                <ScanLine className="size-4" /> Scan QR
              </Button>
              <Button size="sm" onClick={addWalkIn}>
                <Plus className="size-4" /> Walk-In
              </Button>
            </div>
          </div>

          <SampleCustomersBar />
          {!isLoading && isEmptyDay && <TrySampleCustomers />}

          {/* Lines that are full, or run past closing time */}
          {outlook.length > 0 && (
            <ul
              aria-label="Long lines"
              className="shrink-0 space-y-1 border-b border-warning/30 bg-warning-soft px-3 py-2 text-sm text-on-surface"
            >
              {outlook.map((l) => (
                <li key={l.queueId}>
                  <span className="font-semibold text-warning">{l.name}:</span> {l.warning}{' '}
                  {l.stopped
                    ? 'New customers can only be added by your team.'
                    : 'Customers can still join. Pause walk-ins to stop that.'}
                </li>
              ))}
            </ul>
          )}

          {/* Booking requests: only when there are some */}
          {approvals.length > 0 && (
            <div className="shrink-0 border-b border-warning/30 bg-warning-soft px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-warning">
                  {approvals.length} booking request{approvals.length === 1 ? '' : 's'} to approve
                </span>
                <Button size="xs" variant="ghost" onClick={() => setShowApprovals((s) => !s)}>
                  {showApprovals ? 'Hide' : 'Review'}
                </Button>
              </div>
              {showApprovals && (
                <ul className="mt-2 flex flex-col gap-1.5">
                  {approvals.map((a) => (
                    <li key={a.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-card px-3 py-2">
                      <span className="min-w-0 flex-1 truncate">
                        <strong className="text-on-surface">{a.customer?.name || 'Customer'}</strong>
                        <span className="text-on-surface-variant">
                          {' '}
                          · {a.service?.name || 'Service'} ·{' '}
                          {new Date(a.scheduledStart).toLocaleString([], {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                            timeZone: locationZone(allowedLocations, a.locationId),
                          })}
                        </span>
                      </span>
                      <Button size="xs" variant="outline" onClick={() => decide.mutate({ id: a.id, approve: false })}>
                        Decline
                      </Button>
                      <Button size="xs" onClick={() => decide.mutate({ id: a.id, approve: true })}>
                        Approve
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {stageAvailable && effectiveView !== 'list' && (
            <div className="flex shrink-0 items-center gap-2 px-3 pt-2 text-xs text-on-surface-variant">
              Columns:
              <ViewButton active={effectiveView === 'stage'} onClick={() => setQuery({ view: 'stage' })}>
                By stage
              </ViewButton>
              <ViewButton active={effectiveView === 'flow'} onClick={() => setQuery({ view: 'flow' })}>
                By status
              </ViewButton>
            </div>
          )}
          {effectiveView === 'list' && listColumn && (
            <div className="flex shrink-0 items-center gap-2 px-3 pt-2">
              <Badge tone="info" size="sm">
                {FLOW_COLUMNS.find((c) => c.id === listColumn)?.label || 'Filtered'}
              </Badge>
              <Button size="xs" variant="ghost" onClick={() => setQuery({ col: null })}>
                <X className="size-3.5" /> Show everyone
              </Button>
            </div>
          )}

          {/* Board */}
          {isLoading ? (
            <div className="flex flex-1 gap-3 overflow-hidden p-3">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-64 w-72 shrink-0 rounded-xl md:flex-1" />
              ))}
            </div>
          ) : boardUnavailable ? (
            <LoadProblem what="the queue" onRetry={() => void refetchBoard()} retrying={isFetching} className="flex flex-1 items-center justify-center" />
          ) : effectiveView === 'list' ? (
            <ListView
              items={listItems}
              controller={controller}
              onOpen={openVisit}
              selectedId={selected?.id}
              note={listNote}
            />
          ) : (
            <BoardColumns
              columns={effectiveView === 'stage' ? stageColumns : flowColumns}
              controller={controller}
              onOpen={openVisit}
              selectedId={selected?.id}
              onHeaderClick={(col) =>
                setQuery({ view: 'list', col: effectiveView === 'flow' ? col : null })
              }
            />
          )}
        </div>

        {selected && (
          <VisitSheet
            key={selected.id}
            layout={isDesktop ? 'pane' : 'sheet'}
            visit={selected}
            controller={controller}
            onClose={() => setSelected(null)}
          />
        )}
      </div>

      <CreateVisitModal
        key={`${walkIn?.name ?? ''}|${walkIn?.phone ?? ''}`}
        isOpen={Boolean(walkIn)}
        onClose={() => setWalkIn(null)}
        initialMode={walkIn?.mode ?? 'walkin'}
        initialName={walkIn?.name}
        initialPhone={walkIn?.phone}
        defaultLocationId={locId ?? undefined}
      />
      <ConfirmModal
        isOpen={confirmPause}
        onClose={() => setConfirmPause(false)}
        onConfirm={() => {
          setConfirmPause(false);
          toggleWalkIns.mutate();
        }}
        title="Pause walk-ins?"
        description="New walk-ins cannot join until you open them again. People already waiting stay in line."
        confirmText="Pause walk-ins"
        variant="warning"
      />
      <ScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScanSuccess={async (data) => {
          setIsScannerOpen(false);
          const found = items.find((v) => v.id === data.tokenId);
          if (!found) {
            setSelected({
              id: data.tokenId || 'UNKNOWN',
              customer: { name: data.customerName, phone: data.phone },
              service: { name: data.queueName || data.serviceBooked },
              source: data.isAppointment ? 'APPOINTMENT' : 'WALK_IN',
              currentState: data.status,
              ticketNumber: data.tokenId ? `#TKT-${data.tokenId.substring(0, 4)}` : '',
            });
            return;
          }
          setSelected(found);
          if (!['WAITING', 'CHECKED_IN', 'SCHEDULED'].includes(found.currentState)) return;
          if (found.isToken) return controller.start(found);
          try {
            await controller.startNow(found);
            controller.dismissStart();
            toast.success(`QR verified. Service started for ${found.customer?.name || 'the customer'}.`);
          } catch {
            /* the start mutation already showed the error */
          }
        }}
      />

      {/* Confirmation dialogs for every visit action: start, complete, stage, payment, cancel, no-show */}
      {controller.dialogs}
    </AdminLayout>
  );
}

function ViewButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition-colors',
        active ? 'bg-primary/10 text-info' : 'text-on-surface-variant hover:bg-surface-container',
      )}
    >
      {children}
    </button>
  );
}

/** Calls the next person: straight away with one line, or pick the line when there are several. */
function CallNextButton({
  queues,
  pending,
  onCall,
}: {
  queues: AnyFixMe[];
  pending: boolean;
  onCall: (queueId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  if (queues.length === 1) {
    return (
      <Button variant="call" size="sm" loading={pending} onClick={() => onCall(queues[0].id)}>
        <Megaphone className="size-4" /> Call next
      </Button>
    );
  }
  return (
    <div className="relative">
      <Button
        variant="call"
        size="sm"
        loading={pending}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Megaphone className="size-4" /> Call next
      </Button>
      {open && (
        <div role="menu" className="absolute right-0 top-full z-30 mt-1 w-56 rounded-xl border border-border bg-popover p-1 shadow-lg">
          {queues.map((q) => (
            <button
              key={q.id}
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onCall(q.id);
              }}
              className="flex min-h-11 w-full cursor-pointer items-center rounded-lg px-3 text-left text-sm text-on-surface hover:bg-surface-container"
            >
              <span className="truncate">{q.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
