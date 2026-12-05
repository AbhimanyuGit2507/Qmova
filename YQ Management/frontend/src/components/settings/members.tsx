import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Building2,
  Pencil,
  PauseCircle,
  PlayCircle,
  Trash2,
  Users,
} from "lucide-react";
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogDescription,
  DialogTitle,
  EmptyState,
  Field,
  Notice,
  Select,
  SelectItem,
  Skeleton,
  type StatusTone,
} from "@/components/ui";
import { ConfirmModal } from "@/components/modals/ConfirmModal";
import { useAuth } from "@/components/AuthContext";
import { fetchApi } from "@/lib/api";

type MemberRole = "OWNER" | "ADMIN" | "MANAGER" | "STAFF";
type MemberScope = "ALL_BRANCHES" | "SELECTED";

interface Member {
  id: string;
  userId: string;
  name: string | null;
  email: string | null;
  role: MemberRole | "SUPER_ADMIN";
  scope: MemberScope;
  locationIds: string[];
  status: "ACTIVE" | "SUSPENDED";
  isSelf: boolean;
}

interface Branch {
  id: string;
  name: string;
}

const ROLE_OPTIONS: { value: MemberRole; label: string; hint: string }[] = [
  {
    value: "OWNER",
    label: "Owner",
    hint: "Full control, including billing and other owners.",
  },
  {
    value: "ADMIN",
    label: "Admin",
    hint: "Manages the organisation and all branches.",
  },
  {
    value: "MANAGER",
    label: "Manager",
    hint: "Runs the branches they are given.",
  },
  {
    value: "STAFF",
    label: "Staff",
    hint: "Works queues and visits at their branches.",
  },
];

const ROLE_TONE: Record<string, StatusTone> = {
  OWNER: "success",
  ADMIN: "info",
  MANAGER: "warning",
  SUPER_ADMIN: "danger",
  STAFF: "neutral",
};

const roleLabel = (role: string) =>
  ROLE_OPTIONS.find((r) => r.value === role)?.label ??
  role.replace("_", " ").toLowerCase();

const errorMessage = (err: unknown, fallback: string) =>
  err instanceof Error && err.message ? err.message : fallback;

export default function MembersSettings() {
  const queryClient = useQueryClient();
  const { user, loading: authLoading } = useAuth();
  const canManage = ["OWNER", "ADMIN", "SUPER_ADMIN"].includes(
    String(user?.role ?? ""),
  );

  const [editing, setEditing] = useState<Member | null>(null);
  const [removing, setRemoving] = useState<Member | null>(null);

  const {
    data: members = [],
    isLoading,
    error,
  } = useQuery({
    queryKey: ["memberships"],
    queryFn: async () => (await fetchApi<Member[]>("/memberships")) ?? [],
    enabled: canManage,
  });

  const { data: branches = [] } = useQuery({
    queryKey: ["locations"],
    queryFn: async () => (await fetchApi<Branch[]>("/location")) ?? [],
    enabled: canManage,
  });

  const branchNames = useMemo(
    () => new Map(branches.map((b) => [b.id, b.name])),
    [branches],
  );

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["memberships"] });

  const statusMutation = useMutation({
    mutationFn: ({
      id,
      action,
    }: {
      id: string;
      action: "suspend" | "reactivate";
    }) => fetchApi(`/memberships/${id}/${action}`, { method: "POST" }),
    onSuccess: (_d, v) => {
      refresh();
      toast.success(
        v.action === "suspend" ? "Member suspended" : "Member reactivated",
      );
    },
    onError: (err) =>
      toast.error(errorMessage(err, "Could not update the member")),
  });

  const removeMutation = useMutation({
    mutationFn: (id: string) =>
      fetchApi(`/memberships/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      refresh();
      setRemoving(null);
      toast.success("Member removed");
    },
    onError: (err) => {
      setRemoving(null);
      toast.error(errorMessage(err, "Could not remove the member"));
    },
  });

  if (authLoading) {
    return <Skeleton className="h-48 w-full" />;
  }

  if (!canManage) {
    return (
      <Notice tone="warning" title="Owners and admins only">
        You do not have permission to manage members.
      </Notice>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-1 border-b border-border px-5 py-4">
        <h2 className="text-base font-semibold text-on-surface">
          Members and branch access
        </h2>
        <p className="text-sm text-on-surface-variant">
          Choose each person&apos;s role and which branches it applies to. A
          manager of one branch only sees that branch.
        </p>
      </div>

      {error && (
        <Notice tone="danger" className="m-4">
          {errorMessage(error, "Could not load members.")}
        </Notice>
      )}

      {isLoading ? (
        <div className="space-y-3 p-5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : members.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title="No members yet"
          description="People you invite to your organisation will appear here."
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase tracking-wide text-on-surface-variant">
                <th scope="col" className="px-5 py-3 font-semibold">
                  Member
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Role
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Branches
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  Status
                </th>
                <th scope="col" className="px-5 py-3 text-right font-semibold">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => (
                <MemberRow
                  key={m.id}
                  member={m}
                  branchNames={branchNames}
                  busy={
                    statusMutation.isPending &&
                    statusMutation.variables?.id === m.id
                  }
                  onEdit={() => setEditing(m)}
                  onToggle={() =>
                    statusMutation.mutate({
                      id: m.id,
                      action: m.status === "ACTIVE" ? "suspend" : "reactivate",
                    })
                  }
                  onRemove={() => setRemoving(m)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <EditMemberDialog
          member={editing}
          branches={branches}
          actorRole={String(user?.role ?? "")}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}

      <ConfirmModal
        isOpen={!!removing}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && removeMutation.mutate(removing.id)}
        title="Remove this member?"
        description={`${removing?.name || removing?.email || "This person"} will lose access immediately and their account will be deleted. To keep their history and just pause access, suspend them instead.`}
        confirmText="Remove member"
        isLoading={removeMutation.isPending}
      />
    </Card>
  );
}

function MemberRow({
  member: m,
  branchNames,
  busy,
  onEdit,
  onToggle,
  onRemove,
}: {
  member: Member;
  branchNames: Map<string, string>;
  busy: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const suspended = m.status === "SUSPENDED";
  const label = m.name || m.email || "Unnamed";
  return (
    <tr className="border-b border-border last:border-0">
      <td className="px-5 py-3">
        <div className="flex items-center gap-2">
          <span className="font-medium text-on-surface">{label}</span>
          {m.isSelf && (
            <Badge size="sm" tone="info">
              You
            </Badge>
          )}
        </div>
        {m.name && m.email && (
          <div className="text-xs text-on-surface-variant">{m.email}</div>
        )}
      </td>
      <td className="px-3 py-3">
        <Badge tone={ROLE_TONE[m.role] ?? "neutral"}>{roleLabel(m.role)}</Badge>
      </td>
      <td className="px-3 py-3">
        <BranchChips member={m} branchNames={branchNames} />
      </td>
      <td className="px-3 py-3">
        <Badge dot tone={suspended ? "danger" : "success"}>
          {suspended ? "Suspended" : "Active"}
        </Badge>
      </td>
      <td className="px-5 py-3">
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={onEdit}
            aria-label={`Edit ${label}`}
          >
            <Pencil className="size-4" />
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            loading={busy}
            disabled={m.isSelf}
            onClick={onToggle}
            aria-label={`${suspended ? "Reactivate" : "Suspend"} ${label}`}
          >
            {suspended ? (
              <PlayCircle className="size-4" />
            ) : (
              <PauseCircle className="size-4" />
            )}
            {suspended ? "Reactivate" : "Suspend"}
          </Button>
          <Button
            variant="destructive-soft"
            size="sm"
            disabled={m.isSelf}
            onClick={onRemove}
            aria-label={`Remove ${label}`}
          >
            <Trash2 className="size-4" />
            Remove
          </Button>
        </div>
      </td>
    </tr>
  );
}

function BranchChips({
  member: m,
  branchNames,
}: {
  member: Member;
  branchNames: Map<string, string>;
}) {
  if (m.scope === "ALL_BRANCHES") {
    return (
      <span className="inline-flex items-center gap-1.5 text-on-surface-variant">
        <Building2 className="size-4" aria-hidden /> All branches
      </span>
    );
  }
  const names = m.locationIds.map(
    (id) => branchNames.get(id) ?? "Unknown branch",
  );
  if (names.length === 0) {
    return <span className="text-danger">No branch</span>;
  }
  return (
    <div className="flex max-w-[260px] flex-wrap gap-1">
      {names.slice(0, 2).map((n, i) => (
        <Badge key={`${n}-${i}`} size="sm" tone="neutral">
          {n}
        </Badge>
      ))}
      {names.length > 2 && (
        <Badge size="sm" tone="neutral" title={names.slice(2).join(", ")}>
          +{names.length - 2}
        </Badge>
      )}
    </div>
  );
}

function EditMemberDialog({
  member,
  branches,
  actorRole,
  onClose,
  onSaved,
}: {
  member: Member;
  branches: Branch[];
  actorRole: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [role, setRole] = useState<MemberRole>(
    (member.role === "SUPER_ADMIN" ? "ADMIN" : member.role) as MemberRole,
  );
  const [scope, setScope] = useState<MemberScope>(member.scope);
  const [selected, setSelected] = useState<string[]>(member.locationIds);

  const fullAccess = role === "OWNER" || role === "ADMIN";
  const effectiveScope: MemberScope = fullAccess ? "ALL_BRANCHES" : scope;
  const needsBranch = effectiveScope === "SELECTED" && selected.length === 0;
  // Admins cannot create or edit owners.
  const roleChoices = ROLE_OPTIONS.filter(
    (r) => actorRole !== "ADMIN" || r.value !== "OWNER",
  );

  const save = useMutation({
    mutationFn: () =>
      fetchApi(`/memberships/${member.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          role,
          scope: effectiveScope,
          ...(effectiveScope === "SELECTED" ? { locationIds: selected } : {}),
        }),
      }),
    onSuccess: () => {
      toast.success("Member updated");
      onSaved();
    },
    onError: (err) =>
      toast.error(errorMessage(err, "Could not update the member")),
  });

  const toggle = (id: string) =>
    setSelected((cur) =>
      cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id],
    );

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      className="max-w-md"
    >
      <DialogTitle>Edit {member.name || member.email}</DialogTitle>
      <DialogDescription className="mt-1">
        Change what this person can do and where.
      </DialogDescription>

      <div className="mt-5 space-y-5">
        <Field
          label="Role"
          hint={ROLE_OPTIONS.find((r) => r.value === role)?.hint}
        >
          <Select
            value={role}
            onValueChange={(v) => v && setRole(v as MemberRole)}
          >
            {roleChoices.map((r) => (
              <SelectItem key={r.value} value={r.value}>
                {r.label}
              </SelectItem>
            ))}
          </Select>
        </Field>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-on-surface">
            Branch access
          </legend>
          {fullAccess ? (
            <p className="text-sm text-on-surface-variant">
              Owners and admins always have access to every branch.
            </p>
          ) : (
            <>
              <div
                className="grid grid-cols-2 gap-2"
                role="radiogroup"
                aria-label="Branch access"
              >
                {(
                  [
                    ["ALL_BRANCHES", "All branches"],
                    ["SELECTED", "Selected branches"],
                  ] as [MemberScope, string][]
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={scope === value}
                    onClick={() => setScope(value)}
                    className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                      scope === value
                        ? "border-primary bg-primary/10 text-on-surface"
                        : "border-border text-on-surface-variant hover:bg-surface-container-low"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {scope === "SELECTED" && (
                <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
                  {branches.length === 0 && (
                    <p className="px-1 py-2 text-sm text-on-surface-variant">
                      No branches yet.
                    </p>
                  )}
                  {branches.map((b) => (
                    <label
                      key={b.id}
                      className="flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-2 text-sm text-on-surface hover:bg-surface-container-low"
                    >
                      <input
                        type="checkbox"
                        className="size-4 accent-primary"
                        checked={selected.includes(b.id)}
                        onChange={() => toggle(b.id)}
                      />
                      {b.name}
                    </label>
                  ))}
                </div>
              )}
              {needsBranch && (
                <p className="text-xs text-danger">Pick at least one branch.</p>
              )}
            </>
          )}
        </fieldset>
      </div>

      <div className="mt-6 flex justify-end gap-2">
        <Button variant="outline" onClick={onClose} disabled={save.isPending}>
          Cancel
        </Button>
        <Button
          onClick={() => save.mutate()}
          loading={save.isPending}
          disabled={needsBranch}
        >
          Save changes
        </Button>
      </div>
    </Dialog>
  );
}
