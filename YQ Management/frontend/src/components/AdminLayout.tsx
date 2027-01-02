import React, { useState, useRef, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import dynamic from 'next/dynamic';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Rocket,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react';
import { cn } from '../lib/utils';
import { useTheme, type Theme } from './ThemeProvider';
import { showsPoweredBy } from '@yq/shared';
import { BusinessMark } from './BusinessMark';
import { Logo } from './Logo';
import { DashboardTour } from './DashboardTour';
import { useAuth } from './AuthContext';
import { useLocation } from './LocationContext';
import { formatDateTime } from './visit-sheet/helpers';
import { bookingHref, bookingToastId, wasBookedHere } from '@/lib/booked-here';
import { locationZone } from '@/lib/branch-time';
import { fetchApi } from '../lib/api';
import { useUI } from './UIContext';
import { usePlan } from '../hooks/usePlan';
import { ESSENTIALS, useSetupStatus } from '../hooks/useSetupStatus';
import { useSocket } from './SocketProvider';
import {
  canAccessPath,
  getPrimaryNav,
  findActiveGroup,
  isSettingsItemActive,
  type SettingsNavGroup,
} from '../lib/navigation';
import { planWelcomeStorageKey, type OnboardingStatuses } from '../lib/onboarding-queue';
import { AdvancedPoliciesModal } from './onboarding/AdvancedPoliciesModal';
import { OnboardingStepBadge, useOnboardingQueue } from './onboarding/useOnboardingQueue';
import { Button, Badge } from './ui';
import { ConnectionBanner, QueuedActionsBar } from './offline/ConnectionBanner';
import { TicketAllowanceBanner } from './TicketAllowanceBanner';
import { NavIcon } from './shell/NavIcon';
import { userInitials } from '@/lib/user-initials';
import { DisplaysDialog } from './shell/DisplaysDialog';
import { CopilotSidebar } from './copilot/CopilotSidebar';

const QueueMigrationModal = dynamic(
  () => import('./modals/QueueMigrationModal').then((mod) => mod.QueueMigrationModal),
  { ssr: false },
);
const PlanGateModal = dynamic(() => import('./PlanGateModal').then((mod) => mod.PlanGateModal), {
  ssr: false,
});
const PlanWelcomeModal = dynamic(
  () => import('./PlanWelcomeModal').then((mod) => mod.PlanWelcomeModal),
  { ssr: false },
);
const WelcomeModal = dynamic(
  () => import('./modals/WelcomeModal').then((mod) => mod.WelcomeModal),
  { ssr: false },
);
const TeamChatPanel = dynamic(
  () => import('./TeamChatPanel').then((mod) => mod.TeamChatPanel),
  { ssr: false },
);

interface AdminLayoutProps {
  children: React.ReactNode;
  pageTitle?: string;
  pageSubtitle?: string;
  topNavLinks?: { label: string; href: string }[];
  settingsMode?: boolean;
  settingsNavGroups?: SettingsNavGroup[];
  noPadding?: boolean;
  settingsHeaderAction?: React.ReactNode;
  hideSettingsTabs?: boolean;
}

export default function AdminLayout({
  children,
  pageTitle,
  settingsMode = false,
  settingsNavGroups = [],
  noPadding = false,
}: AdminLayoutProps) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const { user, logout } = useAuth();
  const { activeLocationId, setActiveLocationId, allowedLocations: locations } = useLocation();
  const { socket } = useSocket();
  // Staff who make bookings can also make them through Copilot.
  const mayUseCopilot =
    user?.role !== 'STAFF' ||
    ['appointments', 'service-desk'].some((page) => user?.allowedPages?.includes(page));
  const {
    isSidebarCollapsed,
    toggleSidebar,
    setSidebarCollapsed,
    isCopilotOpen,
    toggleCopilot,
    setCopilotOpen,
  } = useUI();
  const plan = usePlan();
  const queryClient = useQueryClient();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [displaysOpen, setDisplaysOpen] = useState(false);
  const [teamChatOpen, setTeamChatOpen] = useState(false);
  const [tenantDropdownOpen, setTenantDropdownOpen] = useState(false);
  const [showQueueMigration, setShowQueueMigration] = useState(true);
  const [planWelcomeDismissed, setPlanWelcomeDismissed] = useState(false);

  const locationDropdownRef = useRef<HTMLDivElement>(null);
  const profileDropdownRef = useRef<HTMLDivElement>(null);
  const tenantDropdownRef = useRef<HTMLDivElement>(null);

  // Track sidebar collapse state when Copilot auto-collapses the navigation rail
  const prevCopilotOpenRef = useRef(isCopilotOpen);
  const wasCollapsedBeforeCopilotRef = useRef<boolean | null>(null);

  useEffect(() => {
    const prev = prevCopilotOpenRef.current;
    prevCopilotOpenRef.current = isCopilotOpen;
    if (prev === isCopilotOpen) return;

    if (isCopilotOpen) {
      wasCollapsedBeforeCopilotRef.current = isSidebarCollapsed;
      if (!isSidebarCollapsed) {
        setSidebarCollapsed(true, { persist: false });
      }
    } else if (!isCopilotOpen && wasCollapsedBeforeCopilotRef.current === false) {
      setSidebarCollapsed(false, { persist: false });
      wasCollapsedBeforeCopilotRef.current = null;
    } else if (!isCopilotOpen) {
      wasCollapsedBeforeCopilotRef.current = null;
    }
  }, [isCopilotOpen, isSidebarCollapsed, setSidebarCollapsed]);

  // Inline toast bridge
  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail?.type === 'success') toast.success(detail.message);
      else if (detail?.type === 'error') toast.error(detail.message);
      else toast(detail?.message || '');
    };
    window.addEventListener('admin-toast', handler);
    return () => window.removeEventListener('admin-toast', handler);
  }, []);

  // Real-time socket toast notifications
  useEffect(() => {
    if (!socket || !user?.tenantId) return;

    // Other branches have their own team.
    const isOurs = (data: AnyFixMe) => !data?.locationId || locations.some((l) => l.id === data.locationId);

    // Open calendars redraw by themselves when a booking is made or moved elsewhere.
    const refreshBookings = (data: AnyFixMe) => {
      if (!isOurs(data)) return;
      void queryClient.invalidateQueries({ queryKey: ['schedule-view'] });
      void queryClient.invalidateQueries({ queryKey: ['appointments'] });
      refreshWaitlist(data);
    };

    const refreshWaitlist = (data: AnyFixMe) => {
      if (!isOurs(data)) return;
      for (const key of ['waitlist', 'waitlist-offers', 'waitlist-count'])
        void queryClient.invalidateQueries({ queryKey: [key] });
    };

    const handleAppointment = (data: AnyFixMe) => {
      if (!isOurs(data)) return;
      refreshBookings(data);
      if (data.quiet || wasBookedHere(data.appointmentId)) return;
      const zone = locationZone(locations, data.locationId, null);
      toast.success('New booking', {
        description: [data.serviceName, formatDateTime(data.scheduledStart, zone)].filter(Boolean).join(', '),
        duration: 8000,
        id: bookingToastId(data.appointmentId),
        action: { label: 'Show', onClick: () => router.push(bookingHref(data, zone)) },
      });
    };

    const handleLongWait = (data: AnyFixMe) => {
      if (!isOurs(data)) return;
      toast.warning(`${data.ticket} has waited ${data.minutes} minutes`, {
        id: `wait-${data.visitId}`,
        description: data.serviceName,
        duration: 30000,
      });
    };

    const handleInternalMessage = (msg: AnyFixMe) => {
      void queryClient.invalidateQueries({ queryKey: ['internal-messages'] });
      const myUid =
        (user as { id?: string; userId?: string } | null)?.id ||
        (user as { userId?: string } | null)?.userId;
      if (!teamChatOpen && msg?.senderId !== myUid) {
        toast.info(`Team message from ${msg?.senderName || 'Teammate'}`, {
          description: msg?.body,
          duration: 5000,
        });
      }
    };

    socket.on('APPOINTMENT_CREATED', handleAppointment);
    socket.on('APPOINTMENT_UPDATED', refreshBookings);
    socket.on('blockoff_created', refreshBookings);
    socket.on('blockoff_deleted', refreshBookings);
    socket.on('WAITLIST_UPDATED', refreshWaitlist);
    socket.on('WAIT_TOO_LONG', handleLongWait);
    socket.on('INTERNAL_MESSAGE', handleInternalMessage);
    return () => {
      socket.off('APPOINTMENT_CREATED', handleAppointment);
      socket.off('APPOINTMENT_UPDATED', refreshBookings);
      socket.off('blockoff_created', refreshBookings);
      socket.off('blockoff_deleted', refreshBookings);
      socket.off('WAITLIST_UPDATED', refreshWaitlist);
      socket.off('WAIT_TOO_LONG', handleLongWait);
      socket.off('INTERNAL_MESSAGE', handleInternalMessage);
    };
  }, [socket, user?.tenantId, user, queryClient, teamChatOpen, locations, router]);

  const { data: unreadTeamData } = useQuery<{ count: number }>({
    queryKey: ['internal-messages', 'unread-count'],
    queryFn: () => fetchApi('/internal-messages/unread-count').catch(() => ({ count: 0 })),
    enabled: Boolean(user),
    refetchInterval: 30000,
  });
  const teamUnreadCount = unreadTeamData?.count || 0;

  const { data: tenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me'),
    enabled: Boolean(user),
  });

  // Policy acceptance resolution
  const userHasAcceptedFromProfile = Boolean(
    user?.policyAcceptances?.some((p: AnyFixMe) => p.policy?.type === 'TERMS_OF_SERVICE') &&
      user?.policyAcceptances?.some((p: AnyFixMe) => p.policy?.type === 'PRIVACY_POLICY'),
  );

  const [isLocallyAccepted, setIsLocallyAccepted] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    if (userHasAcceptedFromProfile) return true;
    const userId = user?.id;
    if (userId && localStorage.getItem(`qmova_policies_accepted_${userId}`) === 'true') {
      return true;
    }
    return localStorage.getItem('qmova_policies_accepted_v1') === 'true';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (userHasAcceptedFromProfile && user?.id) {
      localStorage.setItem(`qmova_policies_accepted_${user.id}`, 'true');
      localStorage.setItem('qmova_policies_accepted_v1', 'true');
    }
  }, [user?.id, userHasAcceptedFromProfile]);

  const {
    data: acceptedPolicies,
    isLoading: isLoadingPolicies,
    isError: isPoliciesError,
  } = useQuery({
    queryKey: ['policies', 'accepted', user?.id],
    queryFn: () => fetchApi('/policies/accepted'),
    enabled: !!user?.id && !isLocallyAccepted && !userHasAcceptedFromProfile,
    staleTime: Infinity,
    retry: 1,
  });

  useEffect(() => {
    if (Array.isArray(acceptedPolicies) && user?.id) {
      const hasTos = acceptedPolicies.some((p: AnyFixMe) => p.policy?.type === 'TERMS_OF_SERVICE');
      const hasPrivacy = acceptedPolicies.some((p: AnyFixMe) => p.policy?.type === 'PRIVACY_POLICY');
      if (hasTos && hasPrivacy) {
        localStorage.setItem(`qmova_policies_accepted_${user.id}`, 'true');
        localStorage.setItem('qmova_policies_accepted_v1', 'true');
      }
    }
  }, [acceptedPolicies, user?.id]);

  const hasAcceptedPolicies =
    isLocallyAccepted ||
    userHasAcceptedFromProfile ||
    isLoadingPolicies ||
    isPoliciesError ||
    !user ||
    (Array.isArray(acceptedPolicies) &&
      acceptedPolicies.some((p: AnyFixMe) => p.policy?.type === 'TERMS_OF_SERVICE') &&
      acceptedPolicies.some((p: AnyFixMe) => p.policy?.type === 'PRIVACY_POLICY'));

  const isTenantAdmin = Boolean(
    user?.tenantId && ['SUPER_ADMIN', 'OWNER', 'ADMIN'].includes(user?.role || ''),
  );

  const [hasSeenWelcome, setHasSeenWelcome] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return (
      localStorage.getItem('hasSeenIntro') === 'true' ||
      localStorage.getItem('qmova_welcome_seen') === 'true'
    );
  });

  const activeTab = typeof router.query.tab === 'string' ? router.query.tab : null;
  const activeSettingsGroup = settingsMode
    ? findActiveGroup(settingsNavGroups, router.pathname, activeTab)
    : undefined;

  const activeLocation =
    activeLocationId === 'all'
      ? { id: 'all', name: 'All Locations' }
      : locations.find((l: AnyFixMe) => l.id === activeLocationId) || locations[0];

  const isExecutive =
    user?.role === 'OWNER' || user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

  const navItems = getPrimaryNav(user);

  const isSuperAdmin = user?.role === 'SUPER_ADMIN';

  const { data: superAdminTenants } = useQuery({
    queryKey: ['super-admin-tenants-all'],
    queryFn: () => fetchApi('/super-admin/tenants'),
    enabled: !!isSuperAdmin,
  });

  const isAccessDenied = !canAccessPath(user, router.pathname);

  useEffect(() => {
    if (isAccessDenied && router.isReady) {
      router.replace(user?.role === 'STAFF' ? '/dashboard/my-desk' : '/dashboard');
      window.dispatchEvent(
        new CustomEvent('admin-toast', {
          detail: {
            message: 'Access Denied: You do not have permission to view this page.',
            type: 'error',
          },
        }),
      );
    }
  }, [isAccessDenied, router, user?.role]);

  const isStaff = user?.role === 'STAFF';
  const sidebarNavItems = isStaff
    ? [{ id: 'my-desk', label: 'My Desk', href: '/dashboard/my-desk', icon: 'desk', tourId: undefined as string | undefined }]
    : navItems;
  const runsBusiness = ['SUPER_ADMIN', 'ADMIN', 'OWNER'].includes(user?.role ?? '');
  const setup = useSetupStatus(tenant, Boolean(runsBusiness && user?.tenantId));
  const [monthAgo] = useState(() => Date.now() - 30 * 86_400_000);
  const settledIn = new Date(tenant?.createdAt ?? 0).getTime() < monthAgo;
  const footerLinks = isStaff
    ? [
        { label: 'Your profile', href: '/dashboard/settings/personal', icon: 'manage_accounts', id: 'tour-personal-settings-nav' },
        { label: 'Email alerts', href: '/dashboard/settings/alerts', icon: 'notifications', id: undefined as string | undefined },
      ]
    : [
        ...(canAccessPath(user, '/dashboard/settings')
          ? [{ label: 'Settings', href: '/dashboard/settings', icon: 'settings', id: 'tour-settings-nav' }]
          : []),
        { label: 'Switch to My Desk', href: '/dashboard/my-desk', icon: 'desk', id: undefined as string | undefined },
        runsBusiness
          ? { label: 'Setup guide and help', href: '/dashboard/setup-guide', icon: 'help', id: undefined }
          : { label: 'Help', href: '/help', icon: 'help', id: undefined },
      ];

  const isActive = (path: string) => {
    if (path === '/dashboard') {
      return router.pathname === '/dashboard';
    }
    return router.pathname.startsWith(path);
  };

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (locationDropdownRef.current && !locationDropdownRef.current.contains(e.target as Node)) {
        setLocationOpen(false);
      }
      if (profileDropdownRef.current && !profileDropdownRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
      if (tenantDropdownRef.current && !tenantDropdownRef.current.contains(e.target as Node)) {
        setTenantDropdownOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setLocationOpen(false);
        setProfileOpen(false);
        setTenantDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const openCommandPalette = useCallback(() => {
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }),
    );
  }, []);

  const hasQueuePermissions =
    user?.role === 'SUPER_ADMIN' || user?.role === 'OWNER' || user?.role === 'ADMIN';
  const unlinkedQueues =
    tenant?.queues?.filter((q: AnyFixMe) => !q.services || q.services.length === 0) || [];
  const services = tenant?.services || [];

  const planGateShown =
    !!user?.tenantId &&
    !plan.isLoading &&
    (plan.hasNoPlan || (!plan.canAccess && !router.pathname.startsWith('/dashboard/settings')));
  const onboardingCompleted = user?.personalSettings?.onboardingCompleted !== false;

  const planStepStatus = (): OnboardingStatuses['plan'] => {
    if (!user) return 'unknown';
    if (!isTenantAdmin || planWelcomeDismissed) return 'done';
    if (plan.isLoading) return 'unknown';
    // The trial is already shown in the sidebar; only a paid plan gets a message.
    if (!plan.canAccess || !plan.planName || plan.isTrialActive) return 'done';
    if (
      typeof window !== 'undefined' &&
      localStorage.getItem(planWelcomeStorageKey(plan.planName, plan.status))
    ) {
      return 'done';
    }
    return 'pending';
  };

  const onboardingStatuses: OnboardingStatuses = {
    welcome: !user
      ? 'unknown'
      : !hasSeenWelcome && isTenantAdmin && onboardingCompleted
      ? 'pending'
      : 'done',
    plan: planStepStatus(),
    policies: !user
      ? 'unknown'
      : !user.tenantId || !onboardingCompleted
      ? 'done'
      : isLoadingPolicies
      ? 'unknown'
      : hasAcceptedPolicies
      ? 'done'
      : 'pending',
    'queue-migration': !hasQueuePermissions
      ? 'done'
      : tenant === undefined
      ? 'unknown'
      : showQueueMigration && unlinkedQueues.length > 0
      ? 'pending'
      : 'done',
  };

  const onboarding = useOnboardingQueue(onboardingStatuses, planGateShown);
  const canStartTour = onboarding.settled;

  const homeHref = user?.role === 'STAFF' ? '/dashboard/my-desk' : '/dashboard/service-desk';
  const collapsed = isSidebarCollapsed;

  const renderPlanNoticeCard = () => {
    if (plan.isLoading || collapsed) return null;
    if (user?.role !== 'SUPER_ADMIN' && user?.role !== 'ADMIN' && user?.role !== 'OWNER') {
      return null;
    }

    if (plan.status === 'EXPIRED' || plan.status === 'CANCELLED') {
      return (
        <div className="rounded-xl border border-danger/30 bg-danger-soft p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-danger">
              {plan.status === 'CANCELLED' ? 'Plan cancelled' : 'Trial expired'}
            </span>
            <AlertTriangle className="size-3.5 text-danger shrink-0" />
          </div>
          <p className="text-[11px] text-on-surface-variant leading-snug">
            Select a plan to restore full workspace access.
          </p>
          <Link
            href="/dashboard/settings/billing"
            className="block w-full rounded-lg bg-red-600 py-1.5 text-center text-xs font-medium text-white hover:bg-red-700 transition-colors"
          >
            View plans
          </Link>
        </div>
      );
    }

    if (plan.status === 'TRIAL') {
      return (
        <div className="rounded-xl border border-border bg-surface-container-low p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-on-surface">Free trial</span>
            <Badge tone="info" size="sm">
              {plan.trialDaysLeft > 0 ? `${plan.trialDaysLeft}d left` : 'Ending'}
            </Badge>
          </div>
          <p className="text-[11px] text-on-surface-variant leading-snug">
            Choose a plan before it ends, so customers can keep joining.
          </p>
          <Link
            href="/dashboard/settings/billing"
            className="block w-full rounded-lg border border-border bg-card py-1.5 text-center text-xs font-medium text-on-surface hover:bg-surface-container transition-colors"
          >
            Manage plan
          </Link>
        </div>
      );
    }

    if (!tenant?.setupComplete) return null;

    if (!plan.status && user?.role !== 'SUPER_ADMIN') {
      return (
        <div className="rounded-xl border border-border bg-surface-container-low p-3 space-y-2">
          <p className="text-xs font-semibold text-on-surface">Choose a plan</p>
          <p className="text-[11px] text-on-surface-variant leading-snug">
            Subscribe to unlock automated notifications and queues.
          </p>
          <Link
            href="/dashboard/settings/billing"
            className="block w-full rounded-lg bg-primary py-1.5 text-center text-xs font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            View plans
          </Link>
        </div>
      );
    }

    if (plan.status === 'PAST_DUE') {
      return (
        <div className="rounded-xl border border-warning/30 bg-warning-soft p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-warning">Payment past due</span>
          </div>
          <p className="text-[11px] text-on-surface-variant leading-snug">
            Update your payment method to avoid service interruption.
          </p>
          <Link
            href="/dashboard/settings/billing"
            className="block w-full rounded-lg border border-warning/40 bg-card py-1.5 text-center text-xs font-medium text-on-surface hover:bg-surface-container transition-colors"
          >
            Update payment
          </Link>
        </div>
      );
    }

    if (plan.status === 'PENDING_PAYMENT') {
      return (
        <div className="rounded-xl border border-info/30 bg-info-soft p-3 space-y-2">
          <span className="text-xs font-semibold text-info">Payment processing</span>
          <p className="text-[11px] text-on-surface-variant leading-snug">
            Your payment is currently being verified.
          </p>
          <Link
            href="/dashboard/settings/billing"
            className="block w-full rounded-lg border border-border bg-card py-1.5 text-center text-xs font-medium text-on-surface hover:bg-surface-container transition-colors"
          >
            View billing
          </Link>
        </div>
      );
    }

    return null;
  };

  // The same switch as on the pages customers see.
  const ownLogo: string | undefined =
    (tenant?.branding?.enabled !== false && tenant?.branding?.logoUrl) || undefined;

  const renderMainSidebarContent = (onCloseMobile?: () => void) => (
    <div className="flex h-full w-full flex-col bg-sidebar text-sidebar-foreground">
      {/* Brand header */}
      <div
        className={cn(
          'flex h-header-h shrink-0 items-center border-b border-sidebar-border',
          collapsed ? 'justify-center px-2' : 'justify-between px-4',
        )}
      >
        {!collapsed && (
          <Link
            href={homeHref}
            onClick={onCloseMobile}
            className="flex min-w-0 flex-col focus:outline-none"
          >
            {ownLogo ? <BusinessMark name={tenant.name} logoUrl={ownLogo} /> : <Logo height={28} href="" />}
          </Link>
        )}

        <button
          type="button"
          onClick={toggleSidebar}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="hidden md:flex size-8 items-center justify-center rounded-lg text-on-surface-variant hover:bg-sidebar-accent hover:text-on-surface transition-colors cursor-pointer shrink-0"
        >
          {collapsed ? (
            <PanelLeftOpen className="size-4" strokeWidth={1.75} />
          ) : (
            <PanelLeftClose className="size-4" strokeWidth={1.75} />
          )}
        </button>

        {onCloseMobile && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="md:hidden relative pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5 size-8 flex items-center justify-center rounded-lg text-on-surface-variant hover:bg-sidebar-accent cursor-pointer"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* Primary Links */}
      <nav aria-label="Main navigation" className="min-h-0 flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        {sidebarNavItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              id={item.tourId}
              onClick={onCloseMobile}
              title={collapsed ? item.label : undefined}
              className={cn(
                'flex items-center rounded-lg text-sm leading-5 transition-colors',
                collapsed ? 'mx-auto size-10 justify-center' : 'gap-3 px-3 py-2',
                active
                  ? 'bg-info-soft font-semibold text-info'
                  : 'font-medium text-on-surface-variant hover:bg-sidebar-accent hover:text-on-surface',
              )}
            >
              <NavIcon name={item.icon} />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}

        {/* Until everything works, or the first customers came and a month went by. */}
        {!collapsed && setup.isReady && setup.doneCount < ESSENTIALS.length && !(setup.isDone('first-visit') && settledIn) && (
          <div className="pt-3">
            <Link
              href="/dashboard/setup-guide"
              onClick={onCloseMobile}
              className="block rounded-xl border border-primary/25 bg-info-soft/50 p-3 hover:bg-info-soft transition-colors"
            >
              <span className="flex items-center gap-2 text-xs font-semibold text-info">
                <Rocket className="size-3.5 shrink-0" strokeWidth={1.75} />
                Get ready to open
              </span>
              <span className="mt-1 block text-xs leading-snug text-on-surface-variant">
                {setup.doneCount} of {ESSENTIALS.length} done. Next:{' '}
                {ESSENTIALS.find((g) => !setup.isDone(g.id))?.title.replace(/^./, (c) => c.toLowerCase())}.
              </span>
            </Link>
          </div>
        )}
      </nav>
      {ownLogo && !collapsed && showsPoweredBy(tenant.planFeatures, tenant.customerExperience) && (
        <div className="flex shrink-0 items-center gap-2 px-5 pb-4 pt-2 text-xs text-on-surface-variant">
          Runs on <Logo height={18} href="" />
        </div>
      )}

      {/* Footer (Plan Card + Bottom Utility Links) */}
      <div className="shrink-0 border-t border-sidebar-border p-2.5 space-y-2.5">
        {renderPlanNoticeCard()}

        <div className="space-y-0.5">
          {!isStaff && (
            <button
              type="button"
              onClick={() => {
                onCloseMobile?.();
                setDisplaysOpen(true);
              }}
              title={collapsed ? 'Displays & QR' : undefined}
              className={cn(
                'flex w-full items-center rounded-lg text-sm leading-5 font-medium text-on-surface-variant transition-colors hover:bg-sidebar-accent hover:text-on-surface cursor-pointer',
                collapsed ? 'mx-auto size-10 justify-center' : 'gap-3 px-3 py-2',
              )}
            >
              <NavIcon name="qr_code_scanner" />
              {!collapsed && <span className="truncate">Displays & QR</span>}
            </button>
          )}
          {footerLinks.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                id={item.id}
                onClick={onCloseMobile}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'flex items-center rounded-lg text-sm leading-5 transition-colors',
                  collapsed ? 'mx-auto size-10 justify-center' : 'gap-3 px-3 py-2',
                  active
                    ? 'bg-info-soft font-semibold text-info'
                    : 'font-medium text-on-surface-variant hover:bg-sidebar-accent hover:text-on-surface',
                )}
              >
                <NavIcon name={item.icon} />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );

  const effectiveSettingsPath =
    router.pathname === '/dashboard/settings/staff-view' ? '/dashboard/settings/team' : router.pathname;
  const effectiveSettingsTab =
    router.pathname === '/dashboard/settings/staff-view' ? 'staff-view' : activeTab;
  const activeSettingsItem = settingsMode
    ? activeSettingsGroup?.items.find((i) =>
        isSettingsItemActive(i, effectiveSettingsPath, effectiveSettingsTab),
      )
    : undefined;

  const headerBreadcrumbLabel = settingsMode
    ? activeSettingsItem?.label || pageTitle || 'Settings'
    : pageTitle || tenant?.name || 'Workspace';

  const initials = userInitials(user);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-canvas text-on-surface font-body-md antialiased">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:text-sm focus:font-semibold focus:text-info-foreground"
      >
        Skip to content
      </a>
      {/* Gatekeepers & First-Login Onboarding Queue */}
      {!plan.isLoading && plan.hasNoPlan && !!user?.tenantId && <PlanGateModal mode="no-plan" />}
      {!plan.isLoading &&
        !plan.hasNoPlan &&
        !plan.canAccess &&
        !!user?.tenantId &&
        !router.pathname.startsWith('/dashboard/settings') && <PlanGateModal mode="expired" />}

      <OnboardingStepBadge current={onboarding.current} progress={onboarding.progress} />

      {onboarding.current === 'welcome' && (
        <WelcomeModal
          isOpen
          onClose={() => {
            localStorage.setItem('hasSeenIntro', 'true');
            localStorage.setItem('qmova_welcome_seen', 'true');
            setHasSeenWelcome(true);
          }}
        />
      )}
      {onboarding.current === 'plan' && (
        <PlanWelcomeModal onDismiss={() => setPlanWelcomeDismissed(true)} />
      )}
      {onboarding.current === 'policies' && (
        <AdvancedPoliciesModal onAccepted={() => setIsLocallyAccepted(true)} userId={user?.id} />
      )}
      {canStartTour && <DashboardTour canStart />}

      {/* Desktop Left Sidebar (replaced by dedicated Settings sidebar when inside Settings) */}
      {!settingsMode && (
        <aside
          aria-label="Primary Sidebar"
          className={cn(
            'hidden md:flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out overflow-hidden',
            collapsed ? 'w-[64px]' : 'w-sidebar-w',
          )}
        >
          {renderMainSidebarContent()}
        </aside>
      )}

      {/* Mobile Left Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-[110] flex bg-black/50 backdrop-blur-xs md:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="h-full w-[264px] border-r border-sidebar-border bg-sidebar shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderMainSidebarContent(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Center Column */}
      <div className="flex min-w-0 flex-1 flex-col h-full overflow-hidden">
        <ConnectionBanner />
        <QueuedActionsBar />
        <TicketAllowanceBanner />

        {/* Single Compact 52px TopAppBar */}
        <header className="h-header-h shrink-0 border-b border-border bg-card/95 backdrop-blur-xs px-4 sm:px-5 flex items-center justify-between gap-3 z-40">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden relative pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5 size-8 flex items-center justify-center rounded-lg border border-border text-on-surface-variant hover:bg-surface-container cursor-pointer shrink-0"
            >
              <Menu className="size-4" strokeWidth={1.75} />
            </button>
            {settingsMode ? (
              <nav aria-label="Settings breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
                <Link
                  href="/dashboard/settings"
                  className="inline-flex shrink-0 items-center gap-1 text-on-surface-variant hover:text-on-surface"
                >
                  <ArrowLeft className="size-3.5" strokeWidth={1.75} aria-hidden />
                  Settings
                </Link>
                {activeSettingsGroup && (
                  <>
                    <ChevronRight className="hidden size-3.5 shrink-0 text-outline sm:inline" aria-hidden />
                    <span className="hidden shrink-0 text-on-surface-variant sm:inline">
                      {activeSettingsGroup.label}
                    </span>
                  </>
                )}
                <ChevronRight className="size-3.5 shrink-0 text-outline" aria-hidden />
                <span className="truncate font-semibold text-on-surface">
                  {headerBreadcrumbLabel}
                </span>
              </nav>
            ) : (
              <span className="truncate text-sm font-medium text-on-surface-variant">
                {headerBreadcrumbLabel}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Search Command Palette Trigger */}
            {(
              <button
                type="button"
                onClick={openCommandPalette}
                title="Quick jump & search (Ctrl+K)"
                className="hidden sm:inline-flex h-8 items-center gap-2 rounded-lg border border-border bg-surface-container-low px-2.5 text-[0.8125rem] font-medium text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors cursor-pointer"
              >
                <Search className="size-3.5 text-outline" strokeWidth={1.75} />
                <span className="hidden lg:inline">Search</span>
                <kbd className="rounded border border-border bg-card px-1 py-0.5 font-mono text-[0.6875rem] leading-none text-outline">
                  ⌘K
                </kbd>
              </button>
            )}

            {/* Location Selector (also picks the branch for Branch settings) */}
            {(
              <div className="relative hidden sm:block" ref={locationDropdownRef}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setLocationOpen((o) => !o)}
              >
                <MapPin className="size-3.5 text-primary" strokeWidth={1.75} />
                <span className="max-w-[120px] truncate">
                  {activeLocation?.name || 'Locations'}
                </span>
                <ChevronDown className="size-3.5 text-outline" strokeWidth={1.75} />
              </Button>

              {locationOpen && (
                <div
                  className="absolute right-0 top-full mt-1.5 w-56 rounded-xl border border-border bg-popover p-1 shadow-lg z-[100]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-outline">
                    Location
                  </p>
                  {isExecutive && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveLocationId('all');
                        setLocationOpen(false);
                      }}
                      className={cn(
                        'flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer',
                        activeLocationId === 'all'
                          ? 'bg-info-soft text-info font-semibold'
                          : 'text-on-surface hover:bg-surface-container',
                      )}
                    >
                      <span>All Locations</span>
                      {activeLocationId === 'all' && <Check className="size-3.5" />}
                    </button>
                  )}

                  {locations.length > 0 ? (
                    locations.map((loc: AnyFixMe) => (
                      <button
                        key={loc.id}
                        type="button"
                        onClick={() => {
                          setActiveLocationId(loc.id);
                          setLocationOpen(false);
                        }}
                        className={cn(
                          'flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer',
                          activeLocationId === loc.id
                            ? 'bg-info-soft text-info font-semibold'
                            : 'text-on-surface hover:bg-surface-container',
                        )}
                      >
                        <span className="truncate">{loc.name}</span>
                        {activeLocationId === loc.id && <Check className="size-3.5 shrink-0" />}
                      </button>
                    ))
                  ) : (
                    <div className="px-3 py-2 text-xs text-on-surface-variant">No locations found</div>
                  )}

                  <div className="mt-1 border-t border-border pt-1">
                    <Link
                      href="/dashboard/settings/operations?tab=locations"
                      onClick={() => setLocationOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                    >
                      <Settings className="size-3.5" strokeWidth={1.75} />
                      <span>Manage Locations</span>
                    </Link>
                  </div>
                </div>
              )}
              </div>
            )}

            {/* Super Admin Workspace Switcher */}
            {isSuperAdmin && (
              <div className="relative hidden md:block" ref={tenantDropdownRef}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setTenantDropdownOpen((o) => !o)}
                  title="Switch Active Workspace"
                >
                  <Building2 className="size-3.5 text-primary" strokeWidth={1.75} />
                  <span className="max-w-[110px] truncate">{tenant?.name || 'Workspace'}</span>
                  <ChevronDown className="size-3.5 text-outline" strokeWidth={1.75} />
                </Button>

                {tenantDropdownOpen && (
                  <div
                    className="absolute right-0 top-full mt-1.5 w-64 rounded-xl border border-border bg-popover p-1 shadow-lg z-[100] max-h-80 overflow-y-auto"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between px-3 py-1.5 border-b border-border mb-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-outline">
                        Switch Workspace
                      </span>
                      <Link
                        href="/super-admin"
                        className="text-[11px] font-medium text-info hover:underline"
                      >
                        Admin Panel
                      </Link>
                    </div>
                    {(superAdminTenants || []).map((t: AnyFixMe) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={async () => {
                          setTenantDropdownOpen(false);
                          try {
                            await fetchApi('/auth/switch-tenant', {
                              method: 'POST',
                              body: JSON.stringify({ tenantId: t.id }),
                            });
                            await queryClient.invalidateQueries();
                            toast.success(`Switched to ${t.name}`);
                            router.reload();
                          } catch (err: unknown) {
                            const msg = err instanceof Error ? err.message : 'Failed to switch workspace';
                            toast.error(msg);
                          }
                        }}
                        className={cn(
                          'flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors cursor-pointer',
                          tenant?.id === t.id
                            ? 'bg-info-soft text-info font-semibold'
                            : 'text-on-surface hover:bg-surface-container',
                        )}
                      >
                        <span className="truncate">{t.name}</span>
                        {tenant?.id === t.id && <Check className="size-3.5 shrink-0" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Team Chat Toggle Button (all workspace roles) */}
            {user && (
              <Button
                type="button"
                variant={teamChatOpen ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => {
                  const next = !teamChatOpen;
                  setTeamChatOpen(next);
                  if (next) setCopilotOpen(false);
                }}
                aria-expanded={teamChatOpen}
                className={cn(
                  'relative',
                  teamChatOpen && 'border-primary/40 bg-info-soft text-info hover:bg-info-soft',
                )}
                title="Staff & Manager Team Chat"
                aria-label="Team Chat"
              >
                <MessageSquare className="size-3.5 text-primary" strokeWidth={1.75} />
                <span className="hidden md:inline">Team Chat</span>
                {teamUnreadCount > 0 && (
                  <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white tabular-nums">
                    {teamUnreadCount > 99 ? '99+' : teamUnreadCount}
                  </span>
                )}
              </Button>
            )}

            {/* Copilot Toggle Button */}
            {mayUseCopilot && (
              <Button
                type="button"
                variant={isCopilotOpen ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => {
                  if (!isCopilotOpen) setTeamChatOpen(false);
                  toggleCopilot();
                }}
                aria-expanded={isCopilotOpen}
                aria-label="Copilot"
                className={cn(
                  isCopilotOpen && 'border-primary/40 bg-info-soft text-info hover:bg-info-soft',
                )}
              >
                <Sparkles className="size-3.5 text-primary" strokeWidth={1.75} />
                <span className="hidden md:inline">Copilot</span>
              </Button>
            )}

            {/* Account Avatar Dropdown */}
            <div className="relative" ref={profileDropdownRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((p) => !p)}
                aria-expanded={profileOpen}
                title="Account & Preferences"
                aria-label="Your account"
                className="relative pointer-coarse:after:absolute pointer-coarse:after:-inset-1.5 flex size-8 items-center justify-center rounded-full border border-border bg-surface-container text-xs font-semibold text-on-surface hover:border-outline transition-colors cursor-pointer"
              >
                {initials}
              </button>

              {profileOpen && (
                <div
                  className="absolute right-0 top-full mt-2 w-72 rounded-xl border border-border bg-popover shadow-xl z-[100] overflow-hidden divide-y divide-border"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Account identity */}
                  <div className="p-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface-container text-xs font-semibold text-on-surface">
                        {initials}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-on-surface">
                          {user?.name || user?.email?.split('@')[0] || 'Operator'}
                        </p>
                        <p className="truncate text-xs text-on-surface-variant">
                          {user?.email || ''}
                        </p>
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center gap-2">
                      <Badge tone="neutral" size="sm">
                        {user?.role || 'User'}
                      </Badge>
                      {tenant?.name && (
                        <span className="truncate text-[11px] text-on-surface-variant">
                          {tenant.name}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Theme Switcher */}
                  <div className="p-3 space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-outline">
                      Appearance
                    </p>
                    <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-surface-container p-1">
                      {(
                        [
                          { id: 'light', label: 'Light', icon: Sun },
                          { id: 'system', label: 'Auto', icon: Monitor },
                          { id: 'dark', label: 'Dark', icon: Moon },
                        ] as { id: Theme; label: string; icon: React.ComponentType<{ className?: string }> }[]
                      ).map((opt) => {
                        const Icon = opt.icon;
                        const selected = theme === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setTheme(opt.id)}
                            className={cn(
                              'flex items-center justify-center gap-1 rounded-md py-1.5 text-xs font-medium transition-colors cursor-pointer',
                              selected
                                ? 'bg-card text-on-surface shadow-xs'
                                : 'text-on-surface-variant hover:text-on-surface',
                            )}
                          >
                            <Icon className="size-3.5" />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Links */}
                  <div className="p-1.5 space-y-0.5">
                    <Link
                      href="/dashboard/settings/personal"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-on-surface hover:bg-surface-container"
                    >
                      <span className="flex items-center gap-2">
                        <UserIcon className="size-4 text-on-surface-variant" strokeWidth={1.75} />
                        Profile Settings
                      </span>
                      <ChevronRight className="size-3.5 text-outline" />
                    </Link>

                    {user?.role !== 'STAFF' && canAccessPath(user, '/dashboard/settings') && (
                      <Link
                        href="/dashboard/settings"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-on-surface hover:bg-surface-container"
                      >
                        <span className="flex items-center gap-2">
                          <Settings className="size-4 text-on-surface-variant" strokeWidth={1.75} />
                          Workspace Settings
                        </span>
                        <ChevronRight className="size-3.5 text-outline" />
                      </Link>
                    )}

                    {isSuperAdmin && (
                      <Link
                        href="/super-admin"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-warning hover:bg-warning-soft"
                      >
                        <span className="flex items-center gap-2">
                          <Shield className="size-4" strokeWidth={1.75} />
                          Super Admin Portal
                        </span>
                        <ChevronRight className="size-3.5" />
                      </Link>
                    )}
                  </div>

                  {/* Sign out */}
                  <div className="p-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        logout();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                    >
                      <LogOut className="size-4" strokeWidth={1.75} />
                      <span>Sign out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Content Region */}
        <main
          id="main-content"
          tabIndex={-1}
          className={cn(
            'outline-none flex-1 min-h-0 bg-canvas flex flex-col',
            settingsMode && noPadding ? 'overflow-hidden' : 'overflow-y-auto',
          )}
        >
          <div
            className={cn(
              'flex-1 w-full min-w-0 flex flex-col',
              noPadding ? 'min-h-0' : 'p-5 sm:p-6 lg:p-7',
            )}
          >
            {!plan.isLoading &&
              !plan.canAccess &&
              !plan.hasNoPlan &&
              !!user?.tenantId &&
              router.pathname.startsWith('/dashboard/settings') && (
                <div className="mb-6 flex items-center gap-3 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-danger">
                  <AlertTriangle className="size-5 shrink-0" />
                  <div className="flex-1 text-xs">
                    <p className="font-semibold text-sm">Subscription Expired (Read-Only Mode)</p>
                    <p className="mt-0.5 text-on-surface-variant">
                      You currently only have access to settings and data exports.{' '}
                      <Link
                        href="/dashboard/settings/billing"
                        className="font-semibold text-danger underline"
                      >
                        Renew plan
                      </Link>{' '}
                      to restore full operations.
                    </p>
                  </div>
                </div>
              )}

            {isAccessDenied ? null : children}
          </div>
        </main>
      </div>

      {/* Right Push-Aside Team Chat Panel */}
      {user && teamChatOpen && (
        <aside
          aria-label="Team Chat"
          className="fixed inset-y-0 right-0 z-[115] w-full max-w-sm border-l border-border bg-card shadow-2xl md:static md:z-auto md:w-[360px] md:shrink-0 md:shadow-none"
        >
          <TeamChatPanel
            className="h-full rounded-none border-0"
            headerActions={
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label="Close Team Chat"
                onClick={() => setTeamChatOpen(false)}
              >
                <X className="size-4" />
              </Button>
            }
          />
        </aside>
      )}

      {/* Right Push-Aside Copilot Panel */}
      {mayUseCopilot && (
        <CopilotSidebar isOpen={isCopilotOpen} onClose={() => setCopilotOpen(false)} />
      )}

      {/* Onboarding Modals */}
      {onboarding.current === 'queue-migration' && (
        <QueueMigrationModal
          unlinkedQueues={unlinkedQueues}
          services={services}
          tenantId={tenant?.id}
          onComplete={() => setShowQueueMigration(false)}
          onCreateService={() => {
            setShowQueueMigration(false);
            router.push('/dashboard/services/new');
          }}
        />
      )}

      <DisplaysDialog open={displaysOpen} onOpenChange={setDisplaysOpen} />
    </div>
  );
}
