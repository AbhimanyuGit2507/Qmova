import React, { useState } from 'react';
import {
  Save,
  KeyRound,
  LogOut,
  Building2,
  Key,
  User,
  Lock,
} from 'lucide-react';
import { useAuth } from '../AuthContext';
import { TEAM_ROLE_LABELS } from '@yq/shared';
import { fetchApi } from '../../lib/api';
import { toast } from 'sonner';
import { JoinWorkspaceModal } from '../modals/JoinWorkspaceModal';
import {
  Badge,
  Button,
  Field,
  Input,
  SectionCard,
  SectionCardBody,
  SectionCardFooter,
  SectionCardHeader,
  Switch,
} from '@/components/ui';

export default function ProfileSettingsPage() {
  const { user, refetch, logout } = useAuth();
  const [savingPersonal, setSavingPersonal] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');

  // Password & Security State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Join Workspace via Code State
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);

  const getsWeeklyReport = user?.role === 'OWNER' || user?.role === 'ADMIN';
  const [weeklyReport, setWeeklyReport] = useState(true);

  // Fill the form whenever the signed-in user record changes.
  const [filledFrom, setFilledFrom] = useState<unknown>(null);
  if (user !== filledFrom) {
    setFilledFrom(user);
    setWeeklyReport(user?.personalSettings?.weeklyReport !== false);
    if (user?.personalSettings?.fullName || user?.name) {
      setFullName(user?.personalSettings?.fullName || user?.name || '');
    }
    if (user?.email) {
      setEmail(user.email);
    }
  }

  const savePersonalSettings = async () => {
    setSavingPersonal(true);
    try {
      await fetchApi('/auth/personal-settings', {
        method: 'PATCH',
        body: JSON.stringify({
          ...(getsWeeklyReport ? { weeklyReport } : {}),
          fullName: fullName.trim(),
        }),
      });

      await refetch();
      toast.success('Saved');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Not saved. Please try again.';
      toast.error(msg);
    } finally {
      setSavingPersonal(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 8) {
      toast.error('Use at least 8 characters for your new password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('The two new passwords are not the same.');
      return;
    }
    setSavingPassword(true);
    try {
      await fetchApi('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: currentPassword || undefined,
          newPassword,
        }),
      });
      toast.success('Password changed');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Your password was not changed. Please try again.';
      toast.error(msg);
    } finally {
      setSavingPassword(false);
    }
  };

  const initials = fullName
    ? fullName
        .split(' ')
        .map((n) => n[0])
        .join('')
        .substring(0, 2)
        .toUpperCase()
    : email
      ? email.substring(0, 2).toUpperCase()
      : 'OP';

  const handleSignOut = async () => {
    try {
      await logout();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to sign out');
    }
  };

  return (
    <div className="space-y-6">
      {/* Account Identity & Active Session */}
      <SectionCard>
        <SectionCardBody className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-container text-sm font-semibold text-on-surface select-none">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-semibold tracking-tight text-on-surface">
                  {fullName || user?.name || email.split('@')[0] || 'User Profile'}
                </h2>
                <Badge tone="info" size="sm">
                  {user?.role === 'OWNER' ? 'Owner' : (TEAM_ROLE_LABELS[user?.role ?? ''] ?? 'Team')}
                </Badge>
              </div>
              <p className="mt-0.5 truncate font-mono text-xs text-on-surface-variant">{email}</p>
            </div>
          </div>

          <Button
            type="button"
            variant="destructive-soft"
            size="sm"
            onClick={handleSignOut}
            className="w-full sm:w-auto"
          >
            <LogOut className="size-3.5" strokeWidth={1.75} />
            Sign out
          </Button>
        </SectionCardBody>
      </SectionCard>

      {/* Personal Profile */}
      <SectionCard>
        <SectionCardHeader
          icon={<User strokeWidth={1.75} />}
          title="Your details"
          description="Your team and your customers see this name."
        />
        <SectionCardBody className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Your name">
              <Input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                maxLength={80}
                autoComplete="name"
              />
            </Field>

            <Field label="Email" hint="You sign in with this address. It cannot be changed.">
              <Input type="email" value={email} disabled autoComplete="email" />
            </Field>

            {getsWeeklyReport && (
              <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-surface-container-low/50 px-3.5 py-2.5 md:self-end">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-on-surface">Weekly email report</p>
                  <p className="text-xs text-on-surface-variant">Last week in numbers, every Monday at 07:00.</p>
                </div>
                <Switch aria-label="Weekly email report" checked={weeklyReport} onCheckedChange={setWeeklyReport} />
              </div>
            )}
          </div>
        </SectionCardBody>
        <SectionCardFooter>
          <Button
            type="button"
            size="sm"
            onClick={savePersonalSettings}
            loading={savingPersonal}
          >
            <Save className="size-3.5" strokeWidth={1.75} />
            Save
          </Button>
        </SectionCardFooter>
      </SectionCard>

      {/* Password & Security */}
      <SectionCard>
        <SectionCardHeader
          icon={<Lock strokeWidth={1.75} />}
          title="Password"
          description="You also get a code by email each time you sign in."
        />
        <form onSubmit={handleUpdatePassword}>
          <SectionCardBody>
            <div className="max-w-xl space-y-4">
              <Field label="Current password">
                <Input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                />
              </Field>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="New password" required>
                  <Input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                </Field>

                <Field label="New password again" required>
                  <Input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                  />
                </Field>
              </div>
            </div>
          </SectionCardBody>
          <SectionCardFooter hint="At least 8 characters.">
            <Button
              type="submit"
              size="sm"
              loading={savingPassword}
              disabled={!newPassword}
            >
              <KeyRound className="size-3.5" strokeWidth={1.75} />
              Change password
            </Button>
          </SectionCardFooter>
        </form>
      </SectionCard>

      {/* Workspace Membership */}
      <SectionCard>
        <SectionCardHeader
          icon={<Building2 strokeWidth={1.75} />}
          title="Join another business"
          description={
            user?.tenant?.name
              ? `You are in ${user.tenant.name} now. Got an invite code from another business? Enter it here.`
              : 'Enter the invite code you got from the business you work for.'
          }
          actions={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsJoinModalOpen(true)}
            >
              <Key className="size-3.5" strokeWidth={1.75} />
              Enter invite code
            </Button>
          }
        />
      </SectionCard>

      <JoinWorkspaceModal
        isOpen={isJoinModalOpen}
        onClose={() => setIsJoinModalOpen(false)}
        onSuccess={() => {
          refetch();
          window.location.reload();
        }}
      />
    </div>
  );
}
