import * as React from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import {
  Calendar,
  CalendarClock,
  CreditCard,
  FileText,
  Mail,
  MessageSquare,
  Receipt,
  Star,
  Ticket,
} from "lucide-react";
import { fetchApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Badge, Button, EmptyState, Skeleton, Notice } from "@/components/ui";
import type { StatusTone } from "@/components/ui";

export interface TimelineEvent {
  key: string;
  type:
    | "visit"
    | "appointment"
    | "message"
    | "communication"
    | "payment"
    | "charge"
    | "note"
    | "review";
  occurredAt: string;
  title: string;
  detail?: string | null;
  status?: string | null;
  amount?: number | null;
  currency?: string | null;
  refId: string;
  meta?: Record<string, unknown>;
}

const TYPE_META: Record<
  TimelineEvent["type"],
  {
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    tone: StatusTone;
  }
> = {
  visit: { label: "Visits", icon: Ticket, tone: "info" },
  appointment: { label: "Appointments", icon: CalendarClock, tone: "info" },
  message: { label: "Messages", icon: MessageSquare, tone: "success" },
  communication: { label: "Notifications", icon: Mail, tone: "neutral" },
  payment: { label: "Payments", icon: CreditCard, tone: "success" },
  charge: { label: "Charges", icon: Receipt, tone: "warning" },
  note: { label: "Notes", icon: FileText, tone: "neutral" },
  review: { label: "Reviews", icon: Star, tone: "warning" },
};
const FILTERS = Object.keys(TYPE_META) as TimelineEvent["type"][];

const STATUS_TONE: Record<string, StatusTone> = {
  COMPLETED: "success",
  SUCCEEDED: "success",
  PAID: "success",
  COLLECTED: "success",
  DELIVERED: "success",
  SENT: "info",
  CANCELLED: "danger",
  FAILED: "danger",
  NO_SHOW: "danger",
  MISSED: "danger",
  PENDING: "warning",
};

const dayFormat = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});
const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
});

function money(amount: number, currency?: string | null) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "ZAR",
    }).format(amount / 100);
  } catch {
    return `${(amount / 100).toFixed(2)} ${currency ?? ""}`.trim();
  }
}

function humanize(s: string) {
  return s
    .toLowerCase()
    .replace(/_/g, " ")
    .replace(/^\w/, (c) => c.toUpperCase());
}

export function groupByDay(events: TimelineEvent[]) {
  const groups: { day: string; events: TimelineEvent[] }[] = [];
  for (const e of events) {
    const day = dayFormat.format(new Date(e.occurredAt));
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.events.push(e);
    else groups.push({ day, events: [e] });
  }
  return groups;
}

export function CustomerTimeline({
  customerId,
  enabled = true,
}: {
  customerId: string;
  enabled?: boolean;
}) {
  const [active, setActive] = React.useState<TimelineEvent["type"][]>([]);
  const typesParam = active.length ? active.slice().sort().join(",") : "";

  const query = useInfiniteQuery({
    queryKey: ["customer-timeline", customerId, typesParam],
    queryFn: ({ pageParam }) => {
      const qs = new URLSearchParams({ limit: "30" });
      if (pageParam) qs.set("cursor", pageParam);
      if (typesParam) qs.set("types", typesParam);
      return fetchApi<{ items: TimelineEvent[]; nextCursor: string | null }>(
        `/customers/${customerId}/timeline?${qs}`,
      );
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last?.nextCursor ?? undefined,
    enabled: enabled && !!customerId,
  });

  const events = React.useMemo(
    () => query.data?.pages.flatMap((p) => p?.items ?? []) ?? [],
    [query.data],
  );
  const groups = React.useMemo(() => groupByDay(events), [events]);

  // Infinite load: fetch the next page when the sentinel scrolls into view.
  const sentinel = React.useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  React.useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && !isFetchingNextPage)
        void fetchNextPage();
    });
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, events.length]);

  const toggle = (t: TimelineEvent["type"]) =>
    setActive((cur) =>
      cur.includes(t) ? cur.filter((x) => x !== t) : [...cur, t],
    );

  return (
    <div className="flex flex-col gap-4 p-4">
      <div
        className="flex flex-wrap gap-1.5"
        role="group"
        aria-label="Filter timeline"
      >
        {FILTERS.map((t) => {
          const on = active.includes(t);
          const Icon = TYPE_META[t].icon;
          return (
            <button
              key={t}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(t)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors",
                on
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-border bg-surface-container-lowest text-on-surface-variant hover:bg-surface-container-low",
              )}
            >
              <Icon className="size-3.5" />
              {TYPE_META[t].label}
            </button>
          );
        })}
        {active.length > 0 && (
          <Button variant="link" size="xs" onClick={() => setActive([])}>
            Clear
          </Button>
        )}
      </div>

      {query.isLoading ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : query.isError ? (
        <Notice tone="danger" title="Could not load the timeline">
          <Button variant="link" size="xs" onClick={() => void query.refetch()}>
            Try again
          </Button>
        </Notice>
      ) : events.length === 0 ? (
        <EmptyState
          icon={<Calendar />}
          title="Nothing here yet"
          description="Visits, appointments, messages and payments appear here as they happen."
        />
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map((g) => (
            <section key={g.day} aria-label={g.day}>
              <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                {g.day}
              </h4>
              <ol className="relative flex flex-col gap-2 border-l border-border pl-5">
                {g.events.map((e) => {
                  const meta = TYPE_META[e.type];
                  const Icon = meta.icon;
                  return (
                    <li
                      key={e.key}
                      className="relative rounded-xl border border-border bg-surface-container-lowest p-3"
                    >
                      <span className="absolute -left-[31px] top-3 flex size-5 items-center justify-center rounded-full border border-border bg-surface-container text-on-surface-variant">
                        <Icon className="size-3" />
                      </span>
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 text-sm font-semibold text-on-surface">
                          {e.title}
                        </p>
                        <time
                          className="shrink-0 text-xs text-on-surface-variant"
                          dateTime={e.occurredAt}
                        >
                          {timeFormat.format(new Date(e.occurredAt))}
                        </time>
                      </div>
                      {e.detail && (
                        <p className="mt-0.5 text-xs text-on-surface-variant">
                          {e.detail}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {e.status && (
                          <Badge
                            size="sm"
                            tone={STATUS_TONE[e.status] ?? "neutral"}
                          >
                            {humanize(e.status)}
                          </Badge>
                        )}
                        {typeof e.amount === "number" && (
                          <span className="text-xs font-semibold text-on-surface">
                            {money(e.amount, e.currency)}
                          </span>
                        )}
                        {e.meta?.clinical === true && (
                          <Badge size="sm" tone="neutral">
                            Content hidden
                          </Badge>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
          <div ref={sentinel} className="flex justify-center py-2">
            {hasNextPage ? (
              <Button
                variant="outline"
                size="sm"
                loading={isFetchingNextPage}
                onClick={() => void fetchNextPage()}
              >
                Load more
              </Button>
            ) : (
              <span className="text-xs text-on-surface-variant">
                End of history
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
