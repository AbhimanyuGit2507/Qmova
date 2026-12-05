import { Button } from "@/components/ui";
import { getTenantUrl, slugify } from "../../lib/utils";
import React, { useState, useEffect, useRef } from "react";
import Head from "next/head";
import AdminLayout from "../../components/AdminLayout";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { AnimatePresence } from "framer-motion";
import { fetchApi } from "../../lib/api";
import { CreateVisitModal } from "../../components/modals/CreateVisitModal";
import { ScannerModal } from "../../components/modals/ScannerModal";
import {
  MonitorPlay,
  ScanLine,
  CheckCircle2,
  AlertTriangle,
  ChevronDown,
  X,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";
import { useLocation } from "../../components/LocationContext";
import { useIndustry } from "../../hooks/useIndustry";
import { useAuth } from "../../components/AuthContext";
import { useSocket } from "../../components/SocketProvider";
import { useUI } from "../../components/UIContext";
import {
  VisitSheet,
  VisitRow,
  useVisitActions,
  getStepProgression,
  getVisitTimeEstimates,
  formatDuration,
} from "../../components/visit-sheet";
import { useMediaQuery } from "../../components/visit-sheet/useMediaQuery";
import { useNow } from "../../components/visit-sheet/useNow";

// Kept for existing importers; the logic now lives with the shared visit sheet.
export {
  getVisitPendingPayment,
  type PendingPaymentInfo,
} from "../../components/visit-sheet/helpers";

export default function ServiceDeskToday() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { activeLocationId } = useLocation();
  const industry = useIndustry();
  const { isSidebarCollapsed, setSidebarCollapsed } = useUI();
  const autoCollapsedByDetailsRef = useRef(false);
  const isSidebarCollapsedRef = useRef(isSidebarCollapsed);
  const [selectedVisit, setSelectedVisit] = useState<AnyFixMe | null>(null);

  useEffect(() => {
    isSidebarCollapsedRef.current = isSidebarCollapsed;
  }, [isSidebarCollapsed]);

  // Automatically collapse the left main navigation sidebar when the right details sidebar opens to maximize space smoothly.
  // When the details sidebar is closed, restore the left sidebar state if it was automatically collapsed.
  useEffect(() => {
    if (selectedVisit) {
      if (!isSidebarCollapsedRef.current) {
        autoCollapsedByDetailsRef.current = true;
        setSidebarCollapsed(true, { persist: false });
      }
    } else {
      if (autoCollapsedByDetailsRef.current) {
        autoCollapsedByDetailsRef.current = false;
        setSidebarCollapsed(false, { persist: false });
      }
    }
  }, [selectedVisit, setSidebarCollapsed]);

  // Clean up on unmount if user navigates away while details panel was open
  useEffect(() => {
    return () => {
      if (autoCollapsedByDetailsRef.current) {
        setSidebarCollapsed(false, { persist: false });
      }
    };
  }, [setSidebarCollapsed]);
  // At md and up the visit details dock to the right; below that they open as a sheet.
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const [isVisitModalOpen, setIsVisitModalOpen] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<"pool" | "pipeline">("pool");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedQueueId, setSelectedQueueId] = useState<"all" | string>("all");
  // Re-render every second so the live service timers on the cards keep ticking.
  const now = useNow(1000);

  const { socket } = useSocket();

  // One controller for the whole page: row buttons and the visit sheet share
  // the same actions and the same confirmation dialogs.
  const controller = useVisitActions({
    onVisitClosed: (id) =>
      setSelectedVisit((prev: AnyFixMe) => (prev?.id === id ? null : prev)),
    onOpenScanner: () => setIsScannerOpen(true),
  });

  const locParam =
    activeLocationId && activeLocationId !== "all"
      ? `&locationId=${activeLocationId}`
      : "";
  const locParamPrefix =
    activeLocationId && activeLocationId !== "all"
      ? `?locationId=${activeLocationId}`
      : "";

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const { data: visits = [], isLoading } = useQuery({
    queryKey: ["visits", "today", activeLocationId, tz],
    queryFn: () =>
      fetchApi(`/visits?scope=today${locParam}&tz=${encodeURIComponent(tz)}`)
        .then((res: AnyFixMe) => res.data || res)
        .catch(() => []),
  });

  // Keep selectedVisit synced with fresh data from visits query
  useEffect(() => {
    if (!selectedVisit?.id) return;
    const fresh = (visits || []).find(
      (v: AnyFixMe) => v.id === selectedVisit.id,
    );
    if (fresh) {
      setSelectedVisit(fresh);
    }
  }, [visits]);

  const { data: tenant } = useQuery({
    queryKey: ["tenant", "me"],
    queryFn: () => fetchApi("/tenant/me").catch(() => null),
  });

  const [queueFilter, setQueueFilter] = useState<
    "all" | "walkin" | "appointment" | "completed"
  >("all");
  const [showCompletedSection, setShowCompletedSection] = useState(true);

  useEffect(() => {
    // Always start on "all": a business set to one mode can still receive
    // the other kind of visit (e.g. a QUEUE_ONLY tenant whose services are
    // bookable), and hiding them by default made real bookings invisible.
    // Staff can still narrow the list with the filter.
    setQueueFilter("all");
  }, [tenant?.operatingMode]);

  useEffect(() => {
    if (!tenant || tenant.whatsappConnected) return;

    const initialTimer = setTimeout(() => {
      const toastEvent = new CustomEvent("admin-toast", {
        detail: {
          message:
            "WhatsApp is not connected. Automated messages to customers are disabled.",
          type: "error",
        },
      });
      window.dispatchEvent(toastEvent);
    }, 10000);

    const interval = setInterval(() => {
      const toastEvent = new CustomEvent("admin-toast", {
        detail: {
          message:
            "Reminder: WhatsApp is disconnected. Reconnect in Settings > Integrations.",
          type: "error",
        },
      });
      window.dispatchEvent(toastEvent);
    }, 180000);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(interval);
    };
  }, [tenant]);

  const { data: queues = [] } = useQuery({
    queryKey: ["queues", activeLocationId],
    queryFn: () => fetchApi(`/queue${locParamPrefix}`).catch(() => []),
  });

  const { data: pendingAppointments = [] } = useQuery({
    queryKey: ["appointments", "pending", activeLocationId],
    queryFn: () =>
      fetchApi(`/appointments?status=PENDING_APPROVAL${locParam}`).catch(
        () => [],
      ),
  });

  // Connect to Socket.io for real-time updates
  useEffect(() => {
    if (!socket || !tenant?.id) return;

    socket.emit("joinTenantRoom", tenant.id);

    const handleVisitEvent = () => {
      queryClient.invalidateQueries({ queryKey: ["visit-detail"] });
      queryClient.invalidateQueries({
        queryKey: ["visits", "today", activeLocationId],
      });
      queryClient.invalidateQueries({ queryKey: ["queues", activeLocationId] });
      queryClient.invalidateQueries({
        queryKey: ["appointments", "pending", activeLocationId],
      });
    };

    const events = [
      "VISIT_CREATED",
      "VISIT_CALLED",
      "VISIT_COMPLETED",
      "VISIT_CHECKED_IN",
      "VISIT_MISSED",
      "VISIT_CANCELLED",
      "APPOINTMENT_CREATED",
      "queue_status_changed",
      "QUEUE_EMERGENCY_PAUSED",
      "visit_updated",
      "visit_step_activated",
      "visit_step_completed",
      "VISIT_UPDATED",
      "visit_created",
      "visit_called",
      "visit_completed",
      "visit_checked_in",
      "visit_missed",
      "visit_cancelled",
    ];

    events.forEach((ev) => socket.on(ev, handleVisitEvent));

    return () => {
      events.forEach((ev) => socket.off(ev, handleVisitEvent));
    };
  }, [socket, tenant?.id, queryClient, activeLocationId]);

  const pauseEmergencyMutation = useMutation({
    mutationFn: (queueId: string) =>
      fetchApi(`/queue/${queueId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "PAUSED_FOR_EMERGENCY" }),
      }),
    onSuccess: () => {
      toast.warning(
        "Queue paused for emergency. All waiting customers will be notified.",
      );
      queryClient.invalidateQueries({ queryKey: ["queues"] });
    },
    onError: () => toast.error("Failed to pause queue"),
  });

  const filteredQueues = React.useMemo(() => {
    let q = queues || [];
    if (user && user.role === "MANAGER") {
      if (user.allowedServiceIds && user.allowedServiceIds.length > 0) {
        q = q.filter((queue: AnyFixMe) => {
          if (queue.services && queue.services.length > 0) {
            return queue.services.some((svc: AnyFixMe) =>
              user.allowedServiceIds!.includes(svc.id),
            );
          }
          return false;
        });
      }
    }
    return q;
  }, [queues, user]);
  const filteredVisits = React.useMemo(() => {
    let v = visits || [];
    if (user && user.role === "MANAGER") {
      if (user.allowedServiceIds && user.allowedServiceIds.length > 0) {
        v = v.filter((visit: AnyFixMe) =>
          user.allowedServiceIds!.includes(visit.serviceId),
        );
      }
    }

    // Defensive temporal check: in 'today' operational board, filter out any visit from previous days (>24h ago)
    const oneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    v = v.filter((visit: AnyFixMe) => {
      if (visit.scheduledTime) {
        const schedTime = new Date(visit.scheduledTime).getTime();
        if (schedTime < oneDayAgo) return false;
        return true;
      }
      const createdTime = new Date(visit.createdAt).getTime();
      const checkIn = visit.checkInTime ? new Date(visit.checkInTime).getTime() : 0;
      const serviceStart = visit.serviceStart ? new Date(visit.serviceStart).getTime() : 0;
      if (createdTime < oneDayAgo && checkIn < oneDayAgo && serviceStart < oneDayAgo) {
        return false;
      }
      return true;
    });

    return v;
  }, [visits, user]);


  const filteredAppointments = React.useMemo(() => {
    let a = pendingAppointments || [];
    if (user && user.role === "MANAGER") {
      if (user.allowedServiceIds && user.allowedServiceIds.length > 0) {
        a = a.filter((appt: AnyFixMe) =>
          user.allowedServiceIds!.includes(appt.serviceId),
        );
      }
    }
    return a;
  }, [pendingAppointments, user]);

  useEffect(() => {
    if (
      selectedVisit &&
      activeLocationId !== "all" &&
      selectedVisit.locationId !== activeLocationId
    ) {
      setSelectedVisit(null);
    }
  }, [activeLocationId, selectedVisit]);

  const queueTokens = filteredQueues.flatMap((q: AnyFixMe) =>
    (q.tokens || []).map((t: AnyFixMe) => ({
      ...t,
      isToken: true,
      customer: { name: t.customerName, phone: t.phone },
      waitingStart: t.joinedAt,
      service: q.services?.[0] || { name: q.name },
      location: q.location || { name: "Queue" },
      ticketNumber: `#TKT-${t.id.substring(0, 4)}`,
    })),
  );

  // ── UNIFIED DYNAMIC QUEUE POOL ─────────────────────────────────────────────
  // All waiting / checked-in / upcoming-scheduled visits in one list.
  // Sort key: appointments anchor to scheduledTime, walk-ins anchor to arrivalTime.
  // This naturally interleaves them: walk-ins fill the gaps between appointment slots.
  //
  // Visual sections:
  //  [ACTIVE NOW]  - WAITING / CHECKED_IN (have arrived)
  //  [UPCOMING]    - SCHEDULED (appointment confirmed but not yet arrived / checked in)

  const getEffectiveTime = (v: AnyFixMe): number => {
    const isAppt =
      v.source === "APPOINTMENT" || (v.scheduledTime && !v.waitingStart);
    if (isAppt && v.scheduledTime) {
      return new Date(v.scheduledTime).getTime();
    }
    // Walk-in: use waitingStart (when they joined the active queue)
    return new Date(v.waitingStart || v.createdAt).getTime();
  };

  // Active pool: people who have actually arrived (WAITING or CHECKED_IN)
  const arrivedVisits = filteredVisits.filter(
    (v: AnyFixMe) =>
      v.currentState === "WAITING" ||
      v.currentState === "CHECKED_IN",
  );

  // Upcoming pool: SCHEDULED appointments for today that haven't arrived yet
  const upcomingVisits = filteredVisits.filter(
    (v: AnyFixMe) => v.currentState === "SCHEDULED",
  );

  // Merge queue tokens into arrived pool
  const arrivedPool = [...arrivedVisits, ...queueTokens].sort(
    (a, b) => getEffectiveTime(a) - getEffectiveTime(b),
  );

  const upcomingPool = upcomingVisits.sort(
    (a: AnyFixMe, b: AnyFixMe) => getEffectiveTime(a) - getEffectiveTime(b),
  );

  const completedPool = React.useMemo(() => {
    const fromVisits = filteredVisits.filter(
      (v: AnyFixMe) => v.currentState === "COMPLETED",
    );
    const fromTokens = filteredQueues.flatMap((q: AnyFixMe) =>
      (q.tokens || [])
        .filter((t: AnyFixMe) => t.status === "COMPLETED")
        .map((t: AnyFixMe) => ({
          ...t,
          isToken: true,
          customer: { name: t.customerName, phone: t.phone },
          waitingStart: t.joinedAt,
          service: q.services?.[0] || { name: q.name },
          location: q.location || { name: "Queue" },
          ticketNumber: `#TKT-${t.id.substring(0, 4)}`,
          currentState: "COMPLETED",
        })),
    );
    return [...fromVisits, ...fromTokens].sort((a: AnyFixMe, b: AnyFixMe) => {
      const timeA = new Date(a.completedAt || a.updatedAt || a.createdAt).getTime();
      const timeB = new Date(b.completedAt || b.updatedAt || b.createdAt).getTime();
      return timeB - timeA;
    });
  }, [filteredVisits, filteredQueues]);

  const inServiceVisitsUnsorted = [
    ...filteredVisits.filter((v: AnyFixMe) => v.currentState === "IN_SERVICE"),
    ...filteredQueues.flatMap((q: AnyFixMe) =>
      (q.tokens || [])
        .filter((t: AnyFixMe) => t.status === "SERVING")
        .map((t: AnyFixMe) => ({
          ...t,
          isToken: true,
          customer: { name: t.customerName, phone: t.phone },
          waitingStart: t.joinedAt,
          service: q.services?.[0] || { name: q.name },
          location: q.location || { name: "Queue" },
          ticketNumber: `#TKT-${t.id.substring(0, 4)}`,
          currentState: "IN_SERVICE",
        })),
    ),
  ];
  const inServiceVisits = inServiceVisitsUnsorted;

  const handleApproveAppointment = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await fetchApi(`/appointments/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "SCHEDULED" }),
      });
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
    } catch (err) {
      console.error("Failed to approve appointment", err);
    }
  };

  const handleRejectAppointment = async (
    id: string,
    e: React.MouseEvent,
    reason: string = "Schedule conflict",
  ) => {
    e.stopPropagation();
    try {
      await fetchApi(`/appointments/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "REJECTED", notes: reason }),
      });
      queryClient.invalidateQueries({ queryKey: ["appointments"] });
    } catch (err) {
      console.error("Failed to reject appointment", err);
    }
  };

  const handleCallNextQueue = async (queueId: string) => {
    try {
      const result = await fetchApi(`/queue/${queueId}/announce-next`, {
        method: "POST",
      });
      if (result?.announced) {
        const isWaConnected = Boolean(
          result?.whatsappConnected ?? tenant?.whatsappConnected,
        );
        const custLabel = `${result.customerName || "Next customer"} (${result.displayId || ""})`;
        if (!isWaConnected) {
          toast.warning(
            `Announcing ${custLabel} on TV display. WhatsApp message not sent — WhatsApp not connected.`,
          );
        } else if (result?.hasCustomerPhone === false) {
          toast.info(
            `Announcing ${custLabel} on TV display. WhatsApp message not sent — no customer phone number on file.`,
          );
        } else {
          toast.success(
            `Announcing ${custLabel} — TV display & WhatsApp notified.`,
          );
        }
      } else {
        toast.info(result?.message || "No waiting customers in this queue.");
      }
      queryClient.invalidateQueries({ queryKey: ["visits"] });
    } catch (err) {
      console.error("Failed to announce next customer", err);
      toast.error(
        "Failed to announce. Ensure the queue has waiting customers.",
      );
    }
  };

  // Apply search + type filter + desk filter
  const applyFilters = (pool: AnyFixMe[]) =>
    pool.filter((v: AnyFixMe) => {
      const activeQ =
        selectedQueueId !== "all"
          ? filteredQueues.find((q: AnyFixMe) => q.id === selectedQueueId)
          : null;
      const matchesQueue =
        selectedQueueId === "all" ||
        v.queueId === selectedQueueId ||
        (activeQ?.services &&
          activeQ.services.some((s: AnyFixMe) => s.id === v.serviceId));
      const matchesSearch =
        !searchQuery ||
        v.customer?.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        v.ticketNumber?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        v.displayId?.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesType =
        queueFilter === "all" ||
        queueFilter === "completed" ||
        (queueFilter === "appointment" &&
          (v.source === "APPOINTMENT" || v.scheduledTime)) ||
        (queueFilter === "walkin" &&
          v.source !== "APPOINTMENT" &&
          !v.scheduledTime);
      return matchesQueue && matchesSearch && matchesType;
    });

  const displayArrived = applyFilters(arrivedPool);
  const displayUpcoming = applyFilters(upcomingPool);
  const displayCompleted = applyFilters(completedPool);
  const displayTimeline = [...displayArrived, ...displayUpcoming].sort(
    (a: AnyFixMe, b: AnyFixMe) => getEffectiveTime(a) - getEffectiveTime(b),
  );
  const totalPoolCount = arrivedPool.length + upcomingPool.length;

  // Determine active queue on the content area
  const activeQueueIdOnContent = (() => {
    if (selectedQueueId !== "all") return selectedQueueId;
    if (selectedVisit?.queueId) return selectedVisit.queueId;
    if (selectedVisit?.queue?.id) return selectedVisit.queue.id;
    if (displayTimeline.length > 0) {
      const firstQ = displayTimeline[0]?.queueId;
      if (
        firstQ &&
        displayTimeline.every((item: AnyFixMe) => item.queueId === firstQ)
      ) {
        return firstQ;
      }
    }
    return null;
  })();

  return (
    <AdminLayout pageTitle={industry.serviceDesk.pageTitle} noPadding={true}>
      <Head>
        <title>{industry.serviceDesk.pageTitle} | Qmova</title>
      </Head>

      <div className="w-full h-[calc(100dvh-64px)] max-h-[calc(100dvh-64px)] flex flex-col md:flex-row overflow-hidden bg-canvas dark:bg-dark-canvas">
        {/* Mobile Tab Switcher */}
        <div className="md:hidden flex items-center p-3 bg-card dark:bg-dark-card border-b border-border dark:border-dark-border gap-2 shrink-0 z-20 shadow-sm">
          <button
            onClick={() => setMobileTab("pool")}
            className={`flex-1 py-2.5 text-sm font-semibold rounded-xl transition-colors ${mobileTab === "pool" ? "bg-primary text-white shadow-md" : "text-on-surface-variant bg-surface-container hover:bg-surface-container-high dark:bg-dark-canvas dark:hover:bg-inverse-surface"}`}
          >
            {industry.serviceDesk.poolTitle} ({totalPoolCount})
          </button>
          <button
            onClick={() => setMobileTab("pipeline")}
            className={`flex-1 py-2.5 text-sm font-semibold rounded-xl transition-colors ${mobileTab === "pipeline" ? "bg-primary text-white shadow-md" : "text-on-surface-variant bg-surface-container hover:bg-surface-container-high dark:bg-dark-canvas dark:hover:bg-inverse-surface"}`}
          >
            Pipeline
          </button>
        </div>

        {/* Column 1: Pipeline */}
        <section
          className={`${mobileTab === "pipeline" ? "flex" : "hidden"} ${selectedVisit ? "md:hidden lg:flex" : "md:flex"} flex-col w-full md:w-64 lg:w-72 xl:w-80 shrink-0 bg-zinc-50/50 dark:bg-dark-card border-r border-border dark:border-dark-border p-3 md:p-3.5 min-h-0 h-full overflow-y-auto`}
        >
          <div className="flex items-center justify-between mb-3 shrink-0">
            <div className="flex items-center gap-2">
              <span className="material-symbols-outlined text-[19px] text-primary">
                {industry.industryIcon}
              </span>
              <h2 className="text-base font-bold text-on-surface dark:text-white tracking-tight">
                {industry.serviceDesk.pipelineTitle}
              </h2>
              <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-full bg-zinc-200/60 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                {filteredQueues.length}
              </span>
            </div>
          </div>

          {/* Pending Appointments Stack */}
          {filteredAppointments.length > 0 && (
            <div className="mb-6 relative z-10 space-y-3">
              <h3 className="font-label-caps text-label-caps text-outline uppercase tracking-wider">
                {industry.serviceDesk.pendingApprovalsLabel} ({filteredAppointments.length})
              </h3>
              <ul className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
                {filteredAppointments.map((apt: AnyFixMe) => (
                  <li
                    key={apt.id}
                    className="flex flex-col gap-2.5 rounded-xl border border-warning/40 bg-card p-3 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="truncate font-semibold text-on-surface dark:text-white">
                          {apt.customer?.name}
                        </h4>
                        <p className="truncate text-sm text-outline">{apt.service?.name}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold tabular-nums text-on-surface dark:text-white">
                          {new Date(apt.scheduledStart).toLocaleDateString()}
                        </p>
                        <p className="text-xs tabular-nums text-outline">
                          {new Date(apt.scheduledStart).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2 border-t border-border pt-2 dark:border-dark-border">
                      <Button
                        size="sm"
                        className="flex-1"
                        onClick={(e) => handleApproveAppointment(apt.id, e)}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive-soft"
                        className="flex-1"
                        onClick={(e) => handleRejectAppointment(apt.id, e)}
                      >
                        Reject
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Active Services (Clients currently being served) - Prominently positioned above queues */}
          <div className="mb-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                {inServiceVisits.length > 0 && (
                  <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                )}
                <h3 className="font-label-caps text-label-caps text-on-surface dark:text-zinc-200 uppercase tracking-wider font-bold">
                  Currently Serving ({inServiceVisits.length})
                </h3>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              {inServiceVisits.map((v: AnyFixMe) => {
                const stepProg = getStepProgression(v);
                const serviceStartTs = v.serviceStart
                  ? new Date(v.serviceStart).getTime()
                  : v.servedAt
                    ? new Date(v.servedAt).getTime()
                    : v.updatedAt
                      ? new Date(v.updatedAt).getTime()
                      : v.waitingStart
                        ? new Date(v.waitingStart).getTime()
                        : v.createdAt
                          ? new Date(v.createdAt).getTime()
                          : now;
                const nowMs = now;
                const totalSvcSecs = Math.max(
                  0,
                  Math.floor((nowMs - serviceStartTs) / 1000),
                );
                const stepStartTs = stepProg.current?.activatedAt
                  ? new Date(stepProg.current.activatedAt).getTime()
                  : serviceStartTs;
                const stageSecs = Math.max(
                  0,
                  Math.floor((nowMs - stepStartTs) / 1000),
                );
                const stepEstMins =
                  stepProg.current?.templateStep?.expectedDuration ||
                  stepProg.current?.expectedDuration ||
                  null;
                const stepOverdue = stepEstMins && stageSecs > stepEstMins * 60;

                const totalStepsCount = Math.max(1, stepProg.totalSteps || 1);
                const currentStageNum = stepProg.isCompleted
                  ? totalStepsCount
                  : Math.min(stepProg.activeIndex + 1, totalStepsCount);
                const percentComplete = stepProg.isCompleted
                  ? 100
                  : Math.round(((stepProg.activeIndex) / totalStepsCount) * 100);

                return (
                  <div
                    key={v.id}
                    data-testid={`visit-card-${v.id}`}
                    onClick={() => setSelectedVisit(v)}
                    className={`p-2.5 rounded-lg border cursor-pointer hover:border-primary transition-colors ${
                      stepOverdue
                        ? "bg-rose-50 dark:bg-rose-950/20 border-rose-300 dark:border-rose-800"
                        : "bg-surface-container dark:bg-inverse-surface border-border dark:border-dark-border"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <div
                          className={`w-2 h-2 rounded-full shrink-0 ${stepOverdue ? "bg-rose-500" : "bg-emerald-500"}`}
                        />
                        <p className="text-xs font-semibold text-on-surface dark:text-white truncate">
                          {v.customer?.name || industry.terminology.walkIn}
                        </p>
                        <span className="text-[10px] text-outline font-mono shrink-0">
                          {v.displayId ||
                            v.ticketNumber ||
                            `#TKT-${v.id.substring(0, 4)}`}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-mono font-bold shrink-0 ${
                          totalSvcSecs > 3600
                            ? "text-rose-600"
                            : totalSvcSecs > 1800
                              ? "text-amber-600"
                              : "text-emerald-600"
                        }`}
                      >
                        ⏱ {formatDuration(totalSvcSecs)}
                      </span>
                    </div>

                    {stepProg.current && (
                      <div className="flex items-center justify-between gap-1 mb-1.5">
                        <div className="flex items-center gap-1 min-w-0 flex-1">
                          <span
                            className={`text-[9px] uppercase tracking-wider font-bold px-1.5 py-0.5 rounded border truncate ${
                              stepOverdue
                                ? "bg-rose-500/10 border-rose-400/40 text-rose-700 dark:text-rose-400"
                                : "bg-primary/10 border-primary/30 text-primary"
                            }`}
                          >
                            {stepProg.current.name ||
                              stepProg.current.label ||
                              "Stage"}
                          </span>
                          {stepOverdue && (
                            <span className="text-[9px] text-rose-600 dark:text-rose-400 font-bold shrink-0">
                              OVERDUE
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[10px] font-mono shrink-0 ${
                            stepOverdue
                              ? "text-rose-600 font-bold"
                              : "text-outline"
                          }`}
                        >
                          {formatDuration(stageSecs)}
                          {stepEstMins ? `/${stepEstMins}m` : ""}
                        </span>
                      </div>
                    )}

                    <div className="flex flex-col gap-1 pt-1 mt-1 border-t border-border/50 dark:border-dark-border/50">
                      <div className="flex items-center justify-between text-[10px] text-outline">
                        <span className="font-medium truncate">
                          {stepProg.next
                            ? `Stage ${currentStageNum}/${totalStepsCount}: Next → ${stepProg.next.name || stepProg.next.label || "Next Stage"}`
                            : `Stage ${currentStageNum}/${totalStepsCount}`}
                        </span>
                        <span className="font-mono font-bold text-on-surface dark:text-white shrink-0 ml-1">
                          {percentComplete}%
                        </span>
                      </div>
                      <div className="w-full bg-border/60 dark:bg-dark-border/60 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-primary h-full rounded-full transition-all duration-300"
                          style={{ width: `${percentComplete}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
              {inServiceVisits.length === 0 && (
                <p className="text-body-sm text-outline italic py-0.5">
                  No active services right now.
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center justify-between mb-2">
            <h3 className="font-label-caps text-label-caps text-outline uppercase tracking-wider">
              Active Queues ({filteredQueues.length})
            </h3>
          </div>

          <div className="space-y-2 mb-4">
            {filteredQueues.length > 0 ? (
              filteredQueues.map((q: AnyFixMe) => {
                const loc = tenant?.locations?.find(
                  (l: AnyFixMe) => l.id === q.locationId,
                );
                const isEmergencyPaused = q.status === "PAUSED_FOR_EMERGENCY";
                const isPaused = q.status === "PAUSED" || isEmergencyPaused;
                const isDirectlySelected = selectedQueueId === q.id;
                const isVisitQueue = Boolean(
                  selectedVisit &&
                  (selectedVisit.queueId === q.id ||
                    selectedVisit.queue?.id === q.id ||
                    (q.services &&
                      q.services.some(
                        (s: AnyFixMe) => s.id === selectedVisit.serviceId,
                      ))),
                );
                const isQueueActive =
                  q.id === activeQueueIdOnContent ||
                  isDirectlySelected ||
                  isVisitQueue;
                const waitingInQueueCount = arrivedPool.filter(
                  (v: AnyFixMe) =>
                    v.queueId === q.id ||
                    (q.services &&
                      q.services.some((s: AnyFixMe) => s.id === v.serviceId)),
                ).length;
                const hasWaiting = waitingInQueueCount > 0;

                return (
                  <div
                    key={q.id}
                    onClick={() =>
                      setSelectedQueueId(isDirectlySelected ? "all" : q.id)
                    }
                    className={`group relative p-2.5 rounded-xl border transition-all duration-150 cursor-pointer select-none overflow-hidden
                ${
                  isEmergencyPaused
                    ? "border-red-400/60 bg-red-50/50 dark:bg-red-950/20 shadow-xs"
                    : isQueueActive
                      ? "border-primary ring-2 ring-primary/40 bg-primary/10 dark:bg-primary/20 shadow-md pl-3.5"
                      : "bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-xs"
                }
              `}
                  >
                    {/* Active indicator accent bar */}
                    {isQueueActive && (
                      <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-primary shadow-xs" />
                    )}
                    <div className="flex flex-col gap-1.5 min-w-0">
                      {/* Top Line: Desk Name + Location & Status Chips */}
                      <div className="flex items-start justify-between gap-1.5 min-w-0">
                        <div className="flex flex-col gap-0.5 min-w-0 flex-1">
                          <span
                            className={`text-[13px] leading-snug break-words whitespace-normal transition-colors line-clamp-2 ${isQueueActive ? "font-bold text-primary dark:text-sky-400" : "font-semibold text-zinc-900 dark:text-zinc-100"}`}
                            title={q.name}
                          >
                            {q.name}
                          </span>
                          {activeLocationId === "all" && loc && (
                            <span
                              className="text-[9px] px-1.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500 font-medium truncate max-w-fit mt-0.5"
                              title={loc.name}
                            >
                              {loc.name}
                            </span>
                          )}
                        </div>

                        {isEmergencyPaused && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-red-100 dark:bg-red-900/50 text-red-600 font-bold shrink-0 whitespace-nowrap mt-0.5">
                            PAUSED
                          </span>
                        )}
                        {isPaused && !isEmergencyPaused && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/30 text-amber-700 font-bold shrink-0 whitespace-nowrap mt-0.5">
                            PAUSED
                          </span>
                        )}
                        {!isPaused && isQueueActive && (
                          <span
                            data-testid="active-queue-badge"
                            className="text-[9px] px-2 py-0.5 rounded-md bg-primary text-white font-bold shrink-0 whitespace-nowrap shadow-xs flex items-center gap-1 mt-0.5"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                            ACTIVE
                          </span>
                        )}
                      </div>

                      {/* Bottom Line: Live Queue Counter + Refined Micro-Actions */}
                      <div className="flex items-center justify-between gap-1.5 pt-0.5 min-w-0">
                        <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 shrink-0">
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${hasWaiting ? "bg-emerald-500 ring-2 ring-emerald-500/20" : "bg-zinc-300 dark:bg-zinc-600"}`}
                          />
                          <span className="text-[11px] whitespace-nowrap">
                            <strong className="font-semibold text-zinc-900 dark:text-zinc-100 font-data-mono">
                              {waitingInQueueCount}
                            </strong>{" "}
                            waiting
                          </span>
                        </div>

                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {/* Emergency Pause button - subtle secondary action */}
                          {industry.uiFlags.showEmergencyPause && !isPaused && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                toast("Pause for emergency?", {
                                  description: `All waiting customers in ${q.name} will be notified.`,
                                  action: {
                                    label: "Pause",
                                    onClick: () =>
                                      pauseEmergencyMutation.mutate(q.id),
                                  },
                                  cancel: {
                                    label: "Cancel",
                                    onClick: () => {},
                                  },
                                  duration: 10000,
                                });
                              }}
                              title="Emergency Pause"
                              className="px-1.5 py-1 text-zinc-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-md transition-colors flex items-center gap-1 text-[11px] font-medium shrink-0"
                            >
                              <AlertTriangle className="w-3 h-3 text-zinc-400 hover:text-red-500 transition-colors shrink-0" />
                              <span className="hidden min-[400px]:inline xl:inline">
                                Pause
                              </span>
                            </button>
                          )}

                          {!isPaused && (
                            <button
                              disabled={waitingInQueueCount === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (waitingInQueueCount === 0) return;
                                handleCallNextQueue(q.id);
                              }}
                              title={waitingInQueueCount === 0 ? "No customers waiting in this queue" : "Call next in queue"}
                              className={`px-2 py-1 rounded-md text-xs font-semibold transition-all shadow-xs flex items-center gap-1 shrink-0 ${
                                waitingInQueueCount === 0
                                  ? "bg-zinc-100 dark:bg-zinc-800 text-zinc-400 dark:text-zinc-500 cursor-not-allowed opacity-40"
                                  : "bg-primary hover:bg-primary/90 active:scale-[0.98] text-white cursor-pointer"
                              }`}
                            >
                              <span className="material-symbols-outlined text-[14px] shrink-0">
                                campaign
                              </span>
                              <span className="text-[11px] font-medium leading-tight whitespace-nowrap">
                                Call Next
                              </span>
                            </button>
                          )}

                          {isPaused && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                fetchApi(`/queue/${q.id}/status`, {
                                  method: "PATCH",
                                  body: JSON.stringify({ status: "ACTIVE" }),
                                }).then(() =>
                                  queryClient.invalidateQueries({
                                    queryKey: ["queues"],
                                  }),
                                );
                              }}
                              title="Resume queue"
                              className="bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] text-white px-2 py-1 rounded-md text-xs font-semibold transition-all shadow-xs flex items-center gap-1 shrink-0"
                            >
                              <span className="material-symbols-outlined text-[14px] shrink-0">
                                play_arrow
                              </span>
                              <span className="text-[11px] font-medium leading-tight whitespace-nowrap">
                                Resume
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-body-sm text-outline italic">
                No active queues.
              </p>
            )}
          </div>
        </section>

        {/* Column 2: Pool */}
        <section
          className={`${mobileTab === "pool" ? "flex" : "hidden"} md:flex flex-1 min-w-0 bg-canvas dark:bg-dark-canvas p-4 md:p-6 flex-col min-h-0 h-full overflow-hidden transition-all duration-300`}
        >
          <div className="flex flex-wrap xl:flex-nowrap items-start xl:items-center justify-between gap-4 mb-3 shrink-0">
            <div className="flex flex-col w-full xl:w-auto">
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="font-headline-sm text-headline-sm text-on-surface dark:text-white">
                  {industry.serviceDesk.poolTitle}
                </h2>
                <span className="bg-primary/10 text-primary dark:bg-primary-fixed-dim/20 dark:text-primary-fixed-dim px-2.5 py-0.5 rounded-full font-data-mono text-body-sm font-semibold">
                  {totalPoolCount}
                </span>
                {activeQueueIdOnContent &&
                  (() => {
                    const activeQ = filteredQueues.find(
                      (q: AnyFixMe) => q.id === activeQueueIdOnContent,
                    );
                    if (!activeQ) return null;
                    return (
                      <div className="flex items-center gap-1.5 px-2.5 py-0.5 bg-primary/10 border border-primary/30 rounded-lg text-xs font-semibold text-primary">
                        <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                        <span className="truncate max-w-[200px]">
                          Queue: {activeQ.name}
                        </span>
                        {selectedQueueId !== "all" && (
                          <button
                            onClick={() => setSelectedQueueId("all")}
                            className="hover:text-primary-focus ml-0.5 p-0.5 rounded hover:bg-primary/20 transition-colors cursor-pointer"
                            title="Show all queues"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })()}
              </div>
              <p className="text-xs text-outline mt-1">
                Appointments are pinned to their time slot. Walk-ins fill gaps
                between them — one unified queue.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full xl:w-auto mt-4 xl:mt-0">
              <div className="relative flex-1 min-w-[150px]">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline dark:text-zinc-400 text-[18px]">
                  search
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${industry.terminology.customers.toLowerCase()}...`}
                  className="w-full pl-9 pr-4 py-1.5 bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-lg text-body-sm text-foreground dark:text-zinc-100 placeholder:text-outline dark:placeholder:text-zinc-500 focus:border-primary focus:ring-1 focus:ring-primary outline-none"
                />
              </div>
              <button
                onClick={() => setIsScannerOpen(true)}
                className="bg-card hover:bg-zinc-100 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-foreground dark:text-zinc-200 px-3 py-1.5 rounded-lg text-body-sm font-semibold transition-colors flex items-center gap-1.5 border border-border dark:border-zinc-700 cursor-pointer shadow-xs"
              >
                <ScanLine className="w-[18px] h-[18px] text-zinc-500 dark:text-zinc-400" /> Scan QR
              </button>
              <button
                onClick={() => setIsVisitModalOpen(true)}
                className="bg-primary hover:bg-primary-container text-on-primary px-3 py-1.5 rounded-lg text-body-sm font-semibold transition-colors flex items-center gap-1 cursor-pointer shadow-xs"
              >
                <span className="material-symbols-outlined text-[18px]">
                  add
                </span>{" "}
                Add {industry.terminology.customer}
              </button>
            </div>
          </div>

          {/* Category Filter Buttons: All, Walk-ins, Appointments */}
          <div className="flex items-center gap-2 mb-3.5 overflow-x-auto no-scrollbar shrink-0 py-0.5">
            {(["all", "walkin", "appointment", "completed"] as const).map((f) => {
              const label =
                f === "all"
                  ? "All"
                  : f === "walkin"
                    ? "Walk-ins"
                    : f === "appointment"
                      ? "Appointments"
                      : "Completed";
              const count =
                f === "all"
                  ? totalPoolCount
                  : f === "walkin"
                    ? arrivedPool.filter(
                        (v: AnyFixMe) =>
                          v.source !== "APPOINTMENT" && !v.scheduledTime,
                      ).length
                    : f === "appointment"
                      ? arrivedPool.filter(
                          (v: AnyFixMe) =>
                            v.source === "APPOINTMENT" || v.scheduledTime,
                        ).length + upcomingPool.length
                      : displayCompleted.length;
              const isActive = queueFilter === f;

              return (
                <button
                  key={f}
                  type="button"
                  data-testid={`category-filter-${f}`}
                  onClick={() => setQueueFilter(f)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 select-none ${
                    isActive
                      ? f === "completed"
                        ? "bg-zinc-700 text-white border-zinc-700 dark:bg-zinc-700 dark:border-zinc-600 shadow-xs"
                        : "bg-primary text-white border-primary shadow-xs"
                      : "bg-card dark:bg-dark-card text-on-surface-variant dark:text-zinc-300 border-border dark:border-dark-border hover:border-primary/50 hover:bg-surface-container"
                  }`}
                >
                  <span>{label}</span>
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                      isActive
                        ? "bg-white/20 text-white font-semibold"
                        : "bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto pb-8 space-y-3">
            {isLoading && (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-24 bg-surface-container/50 animate-pulse rounded-xl border border-border"
                  ></div>
                ))}
              </div>
            )}

            {totalPoolCount === 0 && displayCompleted.length === 0 && !isLoading && queueFilter !== "completed" && (
              <div className="flex flex-col items-center justify-center h-full text-outline animate-in fade-in duration-500 py-16">
                <div className="relative mb-6">
                  <div className="absolute inset-0 bg-primary/20 blur-[30px] rounded-full"></div>
                  <div className="w-24 h-24 bg-surface-container/50 dark:bg-inverse-surface border border-border dark:border-dark-border rounded-full flex items-center justify-center relative z-10 shadow-xl">
                    <span className="material-symbols-outlined text-5xl text-primary opacity-80">
                      {industry.serviceDesk.emptyIcon}
                    </span>
                  </div>
                </div>
                <h3 className="font-headline-sm text-on-surface dark:text-white mb-2">
                  {industry.serviceDesk.emptyHeading}
                </h3>
                {queues.length === 0 ? (
                  <>
                    <p className="text-body-md text-outline text-center max-w-sm mb-8 leading-relaxed">
                      You haven&apos;t configured any queues yet. Set up a queue
                      to start receiving{" "}
                      {industry.terminology.customers.toLowerCase()}.
                    </p>
                    <Link
                      href="/dashboard/queues"
                      className="flex items-center gap-2 px-6 py-3 bg-primary text-white rounded-full font-semibold text-body-sm hover:bg-primary-container transition-all shadow-[0_0_15px_rgba(var(--primary-rgb),0.3)]"
                    >
                      <span className="material-symbols-outlined text-[20px]">
                        list_alt
                      </span>
                      Configure Queues
                    </Link>
                  </>
                ) : (
                  <>
                    <p className="text-body-md text-outline text-center max-w-sm mb-8 leading-relaxed">
                      {visits.length === 0
                        ? industry.serviceDesk.emptyBody
                        : `All ${industry.terminology.customers.toLowerCase()} have been successfully routed and served.`}
                    </p>
                    {visits.length === 0 && tenant?.subdomain && (
                      <a
                        href={(() => {
                          if (!tenant?.subdomain) return "#";
                          let path = "/booking";
                          if (activeLocationId && activeLocationId !== "all") {
                            const loc = tenant?.locations?.find(
                              (l: AnyFixMe) => l.id === activeLocationId,
                            );
                            if (loc) path = `/booking/${slugify(loc.name)}`;
                          }
                          return getTenantUrl(tenant.subdomain, path);
                        })()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 px-6 py-3 bg-primary text-white rounded-full font-semibold text-body-sm hover:bg-primary-container transition-all hover:scale-105 active:scale-95 shadow-[0_0_15px_rgba(var(--primary-rgb),0.3)]"
                      >
                        <MonitorPlay className="w-5 h-5" />
                        Open Booking Page
                      </a>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ── UNIFIED LIST: walk-ins and appointments share one row ─────────── */}
            {displayTimeline.length > 0 && (
              <AnimatePresence mode="popLayout">
                {displayTimeline.map((v: AnyFixMe, idx: number) => (
                  <VisitRow
                    key={v.id}
                    visit={v}
                    position={idx + 1}
                    peopleBefore={idx}
                    estimates={getVisitTimeEstimates(
                      v,
                      idx,
                      inServiceVisitsUnsorted.find(
                        (s: AnyFixMe) => s.queueId === v.queueId,
                      ),
                    )}
                    now={now}
                    delayThresholdMins={tenant?.reviewWaitThresholdMins || 15}
                    walkInLabel={industry.terminology.walkIn}
                    selected={selectedVisit?.id === v.id}
                    onSelect={setSelectedVisit}
                    controller={controller}
                  />
                ))}
              </AnimatePresence>
            )}

            {/* Completed Filter Active View */}
            {queueFilter === "completed" && (
              <div className="space-y-3">
                {displayCompleted.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-16 text-center text-outline">
                    <CheckCircle2 className="w-12 h-12 text-zinc-300 dark:text-zinc-600 mb-2 stroke-1" />
                    <p className="font-semibold text-sm text-zinc-600 dark:text-zinc-300">
                      No completed bookings found
                    </p>
                    <p className="text-xs text-outline mt-1">
                      Completed visits will appear here once service has ended.
                    </p>
                  </div>
                ) : (
                  <AnimatePresence mode="popLayout">
                    {displayCompleted.map((v: AnyFixMe) => (
                      <VisitRow
                        key={`completed-${v.id}`}
                        variant="completed"
                        now={now}
                        visit={v}
                        walkInLabel={industry.terminology.walkIn}
                        selected={selectedVisit?.id === v.id}
                        onSelect={setSelectedVisit}
                        controller={controller}
                      />
                    ))}
                  </AnimatePresence>
                )}
              </div>
            )}

            {/* Completed Section at the bottom of the Waiting List (All/Walkins/Appts views) */}
            {displayCompleted.length > 0 && queueFilter !== "completed" && (
              <div className="mt-8 pt-4 border-t border-border/70 dark:border-dark-border/70">
                <button
                  type="button"
                  onClick={() => setShowCompletedSection((prev) => !prev)}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-lg bg-zinc-100/70 hover:bg-zinc-200/60 dark:bg-zinc-800/40 dark:hover:bg-zinc-800/70 text-zinc-600 dark:text-zinc-400 text-xs font-semibold transition-colors cursor-pointer mb-3 select-none"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Completed Bookings ({displayCompleted.length})</span>
                  </div>
                  <div className="flex items-center gap-1 text-[11px] text-zinc-500">
                    <span>{showCompletedSection ? "Hide" : "Show"}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        showCompletedSection ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </button>
                {showCompletedSection && (
                  <div className="space-y-3">
                    <AnimatePresence mode="popLayout">
                      {displayCompleted.map((v: AnyFixMe) => (
                        <VisitRow
                          key={`completed-bottom-${v.id}`}
                          variant="completed"
                          now={now}
                          visit={v}
                          walkInLabel={industry.terminology.walkIn}
                          selected={selectedVisit?.id === v.id}
                          onSelect={setSelectedVisit}
                          controller={controller}
                        />
                      ))}
                    </AnimatePresence>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Column 3: visit details. Docked right at md+, slide-over sheet below. */}
        {selectedVisit &&
          (() => {
            const idx = displayTimeline.findIndex(
              (item: AnyFixMe) => item.id === selectedVisit.id,
            );
            return (
              <VisitSheet
                key={selectedVisit.id}
                layout={isDesktop ? "pane" : "sheet"}
                visit={selectedVisit}
                controller={controller}
                onClose={() => setSelectedVisit(null)}
                queuePosition={idx >= 0 ? idx + 1 : null}
                peopleAhead={Math.max(0, idx)}
                activeServingVisit={inServiceVisitsUnsorted.find(
                  (s: AnyFixMe) => s.queueId === selectedVisit.queueId,
                )}
              />
            );
          })()}
      </div>

      <CreateVisitModal
        isOpen={isVisitModalOpen}
        onClose={() => setIsVisitModalOpen(false)}
        defaultLocationId={activeLocationId && activeLocationId !== "all" ? activeLocationId : undefined}
      />
      <ScannerModal
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        onScanSuccess={async (data) => {
          setIsScannerOpen(false);
          const found =
            visits.find((v: AnyFixMe) => v.id === data.tokenId) ||
            queueTokens.find((t: AnyFixMe) => t.id === data.tokenId);
          if (found) {
            setSelectedVisit(found);
            if (
              ["WAITING", "CHECKED_IN", "SCHEDULED"].includes(
                found.currentState,
              )
            ) {
              if (found.isToken) {
                controller.start(found);
                return;
              }
              try {
                await controller.startNow(found);
                controller.dismissStart();
                toast.success(
                  `QR verified! Service started for ${found.customer?.name || "Customer"}.`,
                );
              } catch {
                // the start mutation already showed the error
              }
            }
          } else {
            setSelectedVisit({
              id: data.tokenId || "UNKNOWN",
              customer: { name: data.customerName, phone: data.phone },
              service: { name: data.queueName || data.serviceBooked },
              source: data.isAppointment ? "APPOINTMENT" : "WALK_IN",
              currentState: data.status,
              ticketNumber: data.tokenId
                ? `#TKT-${data.tokenId.substring(0, 4)}`
                : "",
            });
          }
        }}
      />

      {/* Confirmation dialogs for every visit action: start, complete, stage, payment, cancel, no-show */}
      {controller.dialogs}
    </AdminLayout>
  );
}
