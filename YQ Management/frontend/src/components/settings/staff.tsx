import React, { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import {
  Plus,
  Trash2,
  Shield,
  User as UserIcon,
  AlertTriangle,
  RotateCcw,
  CheckCircle,
  Clock,
  MapPin,
  Briefcase,
  LayoutDashboard,
} from 'lucide-react';
import { useAuth } from '../AuthContext';
import { useRouter } from 'next/router';
import { toast } from 'sonner';
import { InviteMemberModal } from '../modals/InviteMemberModal';
import { UserPermissionsModal } from '../modals/UserPermissionsModal';
import { JoinWorkspaceModal } from '../modals/JoinWorkspaceModal';
import { ConfirmModal } from '../modals/ConfirmModal';
import { usePlan } from '../../hooks/usePlan';
import { QuotaWarningBanner } from '../QuotaWarningBanner';
import {
  Badge,
  Button,
  EmptyState,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Spinner,
  Tabs,
  fieldBase,
} from '@/components/ui';
import { cn } from '@/lib/utils';

export type Member = {
  id: string;
  email?: string;
  name?: string;
  phone?: string;
  description?: string;
  title?: string;
  color?: string;
  role: string;
  status?: 'ACTIVE' | 'SUSPENDED' | 'INVITED' | 'EXPIRED' | 'INACTIVE' | string;
  membershipId?: string | null;
  membershipScope?: 'ALL_BRANCHES' | 'SELECTED' | null;
  code?: string;
  isInvite?: boolean;
  expiresAt?: string;
  isOwner?: boolean;
  isKioskOnly?: boolean;
  staffId?: string | null;
  deskToken?: string | null;
  services?: { id: string; name: string }[];
  location?: { id: string; name: string } | null;
  capacity?: number;
  allowedLocationIds?: string[];
  allowedServiceIds?: string[];
  allowedPages?: string[];
};

const ROLE_LABELS: Record<
  string,
  { label: string; color: string; tone: 'warning' | 'info' | 'danger' | 'neutral' | 'success' }
> = {
  OWNER: { label: 'Owner', color: '#D97706', tone: 'warning' },
  ADMIN: { label: 'Admin', color: '#1571FF', tone: 'info' },
  SUPER_ADMIN: { label: 'Super Admin', color: '#DC2626', tone: 'danger' },
  MANAGER: { label: 'Manager (Front Desk)', color: '#0891B2', tone: 'neutral' },
  STAFF: { label: 'Staff Specialist', color: '#047857', tone: 'success' },
};

const STATUS_CONFIG: Record<
  string,
  { label: string; icon: React.ReactNode; tone: 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  ACTIVE: { label: 'Active', icon: <CheckCircle className="size-3" />, tone: 'success' },
  SUSPENDED: { label: 'Suspended', icon: <AlertTriangle className="size-3" />, tone: 'danger' },
  INVITED: { label: 'Invite Pending', icon: <Clock className="size-3" />, tone: 'warning' },
  EXPIRED: { label: 'Invite Expired', icon: <AlertTriangle className="size-3" />, tone: 'danger' },
  INACTIVE: { label: 'Inactive', icon: null, tone: 'neutral' },
};

function MemberAvatar({
  name,
  email,
  role,
  color,
  isOwner,
}: {
  name?: string;
  email?: string;
  role: string;
  color?: string;
  isOwner?: boolean;
}) {
  const displayName = name || email || '?';
  const initial = displayName.charAt(0).toUpperCase();
  const cfg = ROLE_LABELS[role] || { color: '#64748B' };
  return (
    <div className="relative shrink-0">
      <div
        className="flex size-9 items-center justify-center rounded-lg text-xs font-semibold text-white"
        style={{ backgroundColor: color || cfg.color || '#64748B' }}
      >
        {initial}
      </div>
      {isOwner && (
        <div className="absolute -bottom-1 -right-1 flex size-4 items-center justify-center rounded-full bg-amber-500 ring-2 ring-card">
          <Shield className="size-2.5 text-white" />
        </div>
      )}
    </div>
  );
}

export default function StaffDirectory() {
  const router = useRouter();
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [filterRole, setFilterRole] = useState<'all' | 'admin' | 'manager' | 'staff' | 'invited' | 'suspended'>('all');
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const urlInviteOpen = router.query.modal === 'invite';
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [memberToDelete, setMemberToDelete] = useState<Member | null>(null);
  const [memberToSuspend, setMemberToSuspend] = useState<{ member: Member; action: 'suspend' | 'reactivate' } | null>(null);
  const [permissionsModalOpen, setPermissionsModalOpen] = useState(false);
  const [userToEdit, setUserToEdit] = useState<Member | null>(null);
  const [modalInitialStep, setModalInitialStep] = useState<1 | 2 | 3>(2);

  const plan = usePlan();
  const maxStaff = plan.limits?.maxMembers ?? 2;

  const isAdmin = user?.role === 'OWNER' || user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN';

  React.useEffect(() => {
    if (user && !isAdmin) {
      router.push('/dashboard');
    }
  }, [user, router, isAdmin]);

  const { data: members = [], isLoading } = useQuery<Member[]>({
    queryKey: ['staff'],
    queryFn: () => fetchApi('/users') as Promise<Member[]>,
    enabled: !!isAdmin,
    staleTime: 30000,
  });

  const { data: tenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me').catch(() => null),
  });

  const { data: locations = [] } = useQuery<{ id: string; name: string }[]>({
    queryKey: ['locations'],
    queryFn: async () => (await fetchApi<{ id: string; name: string }[]>('/location')) ?? [],
    enabled: !!isAdmin,
    staleTime: 60_000,
  });
  const locationNameById = useMemo(
    () => new Map(locations.map((l) => [l.id, l.name])),
    [locations],
  );

  const deskTemplates: AnyFixMe[] = tenant?.staffViewLayout?.templates || [];
  const assignments: Record<string, string> = tenant?.staffViewLayout?.assignments || {};

  const deleteMember = useMutation({
    mutationFn: (id: string) => fetchApi(`/users/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
      queryClient.invalidateQueries({ queryKey: ['staffList'] });
      queryClient.invalidateQueries({ queryKey: ['memberships'] });
      toast.success('Removed successfully');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to remove'),
  });

  const statusMutation = useMutation({
    mutationFn: ({ membershipId, action }: { membershipId: string; action: 'suspend' | 'reactivate' }) =>
      fetchApi(`/memberships/${membershipId}/${action}`, { method: 'POST' }),
    onSuccess: (_data, vars) => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
      queryClient.invalidateQueries({ queryKey: ['memberships'] });
      toast.success(vars.action === 'suspend' ? 'Member access suspended' : 'Member reactivated');
    },
    onError: (e: Error) => toast.error(e.message || 'Could not update member status'),
  });

  const resendMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/users/resend-invite/${id}`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
      toast.success('Invitation renewed with fresh timer!');
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to resend'),
  });

  const assignTemplateMutation = useMutation({
    mutationFn: async ({
      staffId,
      userId,
      templateId,
    }: {
      staffId: string;
      userId?: string;
      templateId: string;
    }) => {
      await fetchApi('/tenant/me/staff-view/assignment', {
        method: 'PATCH',
        body: JSON.stringify({
          staffId,
          userId,
          templateId: templateId || null,
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant', 'me'] });
      toast.success('Station layout updated');
    },
    onError: (e: AnyFixMe) => toast.error(e?.message || 'Failed to assign station layout'),
  });

  const handleOpenModal = (member: Member, step: 1 | 2 | 3 = 2) => {
    setUserToEdit(member);
    setModalInitialStep(step);
    setPermissionsModalOpen(true);
  };

  const filteredMembers = useMemo(() => {
    return members.filter((m) => {
      if (filterRole === 'admin')
        return m.role === 'ADMIN' || m.role === 'OWNER' || m.role === 'SUPER_ADMIN';
      if (filterRole === 'manager') return m.role === 'MANAGER';
      if (filterRole === 'staff') return m.role === 'STAFF';
      if (filterRole === 'invited') return m.isInvite;
      if (filterRole === 'suspended') return m.status === 'SUSPENDED';
      return true;
    });
  }, [members, filterRole]);

  const counts = useMemo(
    () => ({
      all: members.length,
      admin: members.filter(
        (m) => m.role === 'ADMIN' || m.role === 'OWNER' || m.role === 'SUPER_ADMIN',
      ).length,
      manager: members.filter((m) => m.role === 'MANAGER').length,
      staff: members.filter((m) => m.role === 'STAFF').length,
      invited: members.filter((m) => m.isInvite).length,
      suspended: members.filter((m) => m.status === 'SUSPENDED').length,
    }),
    [members],
  );

  const myOwnership = members.find((m) => m.id === user?.userId && m.isOwner);
  const atSeatLimit = maxStaff > 0 && members.length >= maxStaff;

  const filterItems = [
    { id: 'all' as const, label: 'All Members', badge: <Badge tone="neutral" size="sm">{counts.all}</Badge> },
    { id: 'staff' as const, label: 'On-Ground Staff', badge: <Badge tone="neutral" size="sm">{counts.staff}</Badge> },
    { id: 'manager' as const, label: 'Front Desk', badge: <Badge tone="neutral" size="sm">{counts.manager}</Badge> },
    { id: 'admin' as const, label: 'Admins & Owners', badge: <Badge tone="neutral" size="sm">{counts.admin}</Badge> },
    ...(counts.invited > 0
      ? [{ id: 'invited' as const, label: 'Pending Invites', badge: <Badge tone="warning" size="sm">{counts.invited}</Badge> }]
      : []),
    ...(counts.suspended > 0
      ? [{ id: 'suspended' as const, label: 'Suspended', badge: <Badge tone="danger" size="sm">{counts.suspended}</Badge> }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <SectionCard>
        <SectionCardHeader
          icon={<Shield className="text-primary" strokeWidth={1.75} />}
          title="Have an Invite Code?"
          description="Join an existing organization with an 8-character invite code provided by a workspace administrator."
          actions={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsJoinModalOpen(true)}
            >
              Join Workspace
            </Button>
          }
        />
      </SectionCard>

      <SectionCard>
        <SectionCardHeader
          icon={<UserIcon strokeWidth={1.75} />}
          title="Workspace Members & On-Ground Staff"
          description="Manage administrators, reception managers, specialists, and station desk templates."
          actions={
            <div className="flex flex-wrap items-center gap-2.5">
              <Badge tone={atSeatLimit ? 'warning' : 'neutral'} size="sm" className="tabular-nums">
                {members.length} / {maxStaff > 0 ? maxStaff : '∞'} seats
              </Badge>
              <Button
                type="button"
                size="sm"
                onClick={() => setIsInviteModalOpen(true)}
                disabled={atSeatLimit}
              >
                <Plus className="size-3.5" />
                Add Team Member
              </Button>
            </div>
          }
        />

        <SectionCardBody className="space-y-4">
          <QuotaWarningBanner
            resourceType="staff"
            frozenCount={plan.frozenCounts?.members || 0}
            limit={maxStaff}
          />

          <Tabs
            variant="pills"
            aria-label="Filter team members"
            value={filterRole}
            onChange={setFilterRole}
            items={filterItems}
          />

          {isLoading ? (
            <div className="flex justify-center py-12">
              <Spinner />
            </div>
          ) : filteredMembers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-surface-container-low/40">
              <EmptyState
                icon={<UserIcon />}
                title="No team members match this filter"
                description="Invite new team members or switch the active role filter."
              />
            </div>
          ) : (
            <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
              {filteredMembers.map((member) => {
                const isSelf = member.id === user?.userId;
                const staffId = member.staffId || member.id;
                const assignedTemplateId = assignments[staffId] || assignments[member.id];
                const roleCfg = ROLE_LABELS[member.role] || {
                  label: member.role,
                  tone: 'neutral' as const,
                };
                const statusCfg = STATUS_CONFIG[member.status || 'ACTIVE'] || {
                  label: member.status || 'Active',
                  icon: null,
                  tone: 'neutral' as const,
                };

                return (
                  <div
                    key={member.id}
                    className="flex flex-col justify-between gap-4 bg-card p-4 transition-colors hover:bg-surface-container-low/50 lg:flex-row lg:items-center"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <MemberAvatar
                        name={member.name}
                        email={member.email}
                        role={member.role}
                        color={member.color}
                        isOwner={member.isOwner}
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-sm font-medium text-on-surface">
                            {member.name || member.email || 'Team Specialist'}
                          </span>
                          {isSelf && (
                            <span className="text-[11px] font-medium text-primary">(you)</span>
                          )}
                          <Badge tone={roleCfg.tone} size="sm">
                            {roleCfg.label}
                          </Badge>
                          <Badge tone={statusCfg.tone} size="sm">
                            {statusCfg.icon}
                            {statusCfg.label}
                          </Badge>
                          {member.isKioskOnly && (
                            <Badge tone="neutral" size="sm">
                              Kiosk Station
                            </Badge>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-on-surface-variant">
                          {member.email && <span className="font-mono">{member.email}</span>}
                          {member.title && <span className="font-medium">{member.title}</span>}
                          {!member.isInvite && !member.isKioskOnly && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="size-3" />
                              {member.role === 'OWNER' ||
                              member.role === 'ADMIN' ||
                              member.role === 'SUPER_ADMIN' ||
                              member.membershipScope === 'ALL_BRANCHES' ||
                              !(member.allowedLocationIds && member.allowedLocationIds.length > 0)
                                ? 'All branches'
                                : member.allowedLocationIds
                                    .map((id) => locationNameById.get(id) || 'Branch')
                                    .slice(0, 2)
                                    .join(', ') +
                                  (member.allowedLocationIds.length > 2
                                    ? ` +${member.allowedLocationIds.length - 2}`
                                    : '')}
                            </span>
                          )}
                          {member.isKioskOnly && member.location && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="size-3" />
                              {member.location.name}
                            </span>
                          )}
                        </div>

                        {member.services && member.services.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <Briefcase className="size-3 text-outline" />
                            {member.services.map((srv) => (
                              <Badge key={srv.id} tone="neutral" size="sm">
                                {srv.name}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
                      {member.role === 'STAFF' && deskTemplates.length > 0 && (
                        <div className="inline-flex items-center gap-1.5">
                          <LayoutDashboard className="size-3.5 text-outline" />
                          <select
                            value={assignedTemplateId || ''}
                            onChange={(e) =>
                              assignTemplateMutation.mutate({
                                staffId,
                                userId: member.id,
                                templateId: e.target.value,
                              })
                            }
                            aria-label="Station layout template"
                            className={cn(fieldBase, 'h-8 w-auto cursor-pointer py-1 text-xs')}
                          >
                            <option value="">Default Station Layout</option>
                            {deskTemplates.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {member.isInvite && (
                        <div className="flex items-center gap-1.5">
                          {(member.status === 'EXPIRED' || member.status === 'INVITED') && (
                            <Button
                              type="button"
                              size="xs"
                              variant={member.status === 'EXPIRED' ? 'default' : 'outline'}
                              onClick={() => resendMutation.mutate(member.id)}
                              loading={resendMutation.isPending}
                            >
                              <RotateCcw className="size-3" />
                              Resend
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => setMemberToDelete(member)}
                            aria-label="Cancel invitation"
                            className="text-outline hover:bg-danger-soft hover:text-danger"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      )}

                      {!member.isInvite && (
                        <div className="flex items-center gap-1">
                          {isAdmin && !member.isOwner && !member.isKioskOnly && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => handleOpenModal(member, 2)}
                              title="Manage Permissions & Branch Scope"
                            >
                              <Shield className="size-3.5 text-primary" />
                            </Button>
                          )}
                          {isAdmin && !isSelf && !member.isOwner && !member.isKioskOnly && member.membershipId && (
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              disabled={statusMutation.isPending}
                              onClick={() =>
                                setMemberToSuspend({
                                  member,
                                  action: member.status === 'SUSPENDED' ? 'reactivate' : 'suspend',
                                })
                              }
                            >
                              {member.status === 'SUSPENDED' ? 'Reactivate' : 'Suspend'}
                            </Button>
                          )}
                          {!isSelf && !member.isOwner && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-xs"
                              onClick={() => setMemberToDelete(member)}
                              title="Remove from Team"
                              className="text-outline hover:bg-danger-soft hover:text-danger"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCardBody>
      </SectionCard>

      <InviteMemberModal
        isOpen={isInviteModalOpen || urlInviteOpen}
        onClose={() => {
          setIsInviteModalOpen(false);
          if (urlInviteOpen) {
            router.replace('/dashboard/settings/team?tab=team', undefined, { shallow: true });
          }
        }}
      />

      <JoinWorkspaceModal isOpen={isJoinModalOpen} onClose={() => setIsJoinModalOpen(false)} />

      <ConfirmModal
        isOpen={!!memberToDelete}
        onClose={() => setMemberToDelete(null)}
        onConfirm={() => {
          if (memberToDelete) {
            deleteMember.mutate(memberToDelete.id);
            setMemberToDelete(null);
          }
        }}
        title={memberToDelete?.isInvite ? 'Cancel Invitation' : 'Remove Team Member'}
        description={`Are you sure you want to remove ${memberToDelete?.name || memberToDelete?.email || 'this member'}? Their desk station access and login privileges will be revoked immediately.`}
        confirmText="Remove Member"
        variant="danger"
        isLoading={deleteMember.isPending}
      />

      <ConfirmModal
        isOpen={!!memberToSuspend}
        onClose={() => setMemberToSuspend(null)}
        onConfirm={() => {
          if (memberToSuspend?.member.membershipId) {
            statusMutation.mutate({
              membershipId: memberToSuspend.member.membershipId,
              action: memberToSuspend.action,
            });
          }
          setMemberToSuspend(null);
        }}
        title={
          memberToSuspend?.action === 'suspend' ? 'Suspend member?' : 'Reactivate member?'
        }
        description={
          memberToSuspend?.action === 'suspend'
            ? `${memberToSuspend.member.name || memberToSuspend.member.email || 'This member'} will be blocked from signing in until reactivated. Their history stays intact.`
            : `${memberToSuspend?.member.name || memberToSuspend?.member.email || 'This member'} will regain access with their existing role and branch scope.`
        }
        confirmText={memberToSuspend?.action === 'suspend' ? 'Suspend' : 'Reactivate'}
        variant={memberToSuspend?.action === 'suspend' ? 'warning' : 'primary'}
        isLoading={statusMutation.isPending}
      />

      {permissionsModalOpen && userToEdit && (
        <UserPermissionsModal
          isOpen={permissionsModalOpen}
          onClose={() => {
            setPermissionsModalOpen(false);
            setUserToEdit(null);
          }}
          userToEdit={userToEdit}
          initialStep={modalInitialStep}
          isCurrentUserOwner={!!myOwnership}
          currentUserId={user?.userId}
        />
      )}
    </div>
  );
}
