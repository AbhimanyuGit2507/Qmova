import React, { useState } from 'react';
import {
  Briefcase,
  Check,
  ChevronRight,
  Copy,
  LayoutDashboard,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Shield,
  User as UserIcon,
  Users,
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { toast } from 'sonner';
import { fetchApi } from '../../lib/api';
import { cn } from '@/lib/utils';
import { usePlan } from '../../hooks/usePlan';
import {
  Badge,
  Button,
  Dialog,
  DialogBody,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Notice,
  fieldBase,
} from '../ui';

interface InviteMemberModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ROLE_OPTIONS = [
  {
    id: 'STAFF',
    label: 'Staff Specialist',
    badge: 'On-Ground',
    description:
      'On-ground service fulfiller (doctors, nurses, chefs, barbers, waiters). Uses My Desk or a tablet kiosk.',
    icon: UserIcon,
    color: '#10B981',
  },
  {
    id: 'MANAGER',
    label: 'Manager (Front Desk / Operator)',
    badge: 'Reception',
    description:
      'Service Desk & Reception operator. Manages walk-ins, triage queues, appointments, and QR scanning.',
    icon: Users,
    color: '#0891B2',
  },
  {
    id: 'ADMIN',
    label: 'Admin',
    badge: 'Lead',
    description:
      'Full workspace administration. Configures locations, services, desk templates, team access, and billing.',
    icon: Shield,
    color: '#7C3AED',
  },
];

const DASHBOARD_PAGES = [
  { id: 'service-desk', label: 'Service Desk', icon: '🎫' },
  { id: 'queues', label: 'Queues', icon: '🔢' },
  { id: 'check-in', label: 'Scanner', icon: '📷' },
  { id: 'appointments', label: 'Appointments', icon: '📅' },
  { id: 'people', label: 'People', icon: '👥' },
  { id: 'journeys', label: 'Journeys', icon: '🗺️' },
  { id: 'analytics', label: 'Analytics', icon: '📊' },
];

export function InviteMemberModal({ isOpen, onClose }: InviteMemberModalProps) {
  const queryClient = useQueryClient();
  const plan = usePlan();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedRole, setSelectedRole] = useState('STAFF');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [title, setTitle] = useState('');
  const [phone, setPhone] = useState('');
  const [selectedLocationIds, setSelectedLocationIds] = useState<string[]>([]);
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [selectedPages, setSelectedPages] = useState<string[]>([
    'service-desk',
    'queues',
    'check-in',
  ]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [inviteResult, setInviteResult] = useState<AnyFixMe>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [sendingEmail, setSendingEmail] = useState(false);

  const { data: locations = [] } = useQuery({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location') as Promise<AnyFixMe[]>,
    enabled: isOpen,
  });

  const { data: services = [] } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service') as Promise<AnyFixMe[]>,
    enabled: isOpen,
  });

  const { data: tenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me').catch(() => null),
    enabled: isOpen,
  });

  const deskTemplates: AnyFixMe[] = tenant?.staffViewLayout?.templates || [];

  const inviteMutation = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      fetchApi('/users', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
    onSuccess: (res: AnyFixMe) => {
      queryClient.invalidateQueries({ queryKey: ['staff'] });
      queryClient.invalidateQueries({ queryKey: ['staffList'] });
      queryClient.invalidateQueries({ queryKey: ['providers'] });
      setInviteResult(res);
      setStep(3);
    },
    onError: (e: Error) => toast.error(e.message || 'Failed to add team member'),
  });

  const handleSendInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error('Email is required for platform login');
      return;
    }

    inviteMutation.mutate({
      email: email.trim(),
      name: name.trim() || undefined,
      title: title.trim() || undefined,
      phone: phone.trim() || undefined,
      role: selectedRole,
      allowedLocationIds: selectedRole === 'ADMIN' ? [] : selectedLocationIds,
      allowedServiceIds: selectedRole === 'STAFF' ? selectedServiceIds : [],
      allowedPages:
        selectedRole === 'ADMIN'
          ? []
          : selectedRole === 'STAFF'
            ? ['my-desk']
            : selectedPages,
      makeBookable: selectedRole === 'STAFF',
      isKioskOnly: false,
      templateId: selectedTemplateId || undefined,
    });
  };

  const handleSendEmail = async () => {
    if (!inviteResult?.inviteCode) return;
    setSendingEmail(true);
    try {
      await fetchApi('/users/send-invite-email', {
        method: 'POST',
        body: JSON.stringify({
          email: email.trim(),
          code: inviteResult.inviteCode,
          role: selectedRole,
        }),
      });
      toast.success('Invitation email sent via AWS SES!');
    } catch (e: AnyFixMe) {
      toast.error(e?.message || 'Failed to send email');
    } finally {
      setSendingEmail(false);
    }
  };

  const handleCopyLink = () => {
    if (!inviteResult?.inviteUrl) return;
    navigator.clipboard.writeText(inviteResult.inviteUrl);
    setCopiedLink(true);
    toast.success('Invite link copied!');
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleWhatsApp = () => {
    if (!inviteResult?.inviteUrl) return;
    const roleLabel = ROLE_OPTIONS.find((r) => r.id === selectedRole)?.label || selectedRole;
    const text = encodeURIComponent(
      `You've been invited to join our team on Qmova as ${roleLabel}.\n\nClick here to join: ${inviteResult.inviteUrl}`,
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, '_blank');
  };

  const togglePage = (pageId: string) => {
    setSelectedPages((prev) =>
      prev.includes(pageId) ? prev.filter((p) => p !== pageId) : [...prev, pageId],
    );
  };

  const toggleLocation = (locId: string) => {
    setSelectedLocationIds((prev) =>
      prev.includes(locId) ? prev.filter((l) => l !== locId) : [...prev, locId],
    );
  };

  const toggleService = (srvId: string) => {
    setSelectedServiceIds((prev) =>
      prev.includes(srvId) ? prev.filter((s) => s !== srvId) : [...prev, srvId],
    );
  };

  const currentRole = ROLE_OPTIONS.find((r) => r.id === selectedRole);

  const resetState = () => {
    setStep(1);
    setEmail('');
    setName('');
    setTitle('');
    setPhone('');
    setSelectedLocationIds([]);
    setSelectedServiceIds([]);
    setSelectedTemplateId('');
    setInviteResult(null);
  };

  const handleClose = () => {
    onClose();
    resetState();
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) handleClose();
      }}
      size="md"
      flush
    >
      <DialogHeader onClose={handleClose}>
        <div className="flex items-center gap-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-info-soft text-primary">
            <Mail className="size-4" />
          </div>
          <div>
            <DialogTitle>Add Team Member</DialogTitle>
            <DialogDescription>Step {step} of 3</DialogDescription>
          </div>
        </div>
      </DialogHeader>

      <div className="flex shrink-0 gap-2 border-b border-border bg-surface-container-low px-5 py-2.5">
        {[1, 2, 3].map((s) => (
          <div
            key={s}
            className={cn(
              'h-1 flex-1 rounded-full transition-colors',
              s <= step ? 'bg-primary' : 'bg-surface-container-highest',
            )}
          />
        ))}
      </div>

      <DialogBody className="space-y-4">
        {plan.isAtMemberLimit && (
          <Notice
            tone="warning"
            action={
              <Link
                href="/dashboard/settings/billing"
                className="text-xs font-semibold underline"
              >
                Upgrade Plan
              </Link>
            }
            className="text-xs"
          >
            Staff limit reached ({plan.limits.maxMembers} members on current plan).
          </Notice>
        )}

        {step === 1 && (
          <div className="space-y-3">
            <p className="text-sm font-medium text-on-surface">What role will they have?</p>
            {ROLE_OPTIONS.map((role) => {
              const selected = selectedRole === role.id;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => setSelectedRole(role.id)}
                  className={cn(
                    'w-full cursor-pointer rounded-xl border p-3.5 text-left transition-colors',
                    selected
                      ? 'border-primary bg-info-soft/40'
                      : 'border-border bg-surface-container-low hover:border-primary/40',
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: `${role.color}20` }}
                    >
                      <role.icon className="size-4" style={{ color: role.color }} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-on-surface">{role.label}</span>
                        <Badge tone="neutral" size="sm">
                          {role.badge}
                        </Badge>
                        {selected && <Check className="ml-auto size-3.5 text-primary" />}
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
                        {role.description}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
            <Button
              type="button"
              block
              onClick={() => setStep(2)}
              disabled={plan.isAtMemberLimit}
              className="mt-2"
            >
              Continue as {currentRole?.label.split(' ')[0]}
              <ChevronRight className="size-4" />
            </Button>
          </div>
        )}

        {step === 2 && (
          <form onSubmit={handleSendInvite} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Full Name">
                <Input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={
                    selectedRole === 'STAFF' ? 'e.g. Dr. Sarah Smith' : 'e.g. Alex Johnson'
                  }
                />
              </Field>
              <Field label="Specialist Title / Station">
                <Input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    selectedRole === 'STAFF'
                      ? 'e.g. General Physician'
                      : 'e.g. Front Desk Operator'
                  }
                />
              </Field>
            </div>

            <Field label="Email Address" required>
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="colleague@company.com"
              />
            </Field>

            {selectedRole === 'STAFF' && deskTemplates.length > 0 && (
              <Field
                label={
                  <span className="inline-flex items-center gap-1.5">
                    <LayoutDashboard className="size-3.5" /> Station Desk Template
                  </span>
                }
              >
                <select
                  value={selectedTemplateId}
                  onChange={(e) => setSelectedTemplateId(e.target.value)}
                  className={cn(fieldBase, 'h-9 cursor-pointer')}
                >
                  <option value="">Default Station Layout</option>
                  {deskTemplates.map((t: AnyFixMe) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.layout?.length || 0} widgets)
                    </option>
                  ))}
                </select>
              </Field>
            )}

            {selectedRole === 'STAFF' && services.length > 0 && (
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-medium text-on-surface">
                  <Briefcase className="size-3.5 text-on-surface-variant" /> Assigned Services
                </label>
                <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-border p-2">
                  {services.map((srv: AnyFixMe) => {
                    const selected = selectedServiceIds.includes(srv.id);
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => toggleService(srv.id)}
                        className={cn(
                          'cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                          selected
                            ? 'border-primary bg-primary text-white'
                            : 'border-border text-on-surface-variant hover:border-primary/40',
                        )}
                      >
                        {srv.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedRole !== 'ADMIN' && locations.length > 0 && (
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-medium text-on-surface">
                  <MapPin className="size-3.5 text-on-surface-variant" /> Location Access
                  <span className="font-normal text-on-surface-variant">
                    (leave empty for all)
                  </span>
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {locations.map((loc: AnyFixMe) => {
                    const selected = selectedLocationIds.includes(loc.id);
                    return (
                      <button
                        key={loc.id}
                        type="button"
                        onClick={() => toggleLocation(loc.id)}
                        className={cn(
                          'cursor-pointer rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                          selected
                            ? 'border-primary bg-primary text-white'
                            : 'border-border text-on-surface-variant hover:border-primary/40',
                        )}
                      >
                        {loc.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedRole === 'MANAGER' && (
              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-medium text-on-surface">
                  <LayoutDashboard className="size-3.5 text-on-surface-variant" /> Dashboard
                  Permissions
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {DASHBOARD_PAGES.map((page) => {
                    const selected = selectedPages.includes(page.id);
                    return (
                      <button
                        key={page.id}
                        type="button"
                        onClick={() => togglePage(page.id)}
                        className={cn(
                          'flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors',
                          selected
                            ? 'border-primary/40 bg-info-soft text-primary'
                            : 'border-border text-on-surface-variant hover:border-primary/30',
                        )}
                      >
                        <span>{page.icon}</span> {page.label}
                        {selected && <Check className="ml-auto size-3" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button
                type="submit"
                disabled={inviteMutation.isPending || !email || plan.isAtMemberLimit}
                loading={inviteMutation.isPending}
                className="flex-1"
              >
                {inviteMutation.isPending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Check className="size-4" />
                )}
                Create &amp; Invite
              </Button>
            </div>
          </form>
        )}

        {step === 3 && inviteResult && (
          <div className="space-y-4">
            {inviteResult.status === 'USER_ADDED' ? (
              <div className="py-2 text-center">
                <div className="mx-auto mb-2 flex size-11 items-center justify-center rounded-xl bg-success-soft text-success">
                  <Check className="size-5" />
                </div>
                <h4 className="mb-1 text-sm font-semibold text-on-surface">Member Added!</h4>
                <p className="text-xs text-on-surface-variant">
                  <strong className="font-mono text-on-surface">{email}</strong> was added to your
                  workspace as <strong>{currentRole?.label}</strong>.
                </p>
              </div>
            ) : (
              <>
                <div className="pb-1 text-center">
                  <h4 className="mb-0.5 text-sm font-semibold text-on-surface">
                    Invitation Created
                  </h4>
                  <p className="text-xs text-on-surface-variant">
                    Share this invitation so{' '}
                    <strong className="font-mono text-on-surface">{email}</strong> can join your
                    team.
                  </p>
                  {inviteResult.inviteCode && (
                    <div className="mt-2.5 inline-flex items-center gap-2 rounded-lg border border-border bg-surface-container-low px-3 py-1.5">
                      <span className="text-xs text-on-surface-variant">Code:</span>
                      <span className="font-mono text-sm font-bold tracking-widest text-primary">
                        {inviteResult.inviteCode}
                      </span>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <Button
                    type="button"
                    block
                    onClick={handleSendEmail}
                    disabled={sendingEmail}
                    className="justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <Mail className="size-4" />
                      Send Invitation Email
                    </span>
                    {sendingEmail ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <Badge size="sm" variant="solid">
                        AWS SES
                      </Badge>
                    )}
                  </Button>

                  <Button
                    type="button"
                    variant="success"
                    block
                    onClick={handleWhatsApp}
                    className="justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <MessageSquare className="size-4" />
                      Share via WhatsApp
                    </span>
                    <span className="text-[11px] opacity-90">Instant</span>
                  </Button>

                  <Button
                    type="button"
                    variant="outline"
                    block
                    onClick={handleCopyLink}
                    className="justify-between"
                  >
                    <span className="flex min-w-0 items-center gap-2 overflow-hidden">
                      <Copy className="size-3.5 shrink-0 text-on-surface-variant" />
                      <span className="truncate font-mono text-xs text-on-surface-variant">
                        {inviteResult.inviteUrl}
                      </span>
                    </span>
                    <span className="ml-2 shrink-0 text-xs font-semibold text-primary">
                      {copiedLink ? 'Copied!' : 'Copy'}
                    </span>
                  </Button>
                </div>
              </>
            )}

            <Button type="button" variant="outline" block onClick={handleClose}>
              Done
            </Button>
          </div>
        )}
      </DialogBody>
    </Dialog>
  );
}
