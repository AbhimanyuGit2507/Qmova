import React, { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Shield, Sliders, Sparkles, Trash2, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { fetchApi } from '@/lib/api';
import {
  getErrorMessage,
  SaEffectiveLimits,
  SaTenantProfile,
  SaUserAccount,
} from '@/lib/super-admin';
import { PLAN_FEATURE_CATALOG, type PlanFeatureKey } from '@yq/shared';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Select,
  SelectItem,
} from '@/components/ui';

interface LimitsDraft {
  maxLocations?: string;
  maxServices?: string;
  maxQueues?: string;
  maxStaff?: string;
  maxVisits?: string;
  note?: string;
}

export function TenantAccessAndLimitsTab({ tenant }: { tenant: SaTenantProfile }) {
  const queryClient = useQueryClient();
  const users = tenant.users || [];
  const staffMembers = tenant.staffMembers || [];

  const [showAddUser, setShowAddUser] = useState(false);
  const [passwordUser, setPasswordUser] = useState<SaUserAccount | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [userToDelete, setUserToDelete] = useState<SaUserAccount | null>(null);
  const [draftLimits, setDraftLimits] = useState<LimitsDraft>({});
  const [draftFeatures, setDraftFeatures] = useState<Record<string, boolean | null>>({});

  const [newUserForm, setNewUserForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'OWNER',
    isDemo: false,
  });

  const { data: limitsData } = useQuery<SaEffectiveLimits | null>({
    queryKey: ['super-admin-effective-limits', tenant.id],
    queryFn: () => fetchApi<SaEffectiveLimits>(`/super-admin/tenants/${tenant.id}/effective-limits`),
  });

  const limitsForm = useMemo(() => {
    const eff = limitsData?.effectiveLimits || {};
    return {
      maxLocations:
        draftLimits.maxLocations ?? (eff.maxLocations != null ? String(eff.maxLocations) : ''),
      maxServices:
        draftLimits.maxServices ?? (eff.maxServices != null ? String(eff.maxServices) : ''),
      maxQueues:
        draftLimits.maxQueues ?? (eff.maxQueues != null ? String(eff.maxQueues) : ''),
      maxStaff: draftLimits.maxStaff ?? (eff.maxStaff != null ? String(eff.maxStaff) : ''),
      maxVisits: draftLimits.maxVisits ?? (eff.maxVisits != null ? String(eff.maxVisits) : ''),
      note: draftLimits.note ?? limitsData?.note ?? '',
    };
  }, [limitsData, draftLimits]);

  const saveLimitsMutation = useMutation({
    mutationFn: () =>
      fetchApi(`/super-admin/tenants/${tenant.id}/custom-limits`, {
        method: 'PATCH',
        body: JSON.stringify({
          maxLocations: limitsForm.maxLocations ? Number(limitsForm.maxLocations) : null,
          maxServices: limitsForm.maxServices ? Number(limitsForm.maxServices) : null,
          maxQueues: limitsForm.maxQueues ? Number(limitsForm.maxQueues) : null,
          maxStaff: limitsForm.maxStaff ? Number(limitsForm.maxStaff) : null,
          maxVisits: limitsForm.maxVisits ? Number(limitsForm.maxVisits) : null,
          customFeatures: Object.keys(draftFeatures).length > 0 ? draftFeatures : undefined,
          note: limitsForm.note || undefined,
        }),
      }),
    onSuccess: () => {
      toast.success('Updated custom resource quotas and feature overrides');
      setDraftLimits({});
      setDraftFeatures({});
      queryClient.invalidateQueries({ queryKey: ['super-admin-effective-limits', tenant.id] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to update quotas')),
  });

  const createUserMutation = useMutation({
    mutationFn: () =>
      fetchApi('/super-admin/users', {
        method: 'POST',
        body: JSON.stringify({ ...newUserForm, tenantId: tenant.id, demoDays: newUserForm.isDemo ? 30 : 0 }),
      }),
    onSuccess: () => {
      toast.success('Account created');
      setShowAddUser(false);
      setNewUserForm({ name: '', email: '', password: '', role: 'OWNER', isDemo: false });
      queryClient.invalidateQueries({ queryKey: ['super-admin-tenant', tenant.id] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to create account')),
  });

  const toggleDemoMutation = useMutation({
    mutationFn: ({ id, isDemo }: { id: string; isDemo: boolean }) =>
      fetchApi(`/super-admin/users/${id}/toggle-demo`, {
        method: 'PATCH',
        body: JSON.stringify({ isDemo, demoDays: isDemo ? 30 : 0 }),
      }),
    onSuccess: () => {
      toast.success('Updated demo mode');
      queryClient.invalidateQueries({ queryKey: ['super-admin-tenant', tenant.id] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to toggle demo mode')),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: () => {
      if (!passwordUser) throw new Error('No user selected');
      return fetchApi(`/super-admin/users/${passwordUser.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ password: newPassword.trim() }),
      });
    },
    onSuccess: () => {
      toast.success('Password reset');
      setPasswordUser(null);
      setNewPassword('');
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to reset password')),
  });

  const deleteUserMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/super-admin/users/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Account deleted');
      setUserToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['super-admin-tenant', tenant.id] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to delete user')),
  });

  return (
    <div className="space-y-5">
      <SectionCard>
        <SectionCardHeader
          title="Plan Quotas & Enterprise Overrides"
          description={
            limitsData?.source === 'enterprise_override'
              ? 'Custom overrides are active for this tenant.'
              : 'Using active plan default quotas.'
          }
          icon={<Sliders />}
          actions={
            limitsData?.source && (
              <Badge tone={limitsData.source === 'enterprise_override' ? 'info' : 'neutral'} size="sm">
                {limitsData.source === 'enterprise_override' ? 'Custom Override' : 'Plan Defaults'}
              </Badge>
            )
          }
        />
        <SectionCardBody className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            <Field label="Max Locations">
              <Input
                type="number"
                value={limitsForm.maxLocations}
                onChange={(e) => setDraftLimits((d) => ({ ...d, maxLocations: e.target.value }))}
                placeholder="Unlimited"
              />
            </Field>
            <Field label="Max Services">
              <Input
                type="number"
                value={limitsForm.maxServices}
                onChange={(e) => setDraftLimits((d) => ({ ...d, maxServices: e.target.value }))}
                placeholder="Unlimited"
              />
            </Field>
            <Field label="Max Queues">
              <Input
                type="number"
                value={limitsForm.maxQueues}
                onChange={(e) => setDraftLimits((d) => ({ ...d, maxQueues: e.target.value }))}
                placeholder="Unlimited"
              />
            </Field>
            <Field label="Max Staff / Providers">
              <Input
                type="number"
                value={limitsForm.maxStaff}
                onChange={(e) => setDraftLimits((d) => ({ ...d, maxStaff: e.target.value }))}
                placeholder="Unlimited"
              />
            </Field>
            <Field label="Daily Ticket Cap">
              <Input
                type="number"
                value={limitsForm.maxVisits}
                onChange={(e) => setDraftLimits((d) => ({ ...d, maxVisits: e.target.value }))}
                placeholder="Unlimited"
              />
            </Field>
          </div>

          <div className="space-y-2 border-t border-border pt-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider text-on-surface-variant">
                Feature Entitlement Overrides
              </p>
              <span className="text-[11px] text-on-surface-variant">
                Click a feature to override its plan default
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {PLAN_FEATURE_CATALOG.map((feat) => {
                const key = feat.id as PlanFeatureKey;
                const planDefault = Boolean(limitsData?.planFeatures?.[key]);
                const persistedOverride = limitsData?.customFeatureOverrides?.[key];
                const draftVal = key in draftFeatures ? draftFeatures[key] : persistedOverride;
                const isOverridden = draftVal !== undefined && draftVal !== null;
                const effectiveVal = isOverridden ? Boolean(draftVal) : planDefault;

                return (
                  <div
                    key={feat.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-container-low px-2.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-on-surface">{feat.label}</p>
                      <p className="text-[10px] text-on-surface-variant">
                        {isOverridden ? `Overridden (plan: ${planDefault ? 'On' : 'Off'})` : `Plan default: ${planDefault ? 'On' : 'Off'}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setDraftFeatures((prev) => ({
                            ...prev,
                            [key]: !effectiveVal,
                          }))
                        }
                        className={`cursor-pointer rounded px-2 py-0.5 text-[11px] font-semibold transition-colors ${
                          effectiveVal
                            ? 'bg-success-soft text-success'
                            : 'bg-surface-container text-on-surface-variant'
                        }`}
                      >
                        {effectiveVal ? 'On' : 'Off'}
                      </button>
                      {isOverridden && (
                        <button
                          type="button"
                          title="Reset to plan default"
                          onClick={() =>
                            setDraftFeatures((prev) => ({
                              ...prev,
                              [key]: null,
                            }))
                          }
                          className="cursor-pointer rounded px-1.5 py-0.5 text-[10px] text-on-surface-variant hover:bg-surface-container"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </SectionCardBody>
        <SectionCardFooter hint="Leave empty to fall back cleanly to the plan's baseline allowance.">
          <Button
            size="sm"
            loading={saveLimitsMutation.isPending}
            onClick={() => saveLimitsMutation.mutate()}
          >
            Save Quotas
          </Button>
        </SectionCardFooter>
      </SectionCard>

      <SectionCard>
        <SectionCardHeader
          title={`User Accounts (${users.length})`}
          description="Operators and owners with login credentials for this workspace."
          icon={<Shield />}
          actions={
            <Button size="sm" onClick={() => setShowAddUser(true)}>
              <UserPlus className="size-3.5" />
              <span>Provision Account</span>
            </Button>
          }
        />
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tenant user accounts">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
              <tr>
                <th className="px-4 py-2.5 font-medium">User</th>
                <th className="px-4 py-2.5 font-medium">Role</th>
                <th className="px-4 py-2.5 font-medium">Demo Bypass</th>
                <th className="px-4 py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-surface-container-low/60 transition-colors">
                  <td className="px-4 py-3">
                    <p className="font-medium text-on-surface">{u.name || 'Unnamed'}</p>
                    <p className="text-[11px] font-mono text-on-surface-variant">{u.email}</p>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone="neutral" size="sm">{u.role}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    {u.isDemo ? (
                      <Badge tone="info" size="sm"><Sparkles className="size-3" /> Enabled</Badge>
                    ) : (
                      <Badge tone="neutral" size="sm">Standard</Badge>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() => toggleDemoMutation.mutate({ id: u.id, isDemo: !u.isDemo })}
                      >
                        {u.isDemo ? 'Disable Demo' : 'Enable Demo'}
                      </Button>
                      <Button variant="ghost" size="xs" onClick={() => setPasswordUser(u)}>
                        <KeyRound className="size-3" /> Password
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        className="text-danger hover:bg-danger-soft"
                        onClick={() => setUserToDelete(u)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard>
        <SectionCardHeader
          title={`Service Staff Roster (${staffMembers.length})`}
          description="Front-desk operators, clinicians, and specialists configured on schedules."
          icon={<Users />}
        />
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Staff roster">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
              <tr>
                <th className="px-4 py-2.5 font-medium">Staff Name</th>
                <th className="px-4 py-2.5 font-medium">Title / Role</th>
                <th className="px-4 py-2.5 font-medium">Contact Email</th>
                <th className="px-4 py-2.5 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {staffMembers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-4 py-6 text-center text-on-surface-variant">
                    No staff service providers registered yet.
                  </td>
                </tr>
              ) : (
                staffMembers.map((st) => (
                  <tr key={st.id}>
                    <td className="px-4 py-2.5 font-medium text-on-surface">{st.name}</td>
                    <td className="px-4 py-2.5 text-on-surface-variant">{st.title || 'Service Provider'}</td>
                    <td className="px-4 py-2.5 font-mono text-on-surface-variant">{st.email || '—'}</td>
                    <td className="px-4 py-2.5 text-right">
                      <Badge tone={st.status === 'ACTIVE' ? 'success' : 'neutral'} size="sm">
                        {st.status}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={showAddUser} onOpenChange={setShowAddUser} size="sm" flush>
        <DialogHeader onClose={() => setShowAddUser(false)}>
          <DialogTitle>Provision Tenant User</DialogTitle>
          <DialogDescription>Add a new login credential directly to {tenant.name}.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-3.5">
          <Field label="Name">
            <Input
              value={newUserForm.name}
              onChange={(e) => setNewUserForm((f) => ({ ...f, name: e.target.value }))}
            />
          </Field>
          <Field label="Email" required>
            <Input
              type="email"
              value={newUserForm.email}
              onChange={(e) => setNewUserForm((f) => ({ ...f, email: e.target.value }))}
            />
          </Field>
          <Field label="Role">
            <Select value={newUserForm.role} onValueChange={(v) => setNewUserForm((f) => ({ ...f, role: v || 'OWNER' }))}>
              <SelectItem value="OWNER">Owner</SelectItem>
              <SelectItem value="ADMIN">Admin</SelectItem>
              <SelectItem value="STAFF">Staff</SelectItem>
            </Select>
          </Field>
          <Field label="Password">
            <Input
              type="password"
              value={newUserForm.password}
              onChange={(e) => setNewUserForm((f) => ({ ...f, password: e.target.value }))}
            />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setShowAddUser(false)}>Cancel</Button>
          <Button
            disabled={!newUserForm.email}
            loading={createUserMutation.isPending}
            onClick={() => createUserMutation.mutate()}
          >
            Create User
          </Button>
        </DialogFooter>
      </Dialog>

      <Dialog open={Boolean(passwordUser)} onOpenChange={(v) => !v && setPasswordUser(null)} size="sm" flush>
        <DialogHeader onClose={() => setPasswordUser(null)}>
          <DialogTitle>Reset Password</DialogTitle>
          <DialogDescription>{passwordUser?.email}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field label="New Password" required>
            <Input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setPasswordUser(null)}>Cancel</Button>
          <Button
            disabled={newPassword.trim().length < 6}
            loading={resetPasswordMutation.isPending}
            onClick={() => resetPasswordMutation.mutate()}
          >
            Update
          </Button>
        </DialogFooter>
      </Dialog>

      <ConfirmModal
        isOpen={Boolean(userToDelete)}
        onClose={() => setUserToDelete(null)}
        onConfirm={() => userToDelete && deleteUserMutation.mutate(userToDelete.id)}
        title="Delete User Account"
        description={`Revoke login access for "${userToDelete?.email}"?`}
        confirmText="Delete User"
        variant="danger"
        isLoading={deleteUserMutation.isPending}
      />
    </div>
  );
}
