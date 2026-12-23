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
import { fetchApi } from '../../lib/api';
import { toast } from 'sonner';
import PhoneInput from '../PhoneInput';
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
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [savingPersonal, setSavingPersonal] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [location, setLocation] = useState('');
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
    if (user?.personalSettings?.notificationsEnabled !== undefined) {
      setNotificationsEnabled(user.personalSettings.notificationsEnabled);
    }
    setWeeklyReport(user?.personalSettings?.weeklyReport !== false);
    if (user?.personalSettings?.fullName || user?.name) {
      setFullName(user?.personalSettings?.fullName || user?.name || '');
    }
    if (user?.personalSettings?.phone) {
      setPhone(user.personalSettings.phone);
    }
    if (user?.personalSettings?.location) {
      setLocation(user.personalSettings.location);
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
          notificationsEnabled,
          ...(getsWeeklyReport ? { weeklyReport } : {}),
          fullName,
          phone,
          location,
        }),
      });

      await refetch();
      toast.success('Profile settings saved successfully');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save settings';
      toast.error(msg);
    } finally {
      setSavingPersonal(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 8) {
      toast.error('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match.');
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
      toast.success('Password updated successfully');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update password';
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
                  {user?.role || 'Staff'}
                </Badge>
              </div>
              <p className="mt-0.5 truncate font-mono text-xs text-on-surface-variant">{email}</p>
              <p className="mt-0.5 text-[11px] text-outline">
                Account ID <span className="font-mono">{user?.id?.substring(0, 8) || '—'}</span>
              </p>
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
            Sign Out
          </Button>
        </SectionCardBody>
      </SectionCard>

      {/* Personal Profile */}
      <SectionCard>
        <SectionCardHeader
          icon={<User strokeWidth={1.75} />}
          title="Personal Profile"
          description="Update your contact details and application preferences."
        />
        <SectionCardBody className="space-y-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Field label="Full Name">
              <Input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Jane Doe"
                autoComplete="name"
              />
            </Field>

            <Field label="Email Address" hint="Email cannot be changed.">
              <Input type="email" value={email} disabled autoComplete="email" />
            </Field>

            <Field label="Phone Number">
              <div className="flex h-9 items-center overflow-hidden rounded-lg border border-input bg-surface-container-lowest px-3 focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/25">
                <PhoneInput
                  value={phone}
                  onChange={setPhone}
                  className="h-full w-full !border-none !bg-transparent text-sm text-on-surface"
                  placeholder="234 567 8900"
                />
              </div>
            </Field>

            <Field label="Location / City">
              <Input
                type="text"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="New York, NY"
              />
            </Field>

            <div className="flex items-center justify-between gap-4 rounded-lg border border-border bg-surface-container-low/50 px-3.5 py-2.5 md:self-end">
              <div className="min-w-0">
                <p className="text-xs font-medium text-on-surface">In-App Notifications</p>
                <p className="text-[11px] text-on-surface-variant">Receive alerts when queues update.</p>
              </div>
              <Switch
                aria-label="In-App Notifications"
                checked={notificationsEnabled}
                onCheckedChange={setNotificationsEnabled}
              />
            </div>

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
        <SectionCardFooter hint="Changes apply across your active workspace session.">
          <Button
            type="button"
            size="sm"
            onClick={savePersonalSettings}
            loading={savingPersonal}
          >
            <Save className="size-3.5" strokeWidth={1.75} />
            Save Profile
          </Button>
        </SectionCardFooter>
      </SectionCard>

      {/* Password & Security */}
      <SectionCard>
        <SectionCardHeader
          icon={<Lock strokeWidth={1.75} />}
          title="Password & Security"
          description="Update your login password to keep your account secure."
        />
        <form onSubmit={handleUpdatePassword}>
          <SectionCardBody>
            <div className="max-w-xl space-y-4">
              <Field label="Current Password">
                <Input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••••••"
                  autoComplete="current-password"
                />
              </Field>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="New Password" required>
                  <Input
                    type="password"
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 8 characters"
                    autoComplete="new-password"
                  />
                </Field>

                <Field label="Confirm New Password" required>
                  <Input
                    type="password"
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    autoComplete="new-password"
                  />
                </Field>
              </div>
            </div>
          </SectionCardBody>
          <SectionCardFooter hint="Passwords require at least 8 characters.">
            <Button
              type="submit"
              size="sm"
              loading={savingPassword}
              disabled={!newPassword}
            >
              <KeyRound className="size-3.5" strokeWidth={1.75} />
              Update Password
            </Button>
          </SectionCardFooter>
        </form>
      </SectionCard>

      {/* Workspace Membership */}
      <SectionCard>
        <SectionCardHeader
          icon={<Building2 strokeWidth={1.75} />}
          title="Workspace Membership"
          description={
            user?.tenant?.name
              ? `Active in ${user.tenant.name} (${user.role || 'Member'}). Enter an invite code to switch or join another facility.`
              : 'Join an organization or facility using an 8-character invite code from your workspace administrator.'
          }
          actions={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsJoinModalOpen(true)}
            >
              <Key className="size-3.5" strokeWidth={1.75} />
              Join Workspace with Code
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
