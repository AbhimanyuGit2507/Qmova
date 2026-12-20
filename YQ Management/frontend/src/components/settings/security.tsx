import React, { useState } from 'react';
import {
  ShieldAlert,
  Trash2,
  ShieldCheck,
  Laptop,
  Smartphone,
  Tablet,
  LogOut,
  KeyRound,
  CheckCircle2,
  AlertTriangle,
  Lock,
  ExternalLink,
} from 'lucide-react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi, getBackendUrl } from '../../lib/api';
import { toast } from 'sonner';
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
  Notice,
  SectionCard,
  SectionCardBody,
  SectionCardHeader,
  Spinner,
} from '@/components/ui';
import { cn } from '@/lib/utils';

interface DeviceSession {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  deviceInfo?: {
    browser?: string;
    os?: string;
    deviceType?: 'desktop' | 'mobile' | 'tablet';
    clientName?: string;
    raw?: string;
  };
  lastActiveAt: string;
  createdAt: string;
  isCurrentSession: boolean;
}

interface SecurityOverview {
  userId: string;
  email: string;
  role: string;
  hasPassword: boolean;
  googleConnected: boolean;
  googleEmail: string | null;
  activeDeviceCount: number;
  maxAllowedDevices: number;
  isDeviceCapReached: boolean;
  twoFactorEnabled: boolean;
  twoFactorMethod: string;
}

export default function SecuritySettings() {
  const queryClient = useQueryClient();

  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  const [showRevokeOthersConfirm, setShowRevokeOthersConfirm] = useState(false);
  const [isRevokingOthers, setIsRevokingOthers] = useState(false);

  const [showDisconnectGoogleConfirm, setShowDisconnectGoogleConfirm] = useState(false);
  const [isDisconnectingGoogle, setIsDisconnectingGoogle] = useState(false);

  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteInput, setDeleteInput] = useState('');
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  const { data: userProfile } = useQuery<AnyFixMe>({
    queryKey: ['auth', 'me'],
    queryFn: async () => (await fetchApi<AnyFixMe>('/auth/me')) || null,
  });

  const { data: securityOverview } = useQuery<SecurityOverview | null>({
    queryKey: ['auth', 'security-overview'],
    queryFn: async () => (await fetchApi<SecurityOverview>('/auth/security-overview')) || null,
  });

  const { data: sessions = [], isLoading: isLoadingSessions } = useQuery<DeviceSession[]>({
    queryKey: ['auth', 'sessions'],
    queryFn: async () => {
      const res = await fetchApi<DeviceSession[]>('/auth/sessions');
      return Array.isArray(res) ? res : [];
    },
  });

  const maxAllowedDevices = securityOverview?.maxAllowedDevices || 2;
  const activeDeviceCount = sessions.length;
  const isCapReached = activeDeviceCount >= maxAllowedDevices;

  const revokeSessionMutation = useMutation({
    mutationFn: (id: string) => fetchApi(`/auth/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success('Device session revoked successfully.');
      queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
      queryClient.invalidateQueries({ queryKey: ['auth', 'security-overview'] });
    },
    onError: (err: AnyFixMe) => {
      toast.error(err?.message || 'Failed to revoke device session.');
    },
  });

  const handleRevokeAllOtherSessions = async () => {
    setIsRevokingOthers(true);
    try {
      await fetchApi('/auth/sessions/revoke-others', { method: 'POST' });
      toast.success('Signed out from all other devices.');
      queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
      queryClient.invalidateQueries({ queryKey: ['auth', 'security-overview'] });
      setShowRevokeOthersConfirm(false);
    } catch (err: AnyFixMe) {
      toast.error(err?.message || 'Failed to revoke other sessions.');
    } finally {
      setIsRevokingOthers(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.length < 8) {
      toast.error('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match.');
      return;
    }

    setIsChangingPassword(true);
    try {
      await fetchApi('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: currentPassword || undefined,
          newPassword,
        }),
      });
      toast.success('Password updated successfully!');
      setShowChangePasswordModal(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      queryClient.invalidateQueries({ queryKey: ['auth', 'security-overview'] });
    } catch (err: AnyFixMe) {
      toast.error(err?.message || 'Failed to update password.');
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    setIsDisconnectingGoogle(true);
    try {
      await fetchApi('/auth/google/disconnect', { method: 'POST' });
      toast.success('Google account disconnected successfully.');
      setShowDisconnectGoogleConfirm(false);
      queryClient.invalidateQueries({ queryKey: ['auth', 'security-overview'] });
      queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
    } catch (err: AnyFixMe) {
      toast.error(err?.message || 'Failed to disconnect Google account.');
    } finally {
      setIsDisconnectingGoogle(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteInput !== 'DELETE') return;
    setIsDeletingAccount(true);
    try {
      const res: AnyFixMe = await fetchApi('/users/me', { method: 'DELETE' });
      toast.success(res?.message || 'Account deleted successfully.');
      setTimeout(() => {
        window.location.href = '/login';
      }, 1000);
    } catch (err: AnyFixMe) {
      toast.error(err?.message || 'Failed to delete account.');
      setIsDeletingAccount(false);
    }
  };

  const getDeviceIcon = (deviceType?: string) => {
    if (deviceType === 'mobile') return <Smartphone className="size-4" />;
    if (deviceType === 'tablet') return <Tablet className="size-4" />;
    return <Laptop className="size-4" />;
  };

  const userEmail = securityOverview?.email || userProfile?.email || '';
  const isGoogleConnected =
    securityOverview?.googleConnected ?? Boolean(userProfile?.googleId);
  const googleAccountEmail = securityOverview?.googleEmail || userProfile?.email;

  return (
    <div className="space-y-6">
      {/* Active Devices & Sessions */}
      <SectionCard>
        <SectionCardHeader
          icon={<Laptop strokeWidth={1.75} />}
          title={
            <span className="inline-flex flex-wrap items-center gap-2">
              Active Devices & Sessions ({activeDeviceCount} of {maxAllowedDevices})
              <Badge tone="success" size="sm">
                <ShieldCheck className="size-3" />
                2-Device Cap Enforced
              </Badge>
            </span>
          }
          description="Accounts are limited to 2 concurrent sessions. Signing into a 3rd device revokes the oldest session."
          actions={
            sessions.length > 1 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowRevokeOthersConfirm(true)}
                className="text-danger hover:bg-danger-soft hover:text-danger"
              >
                <LogOut className="size-3.5" />
                Sign Out All Other Devices
              </Button>
            ) : undefined
          }
        />

        <SectionCardBody className="space-y-4">
          {/* Device capacity bar */}
          <div className="rounded-xl border border-border bg-surface-container-low/50 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span
                className={cn(
                  'inline-flex items-center gap-1.5 font-medium',
                  isCapReached ? 'text-warning' : 'text-success',
                )}
              >
                {isCapReached ? (
                  <AlertTriangle className="size-3.5" />
                ) : (
                  <CheckCircle2 className="size-3.5" />
                )}
                {activeDeviceCount} of {maxAllowedDevices} Device Slots Used
              </span>
              <span className="font-mono text-[11px] text-outline tabular-nums">
                Limit: {maxAllowedDevices}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container">
              <div
                className={cn(
                  'h-full rounded-full transition-all duration-500',
                  isCapReached ? 'bg-amber-500' : 'bg-primary',
                )}
                style={{
                  width: `${Math.min((activeDeviceCount / maxAllowedDevices) * 100, 100)}%`,
                }}
              />
            </div>
          </div>

          <div className="divide-y divide-border overflow-hidden rounded-xl border border-border">
            {isLoadingSessions ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-on-surface-variant">
                <Spinner className="size-4" />
                Loading authenticated devices...
              </div>
            ) : sessions.length === 0 ? (
              <EmptyState icon={<Laptop />} title="No active device sessions found" />
            ) : (
              sessions.map((session) => {
                const devName =
                  session.deviceInfo?.clientName ||
                  (session.deviceInfo?.browser && session.deviceInfo?.os
                    ? `${session.deviceInfo.browser} on ${session.deviceInfo.os}`
                    : session.userAgent || 'Web Browser Session');
                const deviceType = session.deviceInfo?.deviceType || 'desktop';

                return (
                  <div
                    key={session.id}
                    className="flex flex-col gap-3 bg-card p-4 transition-colors hover:bg-surface-container-low/50 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={cn(
                          'flex size-9 shrink-0 items-center justify-center rounded-lg border',
                          session.isCurrentSession
                            ? 'border-success/30 bg-success-soft text-success'
                            : 'border-border bg-surface-container text-on-surface-variant',
                        )}
                      >
                        {getDeviceIcon(deviceType)}
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-on-surface">{devName}</span>
                          {session.isCurrentSession && (
                            <Badge tone="success" size="sm" dot>
                              Current Device
                            </Badge>
                          )}
                          <Badge tone="neutral" size="sm" className="capitalize">
                            {deviceType}
                          </Badge>
                        </div>
                        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 font-mono text-xs text-on-surface-variant">
                          <span>IP: {session.ipAddress || 'Internal Network'}</span>
                          <span>·</span>
                          <span>
                            Last active:{' '}
                            {new Date(session.lastActiveAt).toLocaleString(undefined, {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0">
                      {session.isCurrentSession ? (
                        <span className="text-xs italic text-outline">Active session</span>
                      ) : (
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          disabled={revokeSessionMutation.isPending}
                          onClick={() => revokeSessionMutation.mutate(session.id)}
                          className="hover:border-danger/40 hover:bg-danger-soft hover:text-danger"
                        >
                          <LogOut className="size-3" />
                          Revoke Access
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </SectionCardBody>
      </SectionCard>

      {/* Two-Factor Authentication */}
      <SectionCard>
        <SectionCardHeader
          icon={<ShieldCheck className="text-success" strokeWidth={1.75} />}
          title={
            <span className="inline-flex items-center gap-2">
              Two-Factor Authentication (2FA)
              <Badge tone="success" size="sm">
                Enabled & Enforced
              </Badge>
            </span>
          }
          description="Email verification codes are required whenever signing in from a new or untrusted browser."
        />
        <SectionCardBody className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <p className="text-sm font-medium text-on-surface">Email Verification Code (OTP)</p>
            <p className="text-xs text-on-surface-variant">
              One-time codes are sent automatically to{' '}
              <strong className="text-on-surface">{userEmail}</strong> on new logins.
            </p>
          </div>
          <Badge tone="neutral" size="sm" className="font-mono">
            Protected Delivery Channel
          </Badge>
        </SectionCardBody>
      </SectionCard>

      {/* Sign-In Methods & Connected Accounts */}
      <SectionCard>
        <SectionCardHeader
          icon={<KeyRound strokeWidth={1.75} />}
          title="Sign-In Methods & Connected Accounts"
          description="Manage your password credentials and linked Google account."
        />
        <SectionCardBody>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface-container-low/40 p-4">
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-info-soft text-primary">
                    <Lock className="size-4" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-on-surface">Password Authentication</p>
                    <p className="text-xs text-on-surface-variant">
                      {securityOverview?.hasPassword
                        ? 'Password is set and active'
                        : 'No password set (Google SSO only)'}
                    </p>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-on-surface-variant">
                  Use a unique password of at least 8 characters. Passwords are hashed securely.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                block
                onClick={() => setShowChangePasswordModal(true)}
              >
                <KeyRound className="size-3.5 text-primary" />
                {securityOverview?.hasPassword ? 'Change Password' : 'Set Account Password'}
              </Button>
            </div>

            <div className="flex flex-col justify-between gap-4 rounded-xl border border-border bg-surface-container-low/40 p-4">
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-border bg-white">
                    <img src="https://www.google.com/favicon.ico" alt="Google" className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-on-surface">Google SSO</p>
                      <Badge tone={isGoogleConnected ? 'success' : 'neutral'} size="sm">
                        {isGoogleConnected ? 'Connected' : 'Not Linked'}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-on-surface-variant">
                      {isGoogleConnected ? googleAccountEmail : 'Enable one-click Google login'}
                    </p>
                  </div>
                </div>
                <p className="text-xs leading-relaxed text-on-surface-variant">
                  Sign in seamlessly using your verified Google workspace credentials.
                </p>
              </div>

              {isGoogleConnected ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  block
                  onClick={() => setShowDisconnectGoogleConfirm(true)}
                  className="hover:border-danger/40 hover:bg-danger-soft hover:text-danger"
                >
                  Disconnect Google Account
                </Button>
              ) : (
                <a
                  href={`${getBackendUrl()}/auth/google?intent=link_user`}
                  className="inline-flex h-8 w-full items-center justify-center gap-2 rounded-lg bg-primary px-3 text-[13px] font-medium text-white shadow-xs transition-colors hover:bg-sky-600"
                >
                  <ExternalLink className="size-3.5" />
                  Connect Google Account
                </a>
              )}
            </div>
          </div>
        </SectionCardBody>
      </SectionCard>

      {/* Danger Zone */}
      <SectionCard className="border-danger/30">
        <SectionCardHeader
          icon={<ShieldAlert className="text-danger" strokeWidth={1.75} />}
          title="Danger Zone: Delete Account"
          description="Permanently delete your user account. Owners will also permanently erase all workspace data, queues, and customer records."
          actions={
            !showDeleteConfirm ? (
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setShowDeleteConfirm(true)}
              >
                <Trash2 className="size-3.5" />
                Delete Account
              </Button>
            ) : undefined
          }
        />
        {showDeleteConfirm && (
          <SectionCardBody className="space-y-3 bg-danger-soft/30">
            <Notice tone="danger" icon={<AlertTriangle />}>
              This action cannot be undone. Type{' '}
              <code className="font-mono font-semibold">DELETE</code> to confirm.
            </Notice>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <Input
                type="text"
                value={deleteInput}
                onChange={(e) => setDeleteInput(e.target.value)}
                placeholder="Type DELETE"
                className="flex-1 font-mono"
              />
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowDeleteConfirm(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={deleteInput !== 'DELETE'}
                  loading={isDeletingAccount}
                  onClick={handleDeleteAccount}
                >
                  Confirm Delete
                </Button>
              </div>
            </div>
          </SectionCardBody>
        )}
      </SectionCard>

      {/* Change Password Dialog */}
      <Dialog
        open={showChangePasswordModal}
        onOpenChange={(open) => !open && setShowChangePasswordModal(false)}
        size="sm"
        flush
      >
        <DialogHeader onClose={() => setShowChangePasswordModal(false)}>
          <div className="flex items-center gap-2">
            <KeyRound className="size-4 text-primary" />
            <DialogTitle>
              {securityOverview?.hasPassword ? 'Change Password' : 'Set Account Password'}
            </DialogTitle>
          </div>
        </DialogHeader>

        <form onSubmit={handleChangePassword}>
          <DialogBody className="space-y-4">
            {securityOverview?.hasPassword && (
              <Field label="Current Password" required>
                <Input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                  autoComplete="current-password"
                />
              </Field>
            )}
            <Field label="New Password" required>
              <Input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                autoComplete="new-password"
              />
            </Field>
            <Field label="Confirm New Password" required>
              <Input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                autoComplete="new-password"
              />
            </Field>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowChangePasswordModal(false)}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={isChangingPassword}>
              Update Password
            </Button>
          </DialogFooter>
        </form>
      </Dialog>

      {/* Revoke Other Sessions Dialog */}
      <Dialog
        open={showRevokeOthersConfirm}
        onOpenChange={(open) => !open && setShowRevokeOthersConfirm(false)}
        size="sm"
        flush
      >
        <DialogHeader onClose={() => setShowRevokeOthersConfirm(false)}>
          <div className="flex items-center gap-2 text-warning">
            <AlertTriangle className="size-4" />
            <DialogTitle>Sign Out All Other Devices?</DialogTitle>
          </div>
          <DialogDescription>
            Terminates active sessions on all other browsers and devices while keeping this session signed in.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowRevokeOthersConfirm(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            loading={isRevokingOthers}
            onClick={handleRevokeAllOtherSessions}
          >
            Sign Out Others
          </Button>
        </DialogFooter>
      </Dialog>

      {/* Disconnect Google Dialog */}
      <Dialog
        open={showDisconnectGoogleConfirm}
        onOpenChange={(open) => !open && setShowDisconnectGoogleConfirm(false)}
        size="sm"
        flush
      >
        <DialogHeader onClose={() => setShowDisconnectGoogleConfirm(false)}>
          <div className="flex items-center gap-2 text-warning">
            <AlertTriangle className="size-4" />
            <DialogTitle>Disconnect Google Account?</DialogTitle>
          </div>
          <DialogDescription>
            Disables Google login for your user account. You will need your email and password to sign in.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowDisconnectGoogleConfirm(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            loading={isDisconnectingGoogle}
            onClick={handleDisconnectGoogle}
          >
            Disconnect
          </Button>
        </DialogFooter>
      </Dialog>
    </div>
  );
}
