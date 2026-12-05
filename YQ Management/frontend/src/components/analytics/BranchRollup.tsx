import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Building2 } from "lucide-react";
import { Card, EmptyState, Notice, Skeleton } from "@/components/ui";
import { fetchApi } from "@/lib/api";
import { cn } from "@/lib/utils";

export interface BranchKpis {
  visits: number;
  scheduled: number;
  completed: number;
  noShows: number;
  cancelled: number;
  /** 0..1 */
  noShowRate: number;
  /** 0..1 */
  completionRate: number;
  avgWaitMins: number;
  avgServiceMins: number;
  rating: number | null;
  ratingCount: number;
}

export interface BranchRollupEntry extends BranchKpis {
  locationId: string;
  name: string;
  /** 0..1 */
  visitShare: number;
}

export interface BranchRollupData {
  timeframe: string;
  tz: string;
  range: { start: string; end: string };
  branches: BranchRollupEntry[];
  total: BranchKpis;
}

export interface BranchRollupProps {
  /** Same values the analytics page uses: today, 7d, 30d, year, all. */
  timeframe?: string;
  startDate?: string;
  endDate?: string;
  /** Narrow to some branches (ids). Omit for every branch the user may see. */
  locationIds?: string[];
  className?: string;
}

const pct = (n: number) => `${Math.round(n * 1000) / 10}%`;
const mins = (n: number) => `${n} min`;

/** A bar sized against the largest value in its column. */
function Bar({
  value,
  max,
  className,
}: {
  value: number;
  max: number;
  className?: string;
}) {
  const width = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container"
      aria-hidden
    >
      <div
        className={cn("h-full rounded-full bg-primary", className)}
        style={{ width: value > 0 ? `${width}%` : 0 }}
      />
    </div>
  );
}

function Cell({
  text,
  value,
  max,
  barClassName,
}: {
  text: string;
  value: number;
  max: number;
  barClassName?: string;
}) {
  return (
    <td className="px-3 py-3 align-top">
      <div className="min-w-[88px] space-y-1.5">
        <span className="tabular-nums text-on-surface">{text}</span>
        <Bar value={value} max={max} className={barClassName} />
      </div>
    </td>
  );
}

/**
 * Branch roll-up: per-branch visits, no-show rate, waits, service time and
 * rating, with an organisation total. Data comes from GET /analytics/rollup,
 * which already limits a branch manager to their own branches.
 */
export function BranchRollup({
  timeframe = "today",
  startDate,
  endDate,
  locationIds,
  className,
}: BranchRollupProps) {
  const tz =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone
      : "UTC";

  const { data, isLoading, error } = useQuery({
    queryKey: [
      "analytics-rollup",
      timeframe,
      startDate,
      endDate,
      locationIds?.join(",") ?? "",
      tz,
    ],
    queryFn: () => {
      const params = new URLSearchParams({ timeframe, tz });
      if (startDate) params.set("startDate", startDate);
      if (endDate) params.set("endDate", endDate);
      if (locationIds?.length) params.set("locationIds", locationIds.join(","));
      return fetchApi<BranchRollupData>(
        `/analytics/rollup?${params.toString()}`,
      );
    },
    staleTime: 30_000,
  });

  const branches = data?.branches ?? [];
  const total = data?.total;
  const max = {
    visits: Math.max(0, ...branches.map((b) => b.visits)),
    noShow: Math.max(0, ...branches.map((b) => b.noShowRate)),
    wait: Math.max(0, ...branches.map((b) => b.avgWaitMins)),
    service: Math.max(0, ...branches.map((b) => b.avgServiceMins)),
    rating: 5,
  };

  return (
    <Card className={cn("overflow-hidden", className)}>
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-base font-semibold text-on-surface">
          Branch comparison
        </h2>
        <p className="text-sm text-on-surface-variant">
          How each branch is doing, plus the organisation total.
        </p>
      </div>

      {error ? (
        <Notice tone="danger" className="m-4">
          {error instanceof Error
            ? error.message
            : "Could not load the branch comparison."}
        </Notice>
      ) : isLoading ? (
        <div className="space-y-3 p-5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : branches.length === 0 || !total ? (
        <EmptyState
          icon={<Building2 />}
          title="No branches to compare"
          description="Add a branch, or ask an admin for access to one."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wide text-on-surface-variant">
                <th scope="col" className="px-5 py-3 font-semibold">
                  Branch
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Visits
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  No-show rate
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Avg wait
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Avg service
                </th>
                <th scope="col" className="px-5 py-3 font-semibold">
                  Rating
                </th>
              </tr>
            </thead>
            <tbody>
              {branches.map((b) => (
                <tr key={b.locationId} className="border-b border-border">
                  <td className="px-5 py-3 align-top">
                    <div className="font-medium text-on-surface">{b.name}</div>
                    <div className="text-xs text-on-surface-variant">
                      {b.completed} completed, {pct(b.visitShare)} of all visits
                    </div>
                  </td>
                  <Cell
                    text={String(b.visits)}
                    value={b.visits}
                    max={max.visits}
                  />
                  <Cell
                    text={pct(b.noShowRate)}
                    value={b.noShowRate}
                    max={max.noShow}
                    barClassName="bg-danger"
                  />
                  <Cell
                    text={mins(b.avgWaitMins)}
                    value={b.avgWaitMins}
                    max={max.wait}
                    barClassName="bg-warning"
                  />
                  <Cell
                    text={mins(b.avgServiceMins)}
                    value={b.avgServiceMins}
                    max={max.service}
                  />
                  <td className="px-5 py-3 align-top">
                    <div className="min-w-[88px] space-y-1.5">
                      <span className="tabular-nums text-on-surface">
                        {b.rating === null ? "No ratings" : `${b.rating} / 5`}
                      </span>
                      <Bar
                        value={b.rating ?? 0}
                        max={max.rating}
                        className="bg-success"
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-surface-container-low font-semibold text-on-surface">
                <th scope="row" className="px-5 py-3 text-left">
                  All branches
                </th>
                <td className="px-3 py-3 tabular-nums">{total.visits}</td>
                <td className="px-3 py-3 tabular-nums">
                  {pct(total.noShowRate)}
                </td>
                <td className="px-3 py-3 tabular-nums">
                  {mins(total.avgWaitMins)}
                </td>
                <td className="px-3 py-3 tabular-nums">
                  {mins(total.avgServiceMins)}
                </td>
                <td className="px-5 py-3 tabular-nums">
                  {total.rating === null ? "No ratings" : `${total.rating} / 5`}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </Card>
  );
}

export default BranchRollup;
