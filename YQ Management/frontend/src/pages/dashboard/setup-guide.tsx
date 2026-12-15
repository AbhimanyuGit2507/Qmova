import React, { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import AdminLayout from '../../components/AdminLayout';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../../lib/api';
import { useAuth } from '../../components/AuthContext';
import {
  Check,
  ChevronRight,
  MapPin,
  Layers,
  Users,
  QrCode,
  Zap,
  ArrowRight,
  Workflow,
  Copy,
  Map,
  Calendar,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn, getTenantUrl } from '../../lib/utils';
import {
  Badge,
  Button,
  Notice,
  SectionCard,
  SectionCardBody,
  Skeleton,
} from '@/components/ui';

interface SetupStep {
  id: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  href?: string;
  action?: string;
  modes?: ('QUEUE_ONLY' | 'APPOINTMENTS' | 'JOURNEY')[];
}

const SETUP_STEPS: SetupStep[] = [
  {
    id: 'location',
    icon: <MapPin className="size-4" />,
    title: 'Create your first location',
    description:
      'A location is a physical site (branch, clinic, store). All queues and services live under a location.',
    href: '/dashboard/settings/operations?tab=locations',
    action: 'Add Location',
  },
  {
    id: 'service',
    icon: <Layers className="size-4" />,
    title: 'Set up your services',
    description:
      'Services define what customers come in for (e.g. "General Consultation", "Pharmacy Pickup"). Each service can have its own hours, staff, and queue.',
    href: '/dashboard/settings/operations?tab=services',
    action: 'Add Service',
    modes: ['QUEUE_ONLY', 'APPOINTMENTS'],
  },
  {
    id: 'flows',
    icon: <Workflow className="size-4" />,
    title: 'Configure your workflows',
    description:
      'Set up custom workflows, queues, and service templates to perfectly match your business operations.',
    href: '/dashboard/journeys',
    action: 'Configure Flows',
    modes: ['QUEUE_ONLY', 'APPOINTMENTS'],
  },
  {
    id: 'journey',
    icon: <Map className="size-4" />,
    title: 'Design a service journey',
    description:
      'A Journey defines the stages a customer moves through (e.g. Registration → Blood Test → Results Collection). Build it in the Journey Builder.',
    href: '/dashboard/journeys',
    action: 'Open Journey Builder',
    modes: ['JOURNEY'],
  },
  {
    id: 'appointments',
    icon: <Calendar className="size-4" />,
    title: 'Enable appointment booking',
    description:
      'Turn on "Allow Appointments" for each service to let customers book time slots online. Set your hours and slot duration.',
    href: '/dashboard/settings/operations?tab=services',
    action: 'Configure Booking',
    modes: ['APPOINTMENTS'],
  },
  {
    id: 'whatsapp',
    icon: <Zap className="size-4" />,
    title: 'Configure customer alerts',
    description:
      'Set up automated ticket confirmations & turn alerts via Email (AWS SES / SMTP), WhatsApp (Meta / Evolution), and lock-screen Push.',
    href: '/dashboard/settings/integrations?tab=channels',
    action: 'Configure Channels',
  },
  {
    id: 'staff',
    icon: <Users className="size-4" />,
    title: 'Invite your team',
    description:
      'Add staff members, assign roles (Operator, Manager), and set which services or locations they can access.',
    href: '/dashboard/settings/team',
    action: 'Invite Staff',
  },
  {
    id: 'qr',
    icon: <QrCode className="size-4" />,
    title: 'Share your booking portal',
    description:
      'Each queue and service has a unique QR code and booking link. Print or display it at your entrance, or embed it on your website.',
    href: 'CUSTOM_BOOKING_LINK',
    action: 'Open Booking Portal',
  },
];

function extractArray(raw: AnyFixMe): AnyFixMe[] {
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.data)) return raw.data;
  return [];
}

export default function SetupGuide() {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [completedSteps, setCompletedSteps] = useState<Set<string>>(new Set());

  const storageKey = user?.tenantId ? `qmova_setup_steps_${user.tenantId}` : null;

  const { data: tenant, isLoading } = useQuery({
    queryKey: ['tenant-me'],
    queryFn: () => fetchApi('/tenant/me'),
  });

  const { data: locations = [] } = useQuery({
    queryKey: ['locations'],
    queryFn: () => fetchApi('/location').catch(() => []),
  });

  const { data: services = [] } = useQuery({
    queryKey: ['services'],
    queryFn: () => fetchApi('/service').catch(() => []),
  });

  const { data: flows = [] } = useQuery({
    queryKey: ['service-flows'],
    queryFn: () => fetchApi('/service-flows').catch(() => []),
  });

  const { data: whatsappStatus } = useQuery({
    queryKey: ['whatsapp-status'],
    queryFn: () => fetchApi('/whatsapp/status').catch(() => null),
  });

  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => fetchApi('/users').catch(() => []),
  });

  const { data: staff = [] } = useQuery({
    queryKey: ['staff'],
    queryFn: () => fetchApi('/staff').catch(() => []),
  });

  const { data: visitsRaw = [] } = useQuery({
    queryKey: ['visits'],
    queryFn: () => fetchApi('/visits').catch(() => []),
  });

  const visits = extractArray(visitsRaw);
  const locationsList = extractArray(locations);
  const servicesList = extractArray(services);
  const flowsList = extractArray(flows);
  const usersList = extractArray(users);
  const staffList = extractArray(staff);

  // Load the steps this browser marked done, once per workspace.
  const [loadedStorageKey, setLoadedStorageKey] = useState<string | null>(null);
  if (storageKey && storageKey !== loadedStorageKey) {
    setLoadedStorageKey(storageKey);
    try {
      const stored = localStorage.getItem(storageKey);
      setCompletedSteps(new Set<string>(stored ? JSON.parse(stored) : []));
    } catch {
      // ignore JSON parse error
    }
  }
  const remoteSaved: string[] = tenant?.customerExperience?.completedSetupSteps || [];
  const isMarkedDone = (id: string) =>
    completedSteps.has(id) ||
    remoteSaved.includes(id) ||
    (id === 'qr' && Boolean(tenant?.customerExperience?.portalShared));

  const updateTenantMutation = useMutation({
    mutationFn: (data: AnyFixMe) =>
      fetchApi(`/tenant/${user?.tenantId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant-me'] });
    },
  });

  const markCompleteMutation = useMutation({
    mutationFn: () =>
      fetchApi(`/tenant/${user?.tenantId}`, {
        method: 'PATCH',
        body: JSON.stringify({ setupComplete: true }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tenant-me'] });
      toast.success('Setup marked as complete. Your workspace is ready.');
      router.push('/dashboard/service-desk');
    },
    onError: (err: AnyFixMe) => {
      toast.error(err?.message || 'Failed to complete setup');
    },
  });

  const persistStepComplete = (stepId: string) => {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      next.add(stepId);
      if (storageKey) {
        try {
          localStorage.setItem(storageKey, JSON.stringify(Array.from(next)));
        } catch {
          // ignore
        }
      }
      return next;
    });

    if (user?.tenantId) {
      const currentExp = tenant?.customerExperience || {};
      const updatedList = Array.from(new Set([...(currentExp.completedSetupSteps || []), stepId]));
      const patchData: AnyFixMe = {
        customerExperience: {
          ...currentExp,
          completedSetupSteps: updatedList,
        },
      };
      if (stepId === 'qr') {
        patchData.customerExperience.portalShared = true;
      }
      updateTenantMutation.mutate(patchData);
    }
  };

  const handleSharePortal = (copyOnly = false) => {
    persistStepComplete('qr');
    const portalUrl = tenant?.subdomain ? getTenantUrl(tenant.subdomain, '/booking') : '';

    if (copyOnly) {
      if (portalUrl) {
        navigator.clipboard.writeText(portalUrl);
        toast.success('Booking portal link copied to clipboard. Step marked as complete.');
      } else {
        toast.success('Portal link created. Step marked as complete.');
      }
    } else if (portalUrl) {
      window.open(portalUrl, '_blank', 'noopener,noreferrer');
      toast.success('Booking portal opened. Step marked as complete.');
    }
  };

  const operatingMode = tenant?.operatingMode || 'QUEUE_ONLY';

  const getStepStatus = (step: SetupStep): boolean => {
    if (isMarkedDone(step.id)) return true;

    if (step.id === 'location') {
      return locationsList.length > 0;
    }

    if (step.id === 'service') {
      return servicesList.length > 0;
    }

    if (step.id === 'flows') {
      return (
        flowsList.length > 0 ||
        servicesList.some((s) => s.serviceFlow || s.serviceFlowId)
      );
    }

    if (step.id === 'journey') {
      const hasServiceWithJourney = servicesList.some(
        (s) =>
          s.serviceFlow ||
          s.serviceFlowId ||
          s.journeyStages ||
          (s.serviceFlow?.steps && s.serviceFlow.steps.length > 0),
      );
      const hasFlows = flowsList.length > 0;
      const hasTemplatesApplied = flowsList.some((f) => f.steps && f.steps.length > 0);
      const hasBlueprint = (tenant?.blueprintFlows as AnyFixMe[])?.length > 0;
      return hasServiceWithJourney || hasFlows || hasTemplatesApplied || hasBlueprint;
    }

    if (step.id === 'appointments') {
      return servicesList.some((s) => s.allowAppointments);
    }

    if (step.id === 'whatsapp') {
      const isWaOpen =
        whatsappStatus?.state === 'open' ||
        whatsappStatus?.state === 'CONNECTED' ||
        whatsappStatus?.connected === true;
      const isTenantWaConnected = tenant?.whatsappConnected === true;
      const hasWaInstance = !!tenant?.whatsappInstanceId || !!tenant?.whatsappPhone;
      return isWaOpen || isTenantWaConnected || hasWaInstance;
    }

    if (step.id === 'staff') {
      const hasMultipleUsers = usersList.length > 1;
      const hasInvitedOrStaff = usersList.some(
        (u) => u.isInvite || u.status === 'INVITED' || u.role !== 'OWNER',
      );
      const hasStaffRecords = staffList.length > 0;
      const hasInvitations = (tenant?.invitations as AnyFixMe[])?.length > 0;
      return hasMultipleUsers || hasInvitedOrStaff || hasStaffRecords || hasInvitations;
    }

    if (step.id === 'qr') {
      const portalSharedFlag = tenant?.customerExperience?.portalShared === true;
      const hasOnlineVisits = visits.some(
        (v) =>
          v.source === 'ONLINE' ||
          v.source === 'QR_KIOSK' ||
          v.source === 'PORTAL' ||
          v.source === 'SELF_SERVE',
      );
      return Boolean(portalSharedFlag || hasOnlineVisits);
    }

    return false;
  };

  const visibleSteps = SETUP_STEPS.filter(
    (s) => !s.modes || s.modes.includes(operatingMode),
  );

  const totalSteps = visibleSteps.length;
  const doneCount = visibleSteps.filter((s) => getStepStatus(s)).length;
  const progress = totalSteps > 0 ? Math.round((doneCount / totalSteps) * 100) : 0;
  const portalUrl = tenant?.subdomain ? getTenantUrl(tenant.subdomain, '/booking') : '';

  return (
    <AdminLayout pageTitle="Setup Guide" pageSubtitle="Your workspace setup checklist">
      <Head>
        <title>Setup Guide | Qmova</title>
        <meta name="description" content="Complete your Qmova workspace setup step by step." />
      </Head>

      <div className="w-full space-y-5">
        <h1 className="sr-only">Setup Guide</h1>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-on-surface-variant">
            Follow these steps to get your workspace configured and ready for live traffic.
          </p>
          <Link href="/dashboard/service-desk">
            <Button type="button" variant="ghost" size="sm">
              Skip to Service Desk
            </Button>
          </Link>
        </div>

        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-24 w-full rounded-xl" />
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-20 w-full rounded-xl" />
            ))}
          </div>
        ) : (
          <>
            <SectionCard>
              <SectionCardBody className="space-y-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-on-surface">
                    {doneCount} of {totalSteps} steps complete
                  </span>
                  <span className="font-semibold text-primary tabular-nums">{progress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-500"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                {progress === 100 && (
                  <Notice
                    tone="success"
                    title="All steps complete!"
                    action={
                      <Button
                        type="button"
                        variant="success"
                        size="sm"
                        onClick={() => markCompleteMutation.mutate()}
                        loading={markCompleteMutation.isPending}
                      >
                        Go Live
                        <ArrowRight className="size-3.5" />
                      </Button>
                    }
                  >
                    Your workspace is ready to receive customers.
                  </Notice>
                )}
              </SectionCardBody>
            </SectionCard>

            <div className="space-y-3">
              {visibleSteps.map((step) => {
                const isDone = getStepStatus(step);
                return (
                  <SectionCard
                    key={step.id}
                    className={cn(
                      'transition-colors',
                      isDone ? 'border-success/30 bg-success-soft/30' : 'hover:border-primary/40',
                    )}
                  >
                    <SectionCardBody className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                      <div className="flex min-w-0 items-start gap-3.5">
                        <div
                          className={cn(
                            'flex size-9 shrink-0 items-center justify-center rounded-lg border',
                            isDone
                              ? 'border-success bg-success text-white'
                              : 'border-border bg-muted text-on-surface-variant',
                          )}
                        >
                          {isDone ? <Check className="size-4" /> : step.icon}
                        </div>

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3
                              className={cn(
                                'text-sm font-semibold',
                                isDone ? 'text-on-surface-variant line-through' : 'text-on-surface',
                              )}
                            >
                              {step.title}
                            </h3>
                            {isDone && (
                              <Badge tone="success" size="sm">
                                Completed
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs leading-relaxed text-on-surface-variant">
                            {step.description}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:pl-4">
                        {!isDone && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              persistStepComplete(step.id);
                              toast.success(`"${step.title}" marked as complete.`);
                            }}
                          >
                            Mark done
                          </Button>
                        )}

                        {step.id === 'qr' && !isDone && (
                          <>
                            {portalUrl && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                title="Copy public booking link"
                                onClick={() => handleSharePortal(true)}
                              >
                                <Copy className="size-3.5" />
                                Copy Link
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => handleSharePortal(false)}
                            >
                              {step.action || 'Open Booking Portal'}
                              <ChevronRight className="size-3.5" />
                            </Button>
                          </>
                        )}

                        {step.href && step.id !== 'qr' && !isDone && (
                          <Link href={step.href}>
                            <Button type="button" size="sm">
                              {step.action || 'Go'}
                              <ChevronRight className="size-3.5" />
                            </Button>
                          </Link>
                        )}
                      </div>
                    </SectionCardBody>
                  </SectionCard>
                );
              })}
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
