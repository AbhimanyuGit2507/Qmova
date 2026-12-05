import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Users } from "lucide-react";
import { fetchApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import {
  Badge,
  Button,
  Dialog,
  DialogDescription,
  DialogTitle,
  Notice,
} from "@/components/ui";

export interface DuplicateCustomer {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  isVip: boolean;
  isBlocked: boolean;
  createdAt: string;
  visitCount: number;
  appointmentCount: number;
}
export interface DuplicateGroup {
  reasons: ("phone" | "email")[];
  customers: DuplicateCustomer[];
}

export function useDuplicateGroups(enabled: boolean) {
  return useQuery({
    queryKey: ["customer-duplicates"],
    queryFn: () =>
      fetchApi<{ groups: DuplicateGroup[] }>("/customers/duplicates"),
    enabled,
    staleTime: 60_000,
  });
}

/** "Possible duplicates" banner for the customers list. Renders nothing when there are none. */
export function DuplicatesBanner({ enabled }: { enabled: boolean }) {
  const { data } = useDuplicateGroups(enabled);
  const [open, setOpen] = React.useState(false);
  const groups = data?.groups ?? [];
  if (!enabled || groups.length === 0) return null;
  return (
    <>
      <Notice
        tone="warning"
        icon={<Users />}
        title={`Possible duplicates: ${groups.length} ${groups.length === 1 ? "group" : "groups"}`}
        action={
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
            Review and merge
          </Button>
        }
      >
        Customers sharing a phone number or email can be combined into one
        record.
      </Notice>
      <MergeDuplicatesDialog
        open={open}
        onOpenChange={setOpen}
        groups={groups}
      />
    </>
  );
}

const MOVES = [
  "visits",
  "appointments",
  "payments and charges",
  "invoices",
  "reviews",
  "clinical notes",
  "messages",
];

export function MergeDuplicatesDialog({
  open,
  onOpenChange,
  groups,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: DuplicateGroup[];
}) {
  const queryClient = useQueryClient();
  const [index, setIndex] = React.useState(0);
  const [picked, setPicked] = React.useState<string | null>(null);
  const [confirming, setConfirming] = React.useState(false);

  const group = groups[Math.min(index, groups.length - 1)];

  // Default survivor: the record with the most history, unless one was picked.
  const best = group
    ? [...group.customers].sort(
        (a, b) =>
          b.visitCount +
          b.appointmentCount -
          (a.visitCount + a.appointmentCount),
      )[0]
    : undefined;
  const survivorId = group?.customers.some((c) => c.id === picked)
    ? picked
    : (best?.id ?? null);

  const mutation = useMutation({
    mutationFn: async () => {
      const losers = group.customers.filter((c) => c.id !== survivorId);
      // Sequential: each merge is its own transaction on the server.
      for (const l of losers) {
        await fetchApi(`/customers/${l.id}/merge`, {
          method: "POST",
          body: JSON.stringify({ intoId: survivorId }),
        });
      }
      return losers.length;
    },
    onSuccess: (n) => {
      toast.success(`Merged ${n} duplicate ${n === 1 ? "record" : "records"}`);
      setConfirming(false);
      setPicked(null);
      setIndex(0);
      void queryClient.invalidateQueries({ queryKey: ["customer-duplicates"] });
      void queryClient.invalidateQueries({ queryKey: ["customers"] });
      void queryClient.invalidateQueries({ queryKey: ["customer"] });
      void queryClient.invalidateQueries({ queryKey: ["customer-timeline"] });
      if (groups.length <= 1) onOpenChange(false);
    },
    onError: (e: Error) => toast.error(e.message || "Merge failed"),
  });

  if (!group) return null;
  const survivor = group.customers.find((c) => c.id === survivorId);
  const losers = group.customers.filter((c) => c.id !== survivorId);
  const moving = losers.reduce(
    (s, c) => s + c.visitCount + c.appointmentCount,
    0,
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange} className="max-w-3xl">
      <DialogTitle>Merge duplicate customers</DialogTitle>
      <DialogDescription className="mt-1.5">
        Group {Math.min(index, groups.length - 1) + 1} of {groups.length},
        matched by {group.reasons.join(" and ")}. Choose the record to keep.
      </DialogDescription>

      <div
        className="mt-4 grid gap-3 sm:grid-cols-2"
        role="radiogroup"
        aria-label="Record to keep"
      >
        {group.customers.map((c) => {
          const keep = c.id === survivorId;
          return (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={keep}
              onClick={() => {
                setPicked(c.id);
                setConfirming(false);
              }}
              className={cn(
                "rounded-xl border p-3 text-left transition-colors",
                keep
                  ? "border-primary bg-primary/5"
                  : "border-border bg-surface-container-lowest hover:bg-surface-container-low",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-semibold text-on-surface">
                  {c.name}
                </p>
                <Badge size="sm" tone={keep ? "success" : "neutral"}>
                  {keep ? "Keep" : "Merge away"}
                </Badge>
              </div>
              <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
                <dt className="text-on-surface-variant">Phone</dt>
                <dd className="truncate text-on-surface">
                  {c.phone || "None"}
                </dd>
                <dt className="text-on-surface-variant">Email</dt>
                <dd className="truncate text-on-surface">
                  {c.email || "None"}
                </dd>
                <dt className="text-on-surface-variant">History</dt>
                <dd className="text-on-surface">
                  {c.visitCount} visits, {c.appointmentCount} appointments
                </dd>
                <dt className="text-on-surface-variant">Flags</dt>
                <dd className="text-on-surface">
                  {[c.isVip && "VIP", c.isBlocked && "Blocked"]
                    .filter(Boolean)
                    .join(", ") || "None"}
                </dd>
                <dt className="text-on-surface-variant">Created</dt>
                <dd className="text-on-surface">
                  {new Date(c.createdAt).toLocaleDateString()}
                </dd>
              </dl>
            </button>
          );
        })}
      </div>

      <Notice tone="info" className="mt-4" title="What happens">
        <ul className="list-disc pl-4">
          <li>
            {moving}{" "}
            {moving === 1
              ? "visit or appointment moves"
              : "visits and appointments move"}{" "}
            to {survivor?.name ?? "the kept record"}, along with{" "}
            {MOVES.slice(2).join(", ")}.
          </li>
          <li>
            The kept record keeps its own details; blank phone, email and notes
            are filled in.
          </li>
          <li>
            VIP applies if either is VIP; Blocked applies if either is blocked.
          </li>
          <li>The merged-away record is deleted. This cannot be undone.</li>
        </ul>
      </Notice>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={groups.length < 2 || index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
          >
            Previous group
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={index >= groups.length - 1}
            onClick={() => setIndex((i) => i + 1)}
          >
            Next group
          </Button>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          {confirming ? (
            <Button
              variant="destructive"
              loading={mutation.isPending}
              onClick={() => mutation.mutate()}
            >
              Confirm merge of {losers.length}
            </Button>
          ) : (
            <Button
              disabled={!survivorId || losers.length === 0}
              onClick={() => setConfirming(true)}
            >
              Merge into selected
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
