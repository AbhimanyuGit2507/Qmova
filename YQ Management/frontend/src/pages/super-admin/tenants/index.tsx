import React, { useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  ExternalLink,
  Gift,
  KeyRound,
  LogIn,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import SuperAdminLayout from '@/components/SuperAdminLayout';
import { ComplimentaryGrantModal } from '@/components/super-admin/ComplimentaryGrantModal';
import { ConfirmModal } from '@/components/modals/ConfirmModal';
import { fetchApi, fetchSa } from '@/lib/api';
import {
  formatMajorMoney,
  getErrorMessage,
  getSubscriptionStatusMeta,
  SaTenantSummary,
  SaUserAccount,
} from '@/lib/super-admin';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  Field,
  Input,
  PageHeader,
  SectionCard,
  Select,
  SelectItem,
  Tabs,
} from '@/components/ui';

export default function SuperAdminBusinessesDirectory() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const activeView = router.query.view === 'users' ? 'users' : 'businesses';
  const setView = (view: 'businesses' | 'users') => {
    router.replace(
      { pathname: router.pathname, query: view === 'users' ? { view: 'users' } : {} },
      undefined,
      { shallow: true },
    );
  };

  // Businesses filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [industryFilter, setIndustryFilter] = useState('ALL');
  const [countryFilter, setCountryFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<'joined' | 'name' | 'visits' | 'spend'>('joined');

  const [grantTarget, setGrantTarget] = useState<SaTenantSummary | null>(null);
  const [tenantToDelete, setTenantToDelete] = useState<SaTenantSummary | null>(null);

  // Users filters & modals
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [demoFilter, setDemoFilter] = useState<'ALL' | 'true' | 'false'>('ALL');
  const [showAddUser, setShowAddUser] = useState(false);
  const [passwordTarget, setPasswordTarget] = useState<SaUserAccount | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [userToDelete, setUserToDelete] = useState<SaUserAccount | null>(null);
  const [newUserForm, setNewUserForm] = useState({
    tenantId: '',
    name: '',
    email: '',
    password: '',
    role: 'OWNER',
    isDemo: true,
    demoDays: 30,
  });

  const { data: tenants = [], isLoading: tenantsLoading } = useQuery<SaTenantSummary[]>({
    queryKey: ['super-admin-tenants'],
    queryFn: () => fetchSa<SaTenantSummary[]>('/super-admin/tenants', []),
  });

  const { data: users = [], isLoading: usersLoading } = useQuery<SaUserAccount[]>({
    queryKey: ['super-admin-users', userSearch, roleFilter, demoFilter],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (userSearch.trim()) qs.set('search', userSearch.trim());
      if (roleFilter !== 'ALL') qs.set('role', roleFilter);
      if (demoFilter !== 'ALL') qs.set('isDemo', demoFilter);
      return fetchSa<SaUserAccount[]>(`/super-admin/users?${qs.toString()}`, []);
    },
    enabled: activeView === 'users',
  });

  const deleteTenantMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/super-admin/tenants/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Business deleted');
      setTenantToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['super-admin-tenants'] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to delete business')),
  });

  const impersonateMutation = useMutation({
    mutationFn: (tenantId: string) =>
      fetchApi<{ accessToken?: string }>('/auth/switch-tenant', {
        method: 'POST',
        body: JSON.stringify({ tenantId }),
      }),
    onSuccess: (res) => {
      if (res?.accessToken) {
        localStorage.setItem('accessToken', res.accessToken);
      }
      toast.success('Switched active workspace');
      router.push('/dashboard/service-desk');
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to switch workspace')),
  });

  const createUserMutation = useMutation({
    mutationFn: (payload: typeof newUserForm) =>
      fetchApi('/super-admin/users', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => {
      toast.success('User provisioned');
      setShowAddUser(false);
      setNewUserForm({ tenantId: '', name: '', email: '', password: '', role: 'OWNER', isDemo: true, demoDays: 30 });
      queryClient.invalidateQueries({ queryKey: ['super-admin-users'] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to create user')),
  });

  const toggleDemoMutation = useMutation({
    mutationFn: ({ id, isDemo }: { id: string; isDemo: boolean }) =>
      fetchApi(`/super-admin/users/${id}/toggle-demo`, {
        method: 'PATCH',
        body: JSON.stringify({ isDemo, demoDays: isDemo ? 30 : 0 }),
      }),
    onSuccess: () => {
      toast.success('Demo status updated');
      queryClient.invalidateQueries({ queryKey: ['super-admin-users'] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to toggle demo mode')),
  });

  const resetPasswordMutation = useMutation({
    mutationFn: ({ id, password }: { id: string; password: string }) =>
      fetchApi(`/super-admin/users/${id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ password }),
      }),
    onSuccess: () => {
      toast.success('Password updated');
      setPasswordTarget(null);
      setNewPassword('');
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to reset password')),
  });

  const deleteUserMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/super-admin/users/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('User deleted');
      setUserToDelete(null);
      queryClient.invalidateQueries({ queryKey: ['super-admin-users'] });
    },
    onError: (e: unknown) => toast.error(getErrorMessage(e, 'Failed to delete user')),
  });

  const availableIndustries = useMemo(() => {
    const map = new Map<string, string>();
    tenants.forEach((t) => {
      if (t.industryMeta?.industryKey) {
        map.set(t.industryMeta.industryKey, t.industryMeta.industryLabel);
      }
    });
    return Array.from(map.entries());
  }, [tenants]);

  const availableCountries = useMemo(() => {
    const map = new Map<string, string>();
    tenants.forEach((t) => {
      if (t.country?.code) {
        map.set(t.country.code, t.country.name);
      }
    });
    return Array.from(map.entries());
  }, [tenants]);

  const filteredTenants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tenants
      .filter((t) => {
        if (q) {
          const hit =
            t.name?.toLowerCase().includes(q) ||
            t.subdomain?.toLowerCase().includes(q) ||
            t.users?.some((u) => u.email?.toLowerCase().includes(q));
          if (!hit) return false;
        }
        if (statusFilter !== 'ALL' && t.subscriptionStatus !== statusFilter) return false;
        if (industryFilter !== 'ALL' && t.industryMeta?.industryKey !== industryFilter) return false;
        if (countryFilter !== 'ALL' && t.country?.code !== countryFilter) return false;
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return (a.name || '').localeCompare(b.name || '');
        if (sortBy === 'visits') return (b._count?.visits || 0) - (a._count?.visits || 0);
        if (sortBy === 'spend') return (b.totalSpendMajor || 0) - (a.totalSpendMajor || 0);
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      });
  }, [tenants, search, statusFilter, industryFilter, countryFilter, sortBy]);

  return (
    <SuperAdminLayout pageTitle="Businesses & Access">
      <Head>
        <title>Businesses | Super Admin</title>
      </Head>

      <div className="space-y-5">
        <PageHeader
          title="Businesses & Access"
          description="Inspect tenant workspaces, grant standard complimentary plans, verify trial eligibility, and manage user accounts."
          actions={
            activeView === 'users' && (
              <Button size="sm" onClick={() => setShowAddUser(true)}>
                <UserPlus className="size-3.5" />
                <span>Provision User</span>
              </Button>
            )
          }
        />

        <Tabs
          value={activeView}
          onChange={setView}
          items={[
            { id: 'businesses', label: 'Businesses Directory', icon: <Building2 className="size-3.5" />, badge: <Badge tone="neutral" size="sm">{tenants.length}</Badge> },
            { id: 'users', label: 'Users & Demo Access', icon: <Users className="size-3.5" /> },
          ]}
        />

        {activeView === 'businesses' ? (
          <div className="space-y-4">
            {/* Compact Filter Bar */}
            <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2.5">
              <div className="relative min-w-[220px] flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-on-surface-variant" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search business, subdomain, or owner email..."
                  className="pl-8"
                />
              </div>
              <div className="w-[140px]">
                <Select aria-label="Status" value={statusFilter} onValueChange={(v) => setStatusFilter(v || 'ALL')}>
                  <SelectItem value="ALL">All Statuses</SelectItem>
                  <SelectItem value="ACTIVE">Active</SelectItem>
                  <SelectItem value="TRIAL">Trial</SelectItem>
                  <SelectItem value="EXPIRED">Expired</SelectItem>
                  <SelectItem value="CANCELLED">Cancelled</SelectItem>
                  <SelectItem value="NO_PLAN">No Plan</SelectItem>
                </Select>
              </div>
              <div className="w-[180px]">
                <Select aria-label="Industry" value={industryFilter} onValueChange={(v) => setIndustryFilter(v || 'ALL')}>
                  <SelectItem value="ALL">All Industries</SelectItem>
                  {availableIndustries.map(([key, label]) => (
                    <SelectItem key={key} value={key}>{label}</SelectItem>
                  ))}
                </Select>
              </div>
              <div className="w-[150px]">
                <Select aria-label="Country" value={countryFilter} onValueChange={(v) => setCountryFilter(v || 'ALL')}>
                  <SelectItem value="ALL">All Countries</SelectItem>
                  {availableCountries.map(([code, name]) => (
                    <SelectItem key={code} value={code}>{name}</SelectItem>
                  ))}
                </Select>
              </div>
              <div className="w-[140px]">
                <Select aria-label="Sort by" value={sortBy} onValueChange={(v) => setSortBy((v as 'joined' | 'name' | 'visits' | 'spend') || 'joined')}>
                  <SelectItem value="joined">Newest Joined</SelectItem>
                  <SelectItem value="visits">Most Visits</SelectItem>
                  <SelectItem value="spend">Highest Spend</SelectItem>
                  <SelectItem value="name">Name (A-Z)</SelectItem>
                </Select>
              </div>
            </div>

            <SectionCard>
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Businesses directory">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Business</th>
                      <th className="px-4 py-2.5 font-medium">Country &amp; Tenure</th>
                      <th className="px-4 py-2.5 font-medium">Plan &amp; Trial</th>
                      <th className="px-4 py-2.5 font-medium text-right">Usage</th>
                      <th className="px-4 py-2.5 font-medium text-right">Total Spend</th>
                      <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {tenantsLoading ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10 text-center text-on-surface-variant">
                          Loading businesses...
                        </td>
                      </tr>
                    ) : filteredTenants.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-10">
                          <EmptyState
                            icon={<Building2 />}
                            title="No matching businesses"
                            description="Adjust search or filter criteria to inspect registered workspaces."
                          />
                        </td>
                      </tr>
                    ) : (
                      filteredTenants.map((t) => {
                        const st = getSubscriptionStatusMeta(t.subscriptionStatus);
                        const currency = t.subscriptions?.plan?.currency || 'ZAR';
                        return (
                          <tr key={t.id} className="hover:bg-surface-container-low/60 transition-colors">
                            <td className="px-4 py-3">
                              <Link
                                href={`/super-admin/tenants/${t.id}`}
                                className="font-semibold text-on-surface hover:text-primary transition-colors block"
                              >
                                {t.name}
                              </Link>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-on-surface-variant">
                                <span className="font-mono">{t.subdomain}</span>
                                <span>·</span>
                                <span>{t.industryMeta?.subIndustryLabel || t.businessType}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1.5">
                                <Badge tone="neutral" size="sm">{t.country?.code || 'ZA'}</Badge>
                                <span className="text-on-surface-variant tabular-nums">{t.tenureLabel}</span>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Badge tone={st.tone} size="sm" dot>
                                  {st.label}
                                </Badge>
                                {t.planName && <Badge tone="neutral" size="sm">{t.planName}</Badge>}
                                {t.isComplimentary && <Badge tone="info" size="sm">Complimentary</Badge>}
                                {t.hasUsedTrial && (
                                  <Badge tone="warning" size="sm">Trial Used</Badge>
                                )}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-on-surface-variant">
                              <div>{(t._count?.visits ?? 0).toLocaleString()} visits</div>
                              <div className="text-[11px]">
                                {t._count?.staffMembers ?? 0} staff · {t._count?.users ?? 0} users
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold text-on-surface tabular-nums">
                              {formatMajorMoney(t.totalSpendMajor || 0, currency)}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  variant="outline"
                                  size="xs"
                                  onClick={() => setGrantTarget(t)}
                                >
                                  <Gift className="size-3" />
                                  <span>Grant Plan</span>
                                </Button>
                                <Link href={`/super-admin/tenants/${t.id}`}>
                                  <Button variant="secondary" size="xs">
                                    <span>Profile</span>
                                    <ExternalLink className="size-3" />
                                  </Button>
                                </Link>
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  title="Open tenant workspace"
                                  onClick={() => impersonateMutation.mutate(t.id)}
                                >
                                  <LogIn className="size-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon-xs"
                                  title="Delete tenant"
                                  onClick={() => setTenantToDelete(t)}
                                  className="text-danger hover:bg-danger-soft"
                                >
                                  <Trash2 className="size-3.5" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          </div>
        ) : (
          /* Users & Demo Access View */
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-border bg-card px-3.5 py-2.5">
              <div className="relative min-w-[220px] flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-on-surface-variant" />
                <Input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search user name or email..."
                  className="pl-8"
                />
              </div>
              <div className="w-[150px]">
                <Select aria-label="Role" value={roleFilter} onValueChange={(v) => setRoleFilter(v || 'ALL')}>
                  <SelectItem value="ALL">All Roles</SelectItem>
                  <SelectItem value="OWNER">Owner</SelectItem>
                  <SelectItem value="ADMIN">Admin</SelectItem>
                  <SelectItem value="STAFF">Staff</SelectItem>
                  <SelectItem value="SUPER_ADMIN">Super Admin</SelectItem>
                </Select>
              </div>
              <div className="w-[150px]">
                <Select aria-label="Kind of account" value={demoFilter} onValueChange={(v) => setDemoFilter((v as 'ALL' | 'true' | 'false') || 'ALL')}>
                  <SelectItem value="ALL">All Accounts</SelectItem>
                  <SelectItem value="true">Demo Bypass Only</SelectItem>
                  <SelectItem value="false">Standard Only</SelectItem>
                </Select>
              </div>
            </div>

            <SectionCard>
              <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Platform users table">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border bg-surface-container-low text-on-surface-variant">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">User</th>
                      <th className="px-4 py-2.5 font-medium">Business</th>
                      <th className="px-4 py-2.5 font-medium">Role</th>
                      <th className="px-4 py-2.5 font-medium">Access Mode</th>
                      <th className="px-4 py-2.5 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {usersLoading ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-on-surface-variant">
                          Loading accounts...
                        </td>
                      </tr>
                    ) : users.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-on-surface-variant">
                          No matching user accounts.
                        </td>
                      </tr>
                    ) : (
                      users.map((u) => (
                        <tr key={u.id} className="hover:bg-surface-container-low/60 transition-colors">
                          <td className="px-4 py-3">
                            <p className="font-medium text-on-surface">{u.name || 'Unnamed User'}</p>
                            <p className="text-[11px] font-mono text-on-surface-variant">{u.email}</p>
                          </td>
                          <td className="px-4 py-3">
                            {u.tenant ? (
                              <Link
                                href={`/super-admin/tenants/${u.tenant.id}`}
                                className="text-primary hover:underline font-medium"
                              >
                                {u.tenant.name}
                              </Link>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <Badge tone={u.role === 'SUPER_ADMIN' ? 'info' : 'neutral'} size="sm">
                              {u.role}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            {u.isDemo ? (
                              <Badge tone="info" size="sm">
                                <Sparkles className="size-3" /> Demo Bypass
                              </Badge>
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
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={() => {
                                  setPasswordTarget(u);
                                  setNewPassword('');
                                }}
                              >
                                <KeyRound className="size-3" />
                                <span>Password</span>
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon-xs"
                                onClick={() => setUserToDelete(u)}
                                className="text-danger hover:bg-danger-soft"
                              >
                                <Trash2 className="size-3.5" />
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          </div>
        )}
      </div>

      {/* Standard Plan Complimentary Grant Modal */}
      <ComplimentaryGrantModal
        open={Boolean(grantTarget)}
        onOpenChange={(v) => !v && setGrantTarget(null)}
        tenant={grantTarget}
      />

      {/* Delete Business Confirmation */}
      <ConfirmModal
        isOpen={Boolean(tenantToDelete)}
        onClose={() => setTenantToDelete(null)}
        onConfirm={() => tenantToDelete && deleteTenantMutation.mutate(tenantToDelete.id)}
        title="Delete Business Workspace"
        description={`Permanently delete "${tenantToDelete?.name}" and all visits, customers, queues, and invoices? This action cannot be undone.`}
        confirmText="Delete Permanently"
        variant="danger"
        isLoading={deleteTenantMutation.isPending}
      />

      {/* Provision User Modal */}
      <Dialog open={showAddUser} onOpenChange={setShowAddUser} size="md" flush>
        <DialogHeader onClose={() => setShowAddUser(false)}>
          <DialogTitle>Provision User Account</DialogTitle>
          <DialogDescription>Create an owner, staff, or demo evaluator account for a tenant workspace.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <Field label="Target Business" required>
            <Select
              value={newUserForm.tenantId}
              onValueChange={(v) => setNewUserForm((f) => ({ ...f, tenantId: v || '' }))}
              placeholder="Select workspace"
            >
              {tenants.map((t) => (
                <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label="Full Name">
              <Input
                value={newUserForm.name}
                onChange={(e) => setNewUserForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Jane Doe"
              />
            </Field>
            <Field label="Role" required>
              <Select
                value={newUserForm.role}
                onValueChange={(v) => setNewUserForm((f) => ({ ...f, role: v || 'OWNER' }))}
              >
                <SelectItem value="OWNER">Owner</SelectItem>
                <SelectItem value="ADMIN">Admin</SelectItem>
                <SelectItem value="STAFF">Staff</SelectItem>
              </Select>
            </Field>
          </div>
          <Field label="Email Address" required>
            <Input
              type="email"
              value={newUserForm.email}
              onChange={(e) => setNewUserForm((f) => ({ ...f, email: e.target.value }))}
              placeholder="owner@business.com"
            />
          </Field>
          <Field label="Initial Password (Optional for OTP accounts)">
            <Input
              type="password"
              value={newUserForm.password}
              onChange={(e) => setNewUserForm((f) => ({ ...f, password: e.target.value }))}
              placeholder="Min 8 characters"
            />
          </Field>
          <div className="flex items-center justify-between rounded-lg border border-border bg-surface-container-low px-3 py-2">
            <span className="text-xs text-on-surface">Enable Demo OTP Bypass (123456)</span>
            <input
              type="checkbox"
              checked={newUserForm.isDemo}
              onChange={(e) => setNewUserForm((f) => ({ ...f, isDemo: e.target.checked }))}
              className="size-4 accent-primary cursor-pointer"
            />
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setShowAddUser(false)}>Cancel</Button>
          <Button
            disabled={!newUserForm.tenantId || !newUserForm.email}
            loading={createUserMutation.isPending}
            onClick={() => createUserMutation.mutate(newUserForm)}
          >
            Create User
          </Button>
        </DialogFooter>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={Boolean(passwordTarget)} onOpenChange={(v) => !v && setPasswordTarget(null)} size="sm" flush>
        <DialogHeader onClose={() => setPasswordTarget(null)}>
          <DialogTitle>Reset Password</DialogTitle>
          <DialogDescription>{passwordTarget?.email}</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <Field label="New Password" required>
            <Input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password"
            />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => setPasswordTarget(null)}>Cancel</Button>
          <Button
            disabled={newPassword.trim().length < 6}
            loading={resetPasswordMutation.isPending}
            onClick={() =>
              passwordTarget &&
              resetPasswordMutation.mutate({ id: passwordTarget.id, password: newPassword.trim() })
            }
          >
            Update Password
          </Button>
        </DialogFooter>
      </Dialog>

      <ConfirmModal
        isOpen={Boolean(userToDelete)}
        onClose={() => setUserToDelete(null)}
        onConfirm={() => userToDelete && deleteUserMutation.mutate(userToDelete.id)}
        title="Delete User Account"
        description={`Remove access for "${userToDelete?.email}"?`}
        confirmText="Delete User"
        variant="danger"
        isLoading={deleteUserMutation.isPending}
      />
    </SuperAdminLayout>
  );
}
