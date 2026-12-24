import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  LayoutDashboard,
  Loader2,
  MapPin,
  Shield,
  ShieldAlert,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { patientRecordAccess, withPatientRecordAccess, type PatientRecordAccess } from '@/lib/clinical-grant';
import { cn } from '@/lib/utils';
import PhoneInput from '../PhoneInput';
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
  Notice,
  Switch,
  Tabs,
} from '../ui';

interface UserPermissionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  userToEdit?: AnyFixMe;
  onSuccess?: (res: AnyFixMe) => void;
  initialStep?: 1 | 2 | 3;
  isCurrentUserOwner?: boolean;
  currentUserId?: string;
}

const PATIENT_RECORD_CHOICES: { id: PatientRecordAccess; label: string }[] = [
  { id: 'none', label: 'No access' },
  { id: 'view', label: 'View' },
  { id: 'edit', label: 'View and edit' },
];

const ROLE_DEFINITIONS = [
  {
    id: 'STAFF',
    label: 'Staff',
    tone: 'success' as const,
    description:
      'Frontline team member. Access strictly limited to assigned locations, services, and core pages.',
    icon: UserIcon,
  },
  {
    id: 'MANAGER',
    label: 'Manager',
    tone: 'info' as const,
    description:
      'Operational oversight. Can view queues, manage providers, schedules, and active visits.',
    icon: Users,
  },
  {
    id: 'ADMIN',
    label: 'Admin',
    tone: 'neutral' as const,
    description:
      'Full administrative access. Can invite members, manage billing, locations, services, and all settings.',
    icon: Shield,
  },
  {
    id: 'OWNER',
    label: 'Owner',
    tone: 'warning' as const,
    description:
      'Organization owner with supreme authority over account, subscriptions, billing, and ownership transfer.',
    icon: ShieldAlert,
  },
];

export function UserPermissionsModal({
  isOpen,
  onClose,
  userToEdit,
  onSuccess,
  initialStep,
  isCurrentUserOwner = false,
  currentUserId,
}: UserPermissionsModalProps) {
  const queryClient = useQueryClient();

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [description, setDescription] = useState('');
  const [role, setRole] = useState<'STAFF' | 'MANAGER' | 'ADMIN' | 'OWNER'>('STAFF');
  const [allowedLocationIds, setAllowedLocationIds] = useState<string[]>([]);
  const [allowedServiceIds, setAllowedServiceIds] = useState<string[]>([]);
  const [allowedPages, setAllowedPages] = useState<string[]>([]);
  const [allowWorkspaceSettings, setAllowWorkspaceSettings] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(2);

  const [confirmModalData, setConfirmModalData] = useState<{
    isOpen: boolean;
    type: 'ROLE_CHANGE' | 'TRANSFER_OWNERSHIP';
    targetRole?: string;
    warningText: string;
  } | null>(null);
  const [confirmInputText, setConfirmInputText] = useState('');

  // Refill the form when the dialog is given another user or reopened.
  const [filledFor, setFilledFor] = useState<unknown[]>([]);
  const fillKey = [userToEdit, isOpen, initialStep];
  if (fillKey.some((value, i) => i >= filledFor.length || value !== filledFor[i])) {
    setFilledFor(fillKey);
    if (userToEdit) {
      setEmail(userToEdit.email || '');
      setName(userToEdit.name || '');
      setPhone(userToEdit.phone || '');
      setDescription(userToEdit.description || '');
      setRole((userToEdit.role as 'STAFF' | 'MANAGER' | 'ADMIN' | 'OWNER') || 'STAFF');
      setAllowedLocationIds(userToEdit.allowedLocationIds || []);
      setAllowedServiceIds(userToEdit.allowedServiceIds || []);
      const rawPages: string[] = userToEdit.allowedPages || [];
      const normalized = rawPages.map((p: string) => {
        if (p === 'customers') return 'people';
        if (p === 'service-flow') return 'journeys';
        return p;
      });
      setAllowedPages(normalized);
      setAllowWorkspaceSettings(
        userToEdit.allowedPages?.some((p: string) => p.startsWith('settings-')) || false,
      );
      setStep(initialStep || 2);
    } else {
      setEmail('');
      setName('');
      setPhone('');
      setDescription('');
      setRole('STAFF');
      setAllowedLocationIds([]);
      setAllowedServiceIds([]);
      setAllowedPages(['queues', 'service-desk', 'people']);
      setAllowWorkspaceSettings(false);
      setStep(1);
    }
  }

  const { data: locations = [] } = useQuery({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location'),
    enabled: isOpen,
  });

  const { data: services = [] } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service'),
    enabled: isOpen,
  });

  const corePages = [
    { id: 'queues', label: 'Queues' },
    { id: 'service-desk', label: 'Service Desk' },
    { id: 'my-desk', label: 'My Desk' },
    { id: 'appointments', label: 'Appointments' },
    { id: 'journeys', label: 'Journeys' },
    { id: 'inbox', label: 'Inbox' },
    { id: 'people', label: 'People' },
    { id: 'analytics', label: 'Analytics' },
    { id: 'check-in', label: 'Scanner' },
  ];

  const flowOperations = [
    { id: 'flow:advance', label: 'Advance Steps', description: 'Mark a step as completed' },
    {
      id: 'flow:skip',
      label: 'Skip Optional Steps',
      description: 'Skip an optional step on behalf of the customer',
    },
    {
      id: 'flow:revert',
      label: 'Revert Skipped Steps',
      description: 'Undo a skip and return a step to active',
    },
    {
      id: 'flow:redeem',
      label: 'Redeem Entitlements',
      description: 'Scan and redeem collection/entitlement steps',
    },
  ];

  const settingsPages = [
    { id: 'settings-workspace', label: 'Workspace & Identity' },
    { id: 'settings-billing', label: 'Qmova Plan & Billing' },
    { id: 'settings-team', label: 'Team & Security' },
    { id: 'settings-members', label: 'Members & Branch Access' },
    { id: 'settings-sso', label: 'Single Sign-On (SSO)' },
    { id: 'settings-operations', label: 'Operations' },
    { id: 'settings-integrations', label: 'Integrations & Comms' },
    { id: 'settings-payments', label: 'Customer Payments & Tax' },
    { id: 'settings-staff-view', label: 'Staff View & My-Desk' },
  ];

  const handleClose = () => {
    setConfirmModalData(null);
    setConfirmInputText('');
    onClose();
  };

  const createMutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      fetchApi('/users', { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
      toast.success('User invited successfully');
      if (onSuccess) onSuccess(res);
      handleClose();
    },
    onError: (e: Error) => toast.error(e.message || 'Error inviting user'),
  });

  const updateMutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      fetchApi(`/users/${userToEdit.id}/permissions`, {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
      toast.success('Permissions updated successfully');
      if (onSuccess) onSuccess(res);
      handleClose();
    },
    onError: (e: Error) => toast.error(e.message || 'Error updating user'),
  });

  const transferOwnershipMutation = useMutation({
    mutationFn: (targetUserId: string) =>
      fetchApi(`/users/${targetUserId}/transfer-ownership`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
      toast.success('Ownership transferred successfully!');
      handleClose();
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to transfer ownership'),
  });

  const handleSavePermissions = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!email && !userToEdit) return;

    if (userToEdit && role !== userToEdit.role) {
      setConfirmModalData({
        isOpen: true,
        type: 'ROLE_CHANGE',
        targetRole: role,
        warningText: `You are changing ${userToEdit.email}'s role from ${userToEdit.role} to ${role}.`,
      });
      return;
    }

    const payload = {
      email,
      name,
      phone,
      description,
      role,
      allowedLocationIds,
      allowedServiceIds,
      allowedPages,
    };

    if (userToEdit && !userToEdit.isInvite) {
      updateMutation.mutate(payload);
    } else {
      createMutation.mutate(payload);
    }
  };

  const handleExecuteConfirmedAction = () => {
    if (!confirmModalData) return;

    if (confirmModalData.type === 'TRANSFER_OWNERSHIP') {
      transferOwnershipMutation.mutate(userToEdit.id);
    } else if (confirmModalData.type === 'ROLE_CHANGE') {
      updateMutation.mutate({
        email,
        name,
        phone,
        description,
        role: confirmModalData.targetRole || role,
        allowedLocationIds,
        allowedServiceIds,
        allowedPages,
      });
    }
  };

  const toggleSelection = (
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    list: string[],
    id: string,
  ) => {
    if (list.includes(id)) {
      setter(list.filter((item) => item !== id));
    } else {
      setter([...list, id]);
    }
  };

  const isCorePage = (id: string) => corePages.some((p) => p.id === id);
  const isGlobalRole = (role as string) === 'SUPER_ADMIN' || role === 'OWNER' || role === 'ADMIN';
  const isEditingExisting = !!userToEdit;
  const isTargetOwner = userToEdit?.role === 'OWNER';
  const canTransfer =
    isCurrentUserOwner &&
    isEditingExisting &&
    !isTargetOwner &&
    userToEdit?.id !== currentUserId;

  return (
    <>
      <Dialog
        open={isOpen}
        onOpenChange={(open) => {
          if (!open) handleClose();
        }}
        size="lg"
        flush
      >
        <DialogHeader onClose={handleClose}>
          <div>
            <DialogTitle>
              {isEditingExisting ? 'Edit Permissions & Role' : 'Invite New Team Member'}
            </DialogTitle>
            {isEditingExisting && (
              <DialogDescription className="mt-0.5">
                {email || userToEdit.email} • Current Role:{' '}
                <strong className="text-primary">{userToEdit.role}</strong>
              </DialogDescription>
            )}
          </div>
        </DialogHeader>

        <div className="shrink-0 border-b border-border bg-surface-container-low px-5 py-2.5">
          <Tabs
            variant="pills"
            aria-label="User permissions steps"
            value={String(step) as '1' | '2' | '3'}
            onChange={(val) => setStep(Number(val) as 1 | 2 | 3)}
            items={[
              { id: '1', label: '1. Profile & Info' },
              { id: '2', label: '2. Permissions & Scope' },
              { id: '3', label: '3. Role & Access Level' },
            ]}
          />
        </div>

        <DialogBody className="space-y-5">
          {step === 1 && (
            <div className="space-y-4">
              <Field label="Email Address" required>
                <Input
                  type="email"
                  value={email}
                  disabled={isEditingExisting}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </Field>

              <Field label="Full Name">
                <Input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Jane Doe"
                />
              </Field>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Phone Number">
                  <div className="flex h-9 items-center overflow-hidden rounded-lg border border-input bg-surface-container-lowest px-3 transition-colors focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/25">
                    <PhoneInput
                      value={phone}
                      onChange={setPhone}
                      placeholder="+123456789"
                      className="w-full text-sm text-on-surface"
                    />
                  </div>
                </Field>

                <Field label="Staff Designation / Title">
                  <Input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Senior Receptionist"
                  />
                </Field>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-border bg-surface-container-low p-4">
                <div>
                  <div className="text-[11px] font-medium text-on-surface-variant">
                    Current Assigned Role
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-on-surface">{role}</div>
                </div>
                <Button type="button" variant="outline" size="xs" onClick={() => setStep(3)}>
                  Manage Role in Step 3 →
                </Button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-5">
              {isGlobalRole && (
                <Notice tone="info" icon={<Shield />} className="text-xs">
                  <strong>{role} Role Active:</strong> Admins and Owners have global access across
                  all locations, services, and pages. Fine-grained restrictions apply when set to
                  Staff or Manager in Step 3.
                </Notice>
              )}

              <div>
                <div className="mb-2.5 flex items-center justify-between">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                    <MapPin className="size-3.5 text-primary" /> Allowed Locations
                  </h4>
                  {locations.length > 0 && (
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setAllowedLocationIds(locations.map((l: AnyFixMe) => l.id))
                        }
                        className="cursor-pointer font-medium text-primary hover:underline"
                      >
                        Select All
                      </button>
                      <span className="text-on-surface-variant">•</span>
                      <button
                        type="button"
                        onClick={() => setAllowedLocationIds([])}
                        className="cursor-pointer text-on-surface-variant hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>
                {locations.length === 0 ? (
                  <p className="text-xs text-on-surface-variant">No locations configured yet.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {locations.map((loc: AnyFixMe) => (
                      <label
                        key={loc.id}
                        className={cn(
                          'flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 transition-colors',
                          allowedLocationIds.includes(loc.id)
                            ? 'border-primary/50 bg-info-soft/40'
                            : 'border-border bg-surface-container-low hover:bg-surface-container',
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={allowedLocationIds.includes(loc.id)}
                          onChange={() =>
                            toggleSelection(setAllowedLocationIds, allowedLocationIds, loc.id)
                          }
                          className="size-4 rounded border-input accent-primary"
                        />
                        <span className="truncate text-xs font-medium text-on-surface">
                          {loc.name}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="mb-2.5 flex items-center justify-between">
                  <h4 className="text-xs font-semibold text-on-surface">Allowed Services</h4>
                  {services.length > 0 && (
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setAllowedServiceIds(services.map((s: AnyFixMe) => s.id))
                        }
                        className="cursor-pointer font-medium text-primary hover:underline"
                      >
                        Select All
                      </button>
                      <span className="text-on-surface-variant">•</span>
                      <button
                        type="button"
                        onClick={() => setAllowedServiceIds([])}
                        className="cursor-pointer text-on-surface-variant hover:underline"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>
                {services.length === 0 ? (
                  <p className="text-xs text-on-surface-variant">No services configured yet.</p>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {services.map((svc: AnyFixMe) => (
                      <label
                        key={svc.id}
                        className={cn(
                          'flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 transition-colors',
                          allowedServiceIds.includes(svc.id)
                            ? 'border-primary/50 bg-info-soft/40'
                            : 'border-border bg-surface-container-low hover:bg-surface-container',
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={allowedServiceIds.includes(svc.id)}
                          onChange={() =>
                            toggleSelection(setAllowedServiceIds, allowedServiceIds, svc.id)
                          }
                          className="size-4 rounded border-input accent-primary"
                        />
                        <span className="truncate text-xs font-medium text-on-surface">
                          {svc.name}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="mb-2.5 flex items-center justify-between">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold text-on-surface">
                    <LayoutDashboard className="size-3.5 text-primary" /> Core Pages
                  </h4>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setAllowedPages([...allowedPages.filter((id) => !isCorePage(id)), ...corePages.map((p) => p.id)])}
                      className="cursor-pointer font-medium text-primary hover:underline"
                    >
                      Select All
                    </button>
                    <span className="text-on-surface-variant">•</span>
                    <button
                      type="button"
                      onClick={() => setAllowedPages(allowedPages.filter((id) => !isCorePage(id)))}
                      className="cursor-pointer text-on-surface-variant hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {corePages.map((page) => (
                    <label
                      key={page.id}
                      className={cn(
                        'flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 transition-colors',
                        allowedPages.includes(page.id)
                          ? 'border-primary/50 bg-info-soft/40'
                          : 'border-border bg-surface-container-low hover:bg-surface-container',
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={allowedPages.includes(page.id)}
                        onChange={() => toggleSelection(setAllowedPages, allowedPages, page.id)}
                        className="size-4 rounded border-input accent-primary"
                      />
                      <span className="text-xs font-medium text-on-surface">{page.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <fieldset>
                <legend className="text-xs font-semibold text-on-surface">Patient records</legend>
                <p className="mb-2.5 mt-0.5 text-xs text-on-surface-variant">
                  Notes, prescriptions and allergies. People with a clinical job title, such as nurse or doctor, always
                  have access.
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {PATIENT_RECORD_CHOICES.map((choice) => {
                    const checked = patientRecordAccess(allowedPages) === choice.id;
                    return (
                      <label
                        key={choice.id}
                        className={cn(
                          'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border p-3 transition-colors',
                          checked
                            ? 'border-primary/50 bg-info-soft/40'
                            : 'border-border bg-surface-container-low hover:bg-surface-container',
                        )}
                      >
                        <input
                          type="radio"
                          name="patient-records"
                          checked={checked}
                          onChange={() => setAllowedPages(withPatientRecordAccess(allowedPages, choice.id))}
                          className="size-4 border-input accent-primary"
                        />
                        <span className="text-xs font-medium text-on-surface">{choice.label}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div>
                <h4 className="text-xs font-semibold text-on-surface">Service Flow Operations</h4>
                <p className="mb-2.5 mt-0.5 text-xs text-on-surface-variant">
                  Control which step actions this staff member can perform on active visits.
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {flowOperations.map((op) => (
                    <label
                      key={op.id}
                      className={cn(
                        'flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors',
                        allowedPages.includes(op.id)
                          ? 'border-primary/50 bg-info-soft/40'
                          : 'border-border bg-surface-container-low hover:bg-surface-container',
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={allowedPages.includes(op.id)}
                        onChange={() => toggleSelection(setAllowedPages, allowedPages, op.id)}
                        className="mt-0.5 size-4 shrink-0 rounded border-input accent-primary"
                      />
                      <div>
                        <div className="text-xs font-semibold text-on-surface">{op.label}</div>
                        <div className="mt-0.5 text-[11px] text-on-surface-variant">
                          {op.description}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2.5 flex items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-semibold text-on-surface">
                      Workspace Settings Access
                    </h4>
                    <p className="text-xs text-on-surface-variant">
                      Grant permission to view and edit system settings modules.
                    </p>
                  </div>
                  <Switch
                    checked={allowWorkspaceSettings}
                    aria-label="Enable Workspace Settings Access"
                    onCheckedChange={(isChecked) => {
                      setAllowWorkspaceSettings(isChecked);
                      if (!isChecked) {
                        setAllowedPages(allowedPages.filter((p) => !p.startsWith('settings-')));
                      }
                    }}
                  />
                </div>
                {allowWorkspaceSettings && (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {settingsPages.map((page) => (
                      <label
                        key={page.id}
                        className={cn(
                          'flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 transition-colors',
                          allowedPages.includes(page.id)
                            ? 'border-primary/50 bg-info-soft/40'
                            : 'border-border bg-surface-container-low hover:bg-surface-container',
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={allowedPages.includes(page.id)}
                          onChange={() => toggleSelection(setAllowedPages, allowedPages, page.id)}
                          className="size-4 rounded border-input accent-primary"
                        />
                        <span className="text-xs font-medium text-on-surface">{page.label}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h4 className="text-sm font-semibold text-on-surface">Role &amp; Privilege Level</h4>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  Choose the organizational role for this team member. Changing roles affects
                  operational boundaries across the workspace.
                </p>
              </div>

              <div className="space-y-2.5">
                {ROLE_DEFINITIONS.filter((r) => r.id !== 'OWNER').map((r) => {
                  const isSelected = role === r.id;
                  const Icon = r.icon;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setRole(r.id as 'STAFF' | 'MANAGER' | 'ADMIN' | 'OWNER')}
                      className={cn(
                        'w-full cursor-pointer rounded-xl border p-3.5 text-left transition-colors',
                        isSelected
                          ? 'border-primary bg-info-soft/40'
                          : 'border-border bg-surface-container-low hover:border-primary/30',
                      )}
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-info-soft text-primary">
                          <Icon className="size-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-on-surface">{r.label}</span>
                            <Badge tone={r.tone} size="sm">
                              {r.id}
                            </Badge>
                            {isSelected && <Check className="ml-auto size-4 text-primary" />}
                          </div>
                          <p className="mt-1 text-xs text-on-surface-variant">{r.description}</p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {isTargetOwner && (
                <Notice
                  tone="warning"
                  icon={<ShieldAlert />}
                  title="Organization Owner"
                  className="text-xs"
                >
                  This member is the primary owner of this organization. Ownership cannot be demoted
                  directly; transfer ownership to another member instead.
                </Notice>
              )}

              {canTransfer && (
                <div className="space-y-3 rounded-xl border border-danger/25 bg-danger-soft p-4">
                  <div className="flex items-start gap-3">
                    <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-danger/10 text-danger">
                      <AlertTriangle className="size-4" />
                    </div>
                    <div>
                      <h4 className="text-sm font-semibold text-danger">
                        Transfer Organization Ownership
                      </h4>
                      <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
                        Transferring ownership grants full organizational authority and billing
                        control to <strong className="text-on-surface">{userToEdit.email}</strong>.
                        You will become an Admin. This action is irreversible.
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="destructive"
                    block
                    size="sm"
                    onClick={() => {
                      setConfirmModalData({
                        isOpen: true,
                        type: 'TRANSFER_OWNERSHIP',
                        warningText: `You are about to transfer complete organizational ownership to ${userToEdit.email}. You will surrender Owner status and become an Admin.`,
                      });
                    }}
                  >
                    <AlertTriangle className="size-4" /> Transfer Ownership to{' '}
                    {userToEdit.name || userToEdit.email}
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogBody>

        <DialogFooter className="justify-between">
          <div>
            {step === 1 ? (
              <Button type="button" variant="outline" onClick={handleClose}>
                Cancel
              </Button>
            ) : (
              <Button
                type="button"
                variant="outline"
                onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              >
                ← Back
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {step === 1 && (
              <Button
                type="button"
                onClick={() => setStep(2)}
                disabled={!email && !isEditingExisting}
              >
                Next: Permissions →
              </Button>
            )}

            {step === 2 && (
              <>
                <Button type="button" variant="outline" onClick={() => setStep(3)}>
                  Configure Role in Step 3 →
                </Button>
                <Button
                  type="button"
                  variant="success"
                  onClick={() => handleSavePermissions()}
                  disabled={createMutation.isPending || updateMutation.isPending}
                  loading={createMutation.isPending || updateMutation.isPending}
                >
                  {(createMutation.isPending || updateMutation.isPending) && (
                    <Loader2 className="size-4 animate-spin" />
                  )}
                  {isEditingExisting ? 'Save Permissions' : 'Send Invite'}
                </Button>
              </>
            )}

            {step === 3 && (
              <Button
                type="button"
                onClick={() => handleSavePermissions()}
                disabled={createMutation.isPending || updateMutation.isPending}
                loading={createMutation.isPending || updateMutation.isPending}
              >
                {(createMutation.isPending || updateMutation.isPending) && (
                  <Loader2 className="size-4 animate-spin" />
                )}
                {isEditingExisting ? 'Save Changes' : 'Send Invite'}
              </Button>
            )}
          </div>
        </DialogFooter>
      </Dialog>

      <Dialog
        open={Boolean(confirmModalData?.isOpen)}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmModalData(null);
            setConfirmInputText('');
          }
        }}
        size="sm"
        flush
      >
        <DialogHeader
          onClose={() => {
            setConfirmModalData(null);
            setConfirmInputText('');
          }}
        >
          <div className="flex items-center gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-danger-soft text-danger">
              <AlertTriangle className="size-4" />
            </div>
            <div>
              <DialogTitle>
                {confirmModalData?.type === 'TRANSFER_OWNERSHIP'
                  ? 'Transfer Organization Ownership'
                  : 'Confirm Role Change'}
              </DialogTitle>
              <DialogDescription>Security confirmation required</DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <Notice tone="warning" className="text-xs">
            <p className="font-semibold">{confirmModalData?.warningText}</p>
            <p className="mt-1">
              This modification takes effect immediately and alters organizational privileges.
            </p>
          </Notice>

          <Field label="Type CONFIRM to execute">
            <Input
              type="text"
              value={confirmInputText}
              onChange={(e) => setConfirmInputText(e.target.value)}
              placeholder="CONFIRM"
              autoFocus
              className="font-mono font-bold uppercase tracking-wider"
            />
          </Field>
        </DialogBody>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setConfirmModalData(null);
              setConfirmInputText('');
            }}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={
              confirmInputText.trim().toUpperCase() !== 'CONFIRM' ||
              updateMutation.isPending ||
              transferOwnershipMutation.isPending
            }
            loading={updateMutation.isPending || transferOwnershipMutation.isPending}
            onClick={handleExecuteConfirmedAction}
          >
            {(updateMutation.isPending || transferOwnershipMutation.isPending) && (
              <Loader2 className="size-3.5 animate-spin" />
            )}
            Confirm &amp; Apply
          </Button>
        </DialogFooter>
      </Dialog>
    </>
  );
}
