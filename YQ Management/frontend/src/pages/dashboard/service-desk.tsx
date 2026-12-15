import { Badge, Button, EmptyState, Input, Skeleton } from "@/components/ui";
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
  ListOrdered,
  X,
  Megaphone,
  Play,
  Search,
  Plus,
} from "lucide-react";
import { NavIcon } from "../../components/shell/NavIcon";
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
  const [selectedVisitRaw, setSelectedVisit] = useState<AnyFixMe | null>(null);

  useEffect(() => {
    isSidebarCollapsedRef.current = isSidebarCollapsed;
  }, [isSidebarCollapsed]);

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

  // Keep selectedVisit synced with fresh data from visits query and clear on branch switch
  const selectedVisit = React.useMemo(() => {
    if (!selectedVisitRaw) return null;
    if (
      activeLocationId !== "all" &&
      selectedVisitRaw.locationId !== activeLocationId
    ) {
      return null;
    }
    if (!selectedVisitRaw.id) return selectedVisitRaw;
    const fresh = (visits || []).find(
      (v: AnyFixMe) => v.id === selectedVisitRaw.id,
    );
    return fresh || selectedVisitRaw;
  }, [selectedVisitRaw, activeLocationId, visits]);

  // Automatically collapse the left main navigation sidebar when the right details sidebar opens to maximize space smoothly.
  // When the details sidebar is closed, restore the left sidebar state if it was automatically collapsed.
  useEffect(() => {
    if (selectedVisit) {
      if (!isSidebarCollapsedRef.current) {
        autoCollapsedByDetailsRef.current = true;
        setSidebarCollapsed(true, { persist: false });
      }
    } else if (autoCollapsedByDetailsRef.current) {
      autoCollapsedByDetailsRef.current = false;
      setSidebarCollapsed(false, { persist: false });
    }
  }, [selectedVisit, setSidebarCollapsed]);

  const { data: tenant } = useQuery({
    queryKey: ["tenant", "me"],
    queryFn: () => fetchApi("/tenant/me").catch(() => null),
  });

  const [queueFilter, setQueueFilter] = useState<
    "all" | "walkin" | "appointment" | "completed"
  >("all");
  const [showCompletedSection, setShowCompletedSection] = useState(true);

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
  const nowMinute = Math.floor(now / 60_000);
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
    const oneDayAgo = nowMinute * 60_000 - 24 * 60 * 60 * 1000;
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
  }, [visits, user, nowMinute]);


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
      // Smart rule "complete previous visit when calling next"
      const previous = result?.previous;
      if (previous?.completed) {
        toast.success("Previous customer completed.");
      } else if (previous) {
        toast.warning(
          previous.reason === "UNPAID"
            ? "Previous customer still owes payment, so their visit stays open."
            : previous.reason === "STAGES_LEFT"
              ? "Previous customer has stages left, so their visit stays open."
              : "Could not complete the previous customer. Complete them by hand.",
        );
      }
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

      <div className="w-full flex-1 min-h-0 h-full flex flex-col md:flex-row overflow-hidden bg-canvas">
        {/* Mobile Tab Switcher */}
        <div className="z-20 flex shrink-0 items-center gap-1.5 border-b border-border bg-card p-2.5 md:hidden">
          <button
            type="button"
            onClick={() => setMobileTab("pool")}
            className={`flex-1 cursor-pointer rounded-lg py-2 text-xs font-semibold transition-colors ${
              mobileTab === "pool"
                ? "bg-primary text-white shadow-xs"
                : "bg-muted text-on-surface-variant hover:text-on-surface"
            }`}
          >
            {industry.serviceDesk.poolTitle} ({totalPoolCount})
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("pipeline")}
            className={`flex-1 cursor-pointer rounded-lg py-2 text-xs font-semibold transition-colors ${
              mobileTab === "pipeline"
                ? "bg-primary text-white shadow-xs"
                : "bg-muted text-on-surface-variant hover:text-on-surface"
            }`}
          >
            Pipeline
          </button>
        </div>

        {/* Column 1: Pipeline */}
        <section
          className={`${mobileTab === "pipeline" ? "flex" : "hidden"} ${selectedVisit ? "md:hidden lg:flex" : "md:flex"} h-full min-h-0 w-full shrink-0 flex-col overflow-y-auto border-r border-border bg-muted/30 p-3 md:w-64 md:p-3.5 lg:w-72 xl:w-80`}
        >
          <div className="mb-3 flex shrink-0 items-center justify-between">
            <div className="flex items-center gap-2">
              <NavIcon name={industry.industryIcon} className="size-[18px] text-primary" />
              <h2 className="text-sm font-semibold tracking-tight text-on-surface">
                {industry.serviceDesk.pipelineTitle}
              </h2>
              <Badge tone="neutral" size="sm" className="font-mono tabular-nums">
                {filteredQueues.length}
              </Badge>
            </div>
          </div>

          {/* Pending Appointments Stack */}
          {filteredAppointments.length > 0 && (
            <div className="relative z-10 mb-5 space-y-2.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                {industry.serviceDesk.pendingApprovalsLabel} ({filteredAppointments.length})
              </h3>
              <ul className="max-h-72 space-y-2 overflow-y-auto pr-0.5">
                {filteredAppointments.map((apt: AnyFixMe) => (
                  <li
                    key={apt.id}
                    className="flex flex-col gap-2.5 rounded-xl border border-warning/40 bg-card p-3 shadow-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="truncate text-sm font-semibold text-on-surface">
                          {apt.customer?.name}
                        </h4>
                        <p className="truncate text-xs text-on-surface-variant">{apt.service?.name}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-xs font-semibold tabular-nums text-on-surface">
                          {new Date(apt.scheduledStart).toLocaleDateString()}
                        </p>
                        <p className="text-[11px] tabular-nums text-on-surface-variant">
                          {new Date(apt.scheduledStart).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2 border-t border-border pt-2">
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

          {/* Active Services (Clients currently being served) */}
          <div className="mb-4">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                {inServiceVisits.length > 0 && (
                  <span className="size-2 shrink-0 rounded-full bg-emerald-500" />
                )}
                <h3 className="text-[11px] font-semibold uppercase tracking-wider text-on-surface">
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
                    className={`cursor-pointer rounded-xl border p-2.5 transition-colors hover:border-primary/50 ${
                      stepOverdue
                        ? "border-danger/40 bg-danger-soft/50"
                        : "border-border bg-card shadow-xs"
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        <span
                          className={`size-2 shrink-0 rounded-full ${stepOverdue ? "bg-danger" : "bg-emerald-500"}`}
                        />
                        <p className="truncate text-xs font-semibold text-on-surface">
                          {v.customer?.name || industry.terminology.walkIn}
                        </p>
                        <span className="shrink-0 font-mono text-[10px] tabular-nums text-on-surface-variant">
                          {v.displayId ||
                            v.ticketNumber ||
                            `#TKT-${v.id.substring(0, 4)}`}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 font-mono text-[10px] font-semibold tabular-nums ${
                          totalSvcSecs > 3600
                            ? "text-danger"
                            : totalSvcSecs > 1800
                              ? "text-warning"
                              : "text-success"
                        }`}
                      >
                        {formatDuration(totalSvcSecs)}
                      </span>
                    </div>

                    {stepProg.current && (
                      <div className="mb-1.5 flex items-center justify-between gap-1">
                        <div className="flex min-w-0 flex-1 items-center gap-1">
                          <Badge
                            tone={stepOverdue ? "danger" : "info"}
                            size="sm"
                            className="truncate max-w-[140px]"
                          >
                            {stepProg.current.name ||
                              stepProg.current.label ||
                              "Stage"}
                          </Badge>
                          {stepOverdue && (
                            <span className="shrink-0 text-[0.6875rem] font-semibold text-danger">
                              OVERDUE
                            </span>
                          )}
                        </div>
                        <span
                          className={`shrink-0 font-mono text-[10px] tabular-nums ${
                            stepOverdue
                              ? "font-semibold text-danger"
                              : "text-on-surface-variant"
                          }`}
                        >
                          {formatDuration(stageSecs)}
                          {stepEstMins ? `/${stepEstMins}m` : ""}
                        </span>
                      </div>
                    )}

                    <div className="mt-1 flex flex-col gap-1 border-t border-border/60 pt-1.5">
                      <div className="flex items-center justify-between text-[10px] text-on-surface-variant">
                        <span className="truncate font-medium">
                          {stepProg.next
                            ? `Stage ${currentStageNum}/${totalStepsCount}: Next → ${stepProg.next.name || stepProg.next.label || "Next Stage"}`
                            : `Stage ${currentStageNum}/${totalStepsCount}`}
                        </span>
                        <span className="ml-1 shrink-0 font-mono font-semibold tabular-nums text-on-surface">
                          {percentComplete}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          className="h-full rounded-full bg-primary transition-all duration-300"
                          style={{ width: `${percentComplete}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
              {inServiceVisits.length === 0 && (
                <p className="py-1 text-xs italic text-on-surface-variant">
                  No active services right now.
                </p>
              )}
            </div>
          </div>

          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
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
                    className={`group relative cursor-pointer select-none overflow-hidden rounded-xl border p-2.5 transition-colors ${
                      isEmergencyPaused
                        ? "border-danger/50 bg-danger-soft/40 shadow-xs"
                        : isQueueActive
                          ? "border-primary bg-primary/5 pl-3.5 ring-1 ring-primary/30 shadow-xs"
                          : "border-border bg-card hover:border-primary/40"
                    }`}
                  >
                    {isQueueActive && (
                      <div className="absolute bottom-0 left-0 top-0 w-1 bg-primary" />
                    )}
                    <div className="flex min-w-0 flex-col gap-1.5">
                      <div className="flex min-w-0 items-start justify-between gap-1.5">
                        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <span
                            className={`line-clamp-2 whitespace-normal break-words text-[13px] leading-snug transition-colors ${
                              isQueueActive ? "font-semibold text-primary" : "font-semibold text-on-surface"
                            }`}
                            title={q.name}
                          >
                            {q.name}
                          </span>
                          {activeLocationId === "all" && loc && (
                            <Badge tone="neutral" size="sm" className="mt-0.5 max-w-fit truncate" title={loc.name}>
                              {loc.name}
                            </Badge>
                          )}
                        </div>

                        {isEmergencyPaused && (
                          <Badge tone="danger" size="sm" className="mt-0.5 shrink-0">
                            PAUSED
                          </Badge>
                        )}
                        {isPaused && !isEmergencyPaused && (
                          <Badge tone="warning" size="sm" className="mt-0.5 shrink-0">
                            PAUSED
                          </Badge>
                        )}
                        {!isPaused && isQueueActive && (
                          <Badge
                            data-testid="active-queue-badge"
                            tone="info"
                            variant="solid"
                            size="sm"
                            dot
                            className="mt-0.5 shrink-0"
                          >
                            ACTIVE
                          </Badge>
                        )}
                      </div>

                      <div className="flex min-w-0 items-center justify-between gap-1.5 pt-0.5">
                        <div className="flex shrink-0 items-center gap-1.5 text-xs text-on-surface-variant">
                          <span
                            className={`size-1.5 shrink-0 rounded-full ${
                              hasWaiting ? "bg-emerald-500 ring-2 ring-emerald-500/20" : "bg-outline/40"
                            }`}
                          />
                          <span className="whitespace-nowrap text-[11px]">
                            <strong className="font-mono font-semibold tabular-nums text-on-surface">
                              {waitingInQueueCount}
                            </strong>{" "}
                            waiting
                          </span>
                        </div>

                        <div
                          className="flex shrink-0 items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {industry.uiFlags.showEmergencyPause && !isPaused && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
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
                              className="text-on-surface-variant hover:bg-danger-soft hover:text-danger"
                            >
                              <AlertTriangle className="size-3 shrink-0" />
                              <span className="hidden min-[400px]:inline xl:inline">
                                Pause
                              </span>
                            </Button>
                          )}

                          {!isPaused && (
                            <Button
                              type="button"
                              size="xs"
                              disabled={waitingInQueueCount === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (waitingInQueueCount === 0) return;
                                handleCallNextQueue(q.id);
                              }}
                              title={
                                waitingInQueueCount === 0
                                  ? "No customers waiting in this queue"
                                  : "Call next in queue"
                              }
                            >
                              <Megaphone className="size-3 shrink-0" />
                              <span className="whitespace-nowrap">Call Next</span>
                            </Button>
                          )}

                          {isPaused && (
                            <Button
                              type="button"
                              variant="success"
                              size="xs"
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
                            >
                              <Play className="size-3 shrink-0" />
                              <span className="whitespace-nowrap">Resume</span>
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-xs italic text-on-surface-variant">
                No active queues.
              </p>
            )}
          </div>
        </section>

        {/* Column 2: Pool */}
        <section
          className={`${mobileTab === "pool" ? "flex" : "hidden"} md:flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-canvas p-4 md:p-6`}
        >
          <div className="mb-3 flex shrink-0 flex-wrap items-start justify-between gap-4 xl:flex-nowrap xl:items-center">
            <div className="flex w-full flex-col xl:w-auto">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-xl font-semibold tracking-tight text-on-surface">
                  {industry.serviceDesk.poolTitle}
                </h2>
                <Badge tone="info" size="sm" className="font-mono tabular-nums">
                  {totalPoolCount}
                </Badge>
                {activeQueueIdOnContent &&
                  (() => {
                    const activeQ = filteredQueues.find(
                      (q: AnyFixMe) => q.id === activeQueueIdOnContent,
                    );
                    if (!activeQ) return null;
                    return (
                      <div className="flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
                        <span className="size-1.5 shrink-0 rounded-full bg-primary" />
                        <span className="max-w-[200px] truncate">
                          Queue: {activeQ.name}
                        </span>
                        {selectedQueueId !== "all" && (
                          <button
                            type="button"
                            onClick={() => setSelectedQueueId("all")}
                            className="ml-0.5 cursor-pointer rounded p-0.5 transition-colors hover:bg-primary/20"
                            title="Show all queues"
                            aria-label="Show all queues"
                          >
                            <X className="size-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })()}
              </div>
              <p className="mt-1 text-xs text-on-surface-variant">
                Appointments are pinned to their time slot. Walk-ins fill gaps between them — one unified queue.
              </p>
            </div>
            <div className="flex w-full flex-wrap items-center gap-2 xl:w-auto">
              <div className="relative min-w-[160px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-on-surface-variant" />
                <Input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={`Search ${industry.terminology.customers.toLowerCase()}...`}
                  className="pl-9"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsScannerOpen(true)}
              >
                <ScanLine className="size-4" />
                Scan QR
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => setIsVisitModalOpen(true)}
              >
                <Plus className="size-4" />
                Add {industry.terminology.customer}
              </Button>
            </div>
          </div>

          {/* Category Filter Buttons */}
          <div className="mb-4 flex w-max max-w-full shrink-0 items-center gap-1 overflow-x-auto rounded-lg border border-border bg-muted/60 p-1">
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
                  className={`flex cursor-pointer select-none items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                    isActive
                      ? "bg-card text-on-surface shadow-xs"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  <span>{label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] tabular-nums ${
                      isActive
                        ? "bg-primary/10 font-semibold text-primary"
                        : "bg-muted text-on-surface-variant"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto pb-8">
            {isLoading && (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <Skeleton key={i} className="h-24 w-full rounded-xl" />
                ))}
              </div>
            )}

            {totalPoolCount === 0 && displayCompleted.length === 0 && !isLoading && queueFilter !== "completed" && (
              <EmptyState
                className="my-8"
                icon={<NavIcon name={industry.serviceDesk.emptyIcon || industry.industryIcon} className="size-7 text-primary" />}
                title={industry.serviceDesk.emptyHeading}
                description={
                  queues.length === 0
                    ? `You haven't configured any queues yet. Set up a queue to start receiving ${industry.terminology.customers.toLowerCase()}.`
                    : visits.length === 0
                    ? industry.serviceDesk.emptyBody
                    : `All ${industry.terminology.customers.toLowerCase()} have been successfully routed and served.`
                }
                action={
                  queues.length === 0 ? (
                    <Link href="/dashboard/settings/lines">
                      <Button type="button" size="sm">
                        <ListOrdered className="size-4" />
                        Configure Queues
                      </Button>
                    </Link>
                  ) : visits.length === 0 && tenant?.subdomain ? (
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
                    >
                      <Button type="button" size="sm">
                        <MonitorPlay className="size-4" />
                        Open Booking Page
                      </Button>
                    </a>
                  ) : undefined
                }
              />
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
                  <EmptyState
                    className="py-12"
                    icon={<CheckCircle2 className="size-6" />}
                    title="No completed bookings found"
                    description="Completed visits will appear here once service has ended."
                  />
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

            {/* Completed Section at the bottom of the Waiting List */}
            {displayCompleted.length > 0 && queueFilter !== "completed" && (
              <div className="mt-8 border-t border-border pt-4">
                <button
                  type="button"
                  onClick={() => setShowCompletedSection((prev) => !prev)}
                  className="mb-3 flex w-full cursor-pointer select-none items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-muted"
                >
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="size-3.5 text-on-surface-variant" />
                    <span>Completed Bookings ({displayCompleted.length})</span>
                  </div>
                  <div className="flex items-center gap-1 text-[11px]">
                    <span>{showCompletedSection ? "Hide" : "Show"}</span>
                    <ChevronDown
                      className={`size-3.5 transition-transform duration-200 ${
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
