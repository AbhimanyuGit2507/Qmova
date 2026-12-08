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
  CalendarCheck,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Globe,
  LogOut,
  MapPin,
  Menu,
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
  Tv,
  User as UserIcon,
  WifiOff,
  X,
} from 'lucide-react';
import { getTenantUrl, slugify, cn } from '../lib/utils';
import { useTheme, type Theme } from './ThemeProvider';
import { Logo } from './Logo';
import { DashboardTour } from './DashboardTour';
import { WhatsAppStatusIndicator } from './WhatsAppStatusIndicator';
import { useAuth } from './AuthContext';
import { useLocation } from './LocationContext';
import { fetchApi } from '../lib/api';
import { useUI } from './UIContext';
import { usePlan } from '../hooks/usePlan';
import { useSocket } from './SocketProvider';
import { useIndustry } from '../hooks/useIndustry';
import {
  canAccessPath,
  findActiveGroup,
  isSettingsItemActive,
  type SettingsNavGroup,
} from '../lib/navigation';
import { planWelcomeStorageKey, type OnboardingStatuses } from '../lib/onboarding-queue';
import { AdvancedPoliciesModal } from './onboarding/AdvancedPoliciesModal';
import { OnboardingStepBadge, useOnboardingQueue } from './onboarding/useOnboardingQueue';
import { Button, Badge, Dialog, DialogTitle, DialogDescription } from './ui';
import { NavIcon } from './shell/NavIcon';
import { SettingsSidebar } from './shell/SettingsSidebar';
import { CopilotSidebar } from './copilot/CopilotSidebar';

const QueueMigrationModal = dynamic(
  () => import('./modals/QueueMigrationModal').then((mod) => mod.QueueMigrationModal),
  { ssr: false },
);
const ServiceModal = dynamic(
  () => import('./modals/ServiceModal').then((mod) => mod.ServiceModal),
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
  const industry = useIndustry();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [bookingPreviewExpanded, setBookingPreviewExpanded] = useState(false);
  const [tvModalOpen, setTvModalOpen] = useState(false);
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(() =>
    typeof window !== 'undefined' ? !navigator.onLine : false,
  );
  const [tenantDropdownOpen, setTenantDropdownOpen] = useState(false);
  const [showQueueMigration, setShowQueueMigration] = useState(true);
  const [planWelcomeDismissed, setPlanWelcomeDismissed] = useState(false);

  const locationDropdownRef = useRef<HTMLDivElement>(null);
  const previewDropdownRef = useRef<HTMLDivElement>(null);
  const profileDropdownRef = useRef<HTMLDivElement>(null);
  const tenantDropdownRef = useRef<HTMLDivElement>(null);

  // Track sidebar collapse state when Copilot auto-collapses the navigation rail
  const prevCopilotOpenRef = useRef(isCopilotOpen);
  const wasCollapsedBeforeCopilotRef = useRef<boolean | null>(null);

  useEffect(() => {
    const prev = prevCopilotOpenRef.current;
    prevCopilotOpenRef.current = isCopilotOpen;
    if (prev === isCopilotOpen) return;

    if (isCopilotOpen && !settingsMode) {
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
  }, [isCopilotOpen, settingsMode, isSidebarCollapsed, setSidebarCollapsed]);

  // Network connectivity events
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOffline = () => {
      setIsOffline(true);
      toast.error('Network disconnected. Live queue updates are paused.', { duration: 8000 });
    };
    const handleOnline = () => {
      setIsOffline(false);
      toast.success('Connection restored! Re-syncing live queue...', { duration: 4000 });
      queryClient.invalidateQueries();
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [queryClient]);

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

    const handleAppointment = (data: AnyFixMe) => {
      toast.success('New Appointment', {
        description: `${data.appointment?.customerName || 'A customer'} booked an appointment.`,
        duration: 8000,
      });
    };

    const handleToken = (data: AnyFixMe) => {
      toast.info('New Walk-in', {
        description: `${data.token?.customerName || 'A customer'} joined the queue.`,
        duration: 5000,
      });
    };

    socket.on('APPOINTMENT_CREATED', handleAppointment);
    socket.on('TOKEN_JOINED', handleToken);
    return () => {
      socket.off('APPOINTMENT_CREATED', handleAppointment);
      socket.off('TOKEN_JOINED', handleToken);
    };
  }, [socket, user?.tenantId]);

  const { data: tenant } = useQuery({
    queryKey: ['tenant', 'me'],
    queryFn: () => fetchApi('/tenant/me').catch(() => null),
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

  const navItems = isExecutive
    ? [
        { label: industry.navLabel, href: '/dashboard/service-desk', icon: industry.industryIcon, pageId: 'service-desk' },
        { label: 'Quick Check-In', href: '/dashboard/scan', icon: 'qr_code_scanner', pageId: 'service-desk' },
        { label: 'Analytics', href: '/dashboard/analytics', icon: 'analytics', pageId: 'analytics' },
        { label: 'Queues', href: '/dashboard/queues', icon: 'list_alt', pageId: 'queues', id: 'tour-queues-nav' },
        { label: 'Journeys', href: '/dashboard/journeys', icon: 'route', pageId: 'journeys', id: 'tour-journeys-nav' },
        { label: 'Schedule', href: '/dashboard/appointments', icon: 'calendar_today', pageId: 'appointments' },
        { label: 'Customers', href: '/dashboard/people', icon: 'people', pageId: 'people' },
        { label: 'Payments', href: '/dashboard/payments', icon: 'payments', pageId: 'payments' },
        { label: 'Inbox', href: '/dashboard/inbox', icon: 'support_agent', pageId: 'inbox' },
      ]
    : [
        { label: industry.navLabel, href: '/dashboard/service-desk', icon: industry.industryIcon, pageId: 'service-desk' },
        { label: 'Quick Check-In', href: '/dashboard/scan', icon: 'qr_code_scanner', pageId: 'service-desk' },
        { label: 'Inbox', href: '/dashboard/inbox', icon: 'support_agent', pageId: 'inbox' },
        { label: 'Schedule', href: '/dashboard/appointments', icon: 'calendar_today', pageId: 'appointments' },
        { label: 'Journeys', href: '/dashboard/journeys', icon: 'route', pageId: 'journeys', id: 'tour-journeys-nav' },
        { label: 'Queues', href: '/dashboard/queues', icon: 'list_alt', pageId: 'queues', id: 'tour-queues-nav' },
        { label: 'Customers', href: '/dashboard/people', icon: 'people', pageId: 'people' },
        { label: 'Payments', href: '/dashboard/payments', icon: 'payments', pageId: 'payments' },
        { label: 'Analytics', href: '/dashboard/analytics', icon: 'analytics', pageId: 'analytics' },
      ];

  const isSuperAdmin =
    user?.role === 'SUPER_ADMIN' ||
    (process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL &&
      user?.email?.toLowerCase() === process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL.toLowerCase());

  const { data: superAdminTenants } = useQuery({
    queryKey: ['super-admin-tenants-all'],
    queryFn: () => fetchApi('/super-admin/tenants'),
    enabled: !!isSuperAdmin,
  });

  const bottomItems = [
    ...(isSuperAdmin
      ? [{ label: 'Super Admin', href: '/super-admin', icon: 'shield', adminOnly: true, pageId: 'super-admin' }]
      : []),
    {
      label: 'Settings',
      href: '/dashboard/settings/workspace',
      icon: 'settings',
      id: 'tour-settings-nav',
      adminOnly: true,
      pageId: 'settings',
    },
  ];

  const hasPageAccess = (pageId?: string) => {
    if (!pageId || pageId === 'dashboard') return true;
    if (user?.role === 'SUPER_ADMIN' || user?.role === 'OWNER' || user?.role === 'ADMIN') return true;
    if (pageId === 'settings') {
      return user?.allowedPages?.some((p: string) => p.startsWith('settings-')) || false;
    }
    if (pageId === 'payments') {
      return (
        user?.allowedPages?.includes('payments') ||
        user?.allowedPages?.includes('people') ||
        user?.allowedPages?.includes('customers')
      );
    }
    return user?.allowedPages?.includes(pageId);
  };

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

  const actualNavItems =
    user?.role === 'STAFF'
      ? [{ label: 'My Desk', href: '/dashboard/my-desk', icon: 'desk', pageId: 'my-desk' }]
      : navItems;

  const filteredNavItems = actualNavItems.filter(
    (item) => user?.role === 'STAFF' || hasPageAccess(item.pageId),
  );
  const filteredBottomItems =
    user?.role === 'STAFF'
      ? [
          {
            label: 'Personal Settings',
            href: '/dashboard/settings/personal',
            icon: 'manage_accounts',
            pageId: 'personal-settings',
            adminOnly: false,
            id: 'tour-personal-settings-nav',
          },
        ]
      : bottomItems.filter((item) => hasPageAccess(item.pageId));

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
      if (previewDropdownRef.current && !previewDropdownRef.current.contains(e.target as Node)) {
        setPreviewOpen(false);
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
        setPreviewOpen(false);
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
    if (!plan.canAccess || (!plan.planName && !plan.isTrialActive)) return 'done';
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
  const collapsed = !settingsMode && isSidebarCollapsed;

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
            Upgrade anytime to keep uninterrupted access.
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
            className="block w-full rounded-lg bg-primary py-1.5 text-center text-xs font-medium text-white hover:bg-sky-600 transition-colors"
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
            <Logo width={122} height={20} href="" />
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
            className="md:hidden size-8 flex items-center justify-center rounded-lg text-on-surface-variant hover:bg-sidebar-accent cursor-pointer"
          >
            <X className="size-4" />
          </button>
        )}
      </div>

      {/* Primary Links */}
      <nav aria-label="Main navigation" className="min-h-0 flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        {filteredNavItems.map((item) => {
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              id={(item as { id?: string }).id}
              onClick={onCloseMobile}
              title={collapsed ? item.label : undefined}
              className={cn(
                'flex items-center rounded-lg text-[0.8125rem] leading-5 transition-colors',
                collapsed ? 'mx-auto size-9 justify-center' : 'gap-2.5 px-2.5 py-1.5',
                active
                  ? 'bg-info-soft font-semibold text-primary'
                  : 'font-medium text-on-surface-variant hover:bg-sidebar-accent hover:text-on-surface',
              )}
            >
              <NavIcon name={item.icon} />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </Link>
          );
        })}

        {!collapsed &&
          tenant &&
          !tenant.setupComplete &&
          (user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN' || user?.role === 'OWNER') && (
            <div className="pt-3">
              <Link
                href="/dashboard/setup-guide"
                onClick={onCloseMobile}
                className="block rounded-xl border border-primary/25 bg-info-soft/50 p-3 hover:bg-info-soft transition-colors"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-primary">
                  <Rocket className="size-3.5 shrink-0" strokeWidth={1.75} />
                  <span>Complete setup</span>
                </div>
                <p className="mt-1 text-[11px] text-on-surface-variant leading-snug">
                  Finish configuring branches, services, and queues.
                </p>
              </Link>
            </div>
          )}
      </nav>

      {/* Footer (Plan Card + Bottom Utility Links) */}
      <div className="shrink-0 border-t border-sidebar-border p-2.5 space-y-2.5">
        {renderPlanNoticeCard()}

        <div className="space-y-0.5">
          {filteredBottomItems.map((item) => {
            if (item.adminOnly && (!user || !['OWNER', 'ADMIN', 'SUPER_ADMIN'].includes(user.role))) {
              return null;
            }
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                id={(item as { id?: string }).id}
                onClick={onCloseMobile}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'flex items-center rounded-lg text-[0.8125rem] leading-5 transition-colors',
                  collapsed ? 'mx-auto size-9 justify-center' : 'gap-2.5 px-2.5 py-1.5',
                  active
                    ? 'bg-info-soft font-semibold text-primary'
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

  const initials = user?.email ? user.email.substring(0, 2).toUpperCase() : '??';

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-canvas text-on-surface font-body-md antialiased">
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

      {/* Desktop Left Sidebar */}
      <aside
        aria-label={settingsMode ? 'Settings Sidebar' : 'Primary Sidebar'}
        className={cn(
          'hidden md:flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out overflow-hidden',
          settingsMode ? 'w-[236px]' : collapsed ? 'w-[64px]' : 'w-sidebar-w',
        )}
      >
        {settingsMode ? (
          <SettingsSidebar
            groups={settingsNavGroups}
            pathname={router.pathname}
            activeTab={activeTab}
            backHref={homeHref}
          />
        ) : (
          renderMainSidebarContent()
        )}
      </aside>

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
            {settingsMode ? (
              <SettingsSidebar
                groups={settingsNavGroups}
                pathname={router.pathname}
                activeTab={activeTab}
                backHref={homeHref}
                onNavigate={() => setMobileOpen(false)}
                onCloseMobile={() => setMobileOpen(false)}
              />
            ) : (
              renderMainSidebarContent(() => setMobileOpen(false))
            )}
          </aside>
        </div>
      )}

      {/* Center Column */}
      <div className="flex min-w-0 flex-1 flex-col h-full overflow-hidden">
        {isOffline && (
          <div className="shrink-0 bg-red-600 px-4 py-1.5 text-center text-xs font-medium text-white flex items-center justify-center gap-2">
            <WifiOff className="size-3.5" />
            <span>You are offline. Changes will sync when reconnected.</span>
          </div>
        )}

        {/* Single Compact 52px TopAppBar */}
        <header className="h-header-h shrink-0 border-b border-border bg-card/95 backdrop-blur-xs px-4 sm:px-5 flex items-center justify-between gap-3 z-40">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden size-8 flex items-center justify-center rounded-lg border border-border text-on-surface-variant hover:bg-surface-container cursor-pointer shrink-0"
            >
              <Menu className="size-4" strokeWidth={1.75} />
            </button>
            {settingsMode ? (
              <nav aria-label="Settings breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[0.8125rem]">
                <span className="shrink-0 text-on-surface-variant">Settings</span>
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
              <span className="truncate text-[0.8125rem] font-medium text-on-surface-variant">
                {headerBreadcrumbLabel}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Mobile quick-exit back to operations when inside Settings */}
            {settingsMode && (
              <Link
                href={homeHref}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-surface-container-low px-2.5 text-xs font-medium text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface md:hidden"
              >
                <ArrowLeft className="size-3.5" strokeWidth={1.75} aria-hidden />
                <span>Workspace</span>
              </Link>
            )}

            {/* Search Command Palette Trigger (Workspace mode; Settings uses dedicated sidebar search + Ctrl+K) */}
            {!settingsMode && (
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

            {/* Location Selector (Workspace mode only; Settings manages all branches org-wide) */}
            {!settingsMode && (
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
                          ? 'bg-info-soft text-primary font-semibold'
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
                            ? 'bg-info-soft text-primary font-semibold'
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
                      href="/dashboard/settings/operations"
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
                        className="text-[11px] font-medium text-primary hover:underline"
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
                            ? 'bg-info-soft text-primary font-semibold'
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

            {/* Live Portal + Channel Health Popover (Workspace mode) */}
            {!settingsMode && (
              <div className="relative hidden sm:block" ref={previewDropdownRef}>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setPreviewOpen((o) => !o);
                  if (previewOpen) setBookingPreviewExpanded(false);
                }}
                title="Customer portals, TV displays & channel health"
              >
                <Globe className="size-3.5 text-on-surface-variant" strokeWidth={1.75} />
                <span className="hidden xl:inline">Live Portal</span>
                <ChevronDown className="size-3.5 text-outline" strokeWidth={1.75} />
              </Button>

              {previewOpen && (
                <div
                  className="absolute right-0 top-full mt-1.5 w-60 rounded-xl border border-border bg-popover p-1 shadow-lg z-[100]"
                  onClick={(e) => e.stopPropagation()}
                >
                  <p className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-outline">
                    Customer Views
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewOpen(false);
                      const locParam =
                        activeLocationId && activeLocationId !== 'all'
                          ? `?locationId=${activeLocationId}`
                          : '';
                      window.open(
                        getTenantUrl(tenant?.subdomain || '', `/tv/${tenant?.id}${locParam}`),
                        '_blank',
                      );
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer"
                  >
                    <Tv className="size-4 text-primary" strokeWidth={1.75} />
                    <span>Global TV Display</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPreviewOpen(false);
                      setTvModalOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer"
                  >
                    <Monitor className="size-4 text-on-surface-variant" strokeWidth={1.75} />
                    <span>Specific Queue TV</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setBookingPreviewExpanded((o) => !o)}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium text-on-surface hover:bg-surface-container cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5">
                      <CalendarCheck className="size-4 text-emerald-500" strokeWidth={1.75} />
                      <span>Booking Page</span>
                    </span>
                    <ChevronDown
                      className={cn(
                        'size-3.5 text-outline transition-transform',
                        bookingPreviewExpanded && 'rotate-180',
                      )}
                    />
                  </button>

                  {bookingPreviewExpanded && (
                    <div className="my-1 ml-3 border-l border-border pl-2 space-y-0.5">
                      <a
                        href={tenant?.subdomain ? getTenantUrl(tenant.subdomain, '/booking') : '#'}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setPreviewOpen(false)}
                        className="block rounded-md px-2.5 py-1.5 text-xs text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                      >
                        Global Landing Page
                      </a>
                      {locations?.map((loc: AnyFixMe) => (
                        <a
                          key={loc.id}
                          href={
                            tenant?.subdomain
                              ? getTenantUrl(tenant.subdomain, `/booking/${slugify(loc.name)}`)
                              : '#'
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => setPreviewOpen(false)}
                          className="block truncate rounded-md px-2.5 py-1.5 text-xs text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                        >
                          {loc.name}
                        </a>
                      ))}
                    </div>
                  )}

                  <div className="mt-1 border-t border-border pt-1">
                    <WhatsAppStatusIndicator variant="row" />
                  </div>
                </div>
              )}
              </div>
            )}

            {/* Copilot Toggle Button */}
            {user?.role !== 'STAFF' && (
              <Button
                type="button"
                variant={isCopilotOpen ? 'secondary' : 'outline'}
                size="sm"
                onClick={toggleCopilot}
                aria-expanded={isCopilotOpen}
                className={cn(
                  isCopilotOpen && 'border-primary/40 bg-info-soft text-primary hover:bg-info-soft',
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
                className="flex size-8 items-center justify-center rounded-full border border-border bg-surface-container text-xs font-semibold text-on-surface hover:border-outline transition-colors cursor-pointer"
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

                    {user?.role !== 'STAFF' && hasPageAccess('settings') && (
                      <Link
                        href="/dashboard/settings/workspace"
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
        <main className="flex-1 min-h-0 overflow-y-auto bg-canvas flex flex-col">
          <div
            className={cn(
              'flex-1 w-full min-w-0 flex flex-col',
              noPadding ? 'min-h-0' : 'p-4 sm:p-5 lg:p-6',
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

      {/* Right Push-Aside Copilot Panel */}
      {user?.role !== 'STAFF' && (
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
            setIsServiceModalOpen(true);
          }}
        />
      )}

      {isServiceModalOpen && (
        <ServiceModal isOpen={isServiceModalOpen} onClose={() => setIsServiceModalOpen(false)} />
      )}

      {/* Queue TV Display Picker Dialog */}
      <Dialog open={tvModalOpen} onOpenChange={setTvModalOpen}>
        <div className="space-y-4">
          <div className="space-y-1">
            <DialogTitle>Select TV Display Queue</DialogTitle>
            <DialogDescription>
              Open a live customer-facing status display in a new browser tab.
            </DialogDescription>
          </div>

          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            <button
              type="button"
              onClick={() => {
                setTvModalOpen(false);
                const locParam =
                  activeLocationId && activeLocationId !== 'all'
                    ? `?locationId=${activeLocationId}`
                    : '';
                window.open(
                  getTenantUrl(tenant?.subdomain || '', `/tv/${tenant?.id}${locParam}`),
                  '_blank',
                );
              }}
              className="group flex w-full items-center justify-between rounded-xl border border-border bg-surface-container-low px-4 py-3 text-left text-sm font-medium text-on-surface hover:border-primary/40 hover:bg-info-soft/50 transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5 text-primary font-semibold">
                <Tv className="size-4" strokeWidth={1.75} />
                All Services (Global Display)
              </span>
              <ExternalLink className="size-4 text-primary opacity-60 group-hover:opacity-100" />
            </button>

            {(() => {
              const displayQueues =
                tenant?.queues?.filter(
                  (q: AnyFixMe) =>
                    !activeLocationId ||
                    activeLocationId === 'all' ||
                    q.locationId === activeLocationId,
                ) || [];

              return displayQueues.length > 0 ? (
                displayQueues.map((q: AnyFixMe) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setTvModalOpen(false);
                      const locParam =
                        activeLocationId && activeLocationId !== 'all'
                          ? `&locationId=${activeLocationId}`
                          : '';
                      window.open(
                        getTenantUrl(
                          tenant?.subdomain || '',
                          `/tv/${tenant?.id}?queueId=${q.id}${locParam}`,
                        ),
                        '_blank',
                      );
                    }}
                    className="group flex w-full items-center justify-between rounded-xl border border-border px-4 py-3 text-left text-sm font-medium text-on-surface hover:border-primary/40 hover:bg-surface-container-low transition-colors cursor-pointer"
                  >
                    <span className="truncate">{q.name}</span>
                    <ExternalLink className="size-4 text-outline opacity-0 group-hover:opacity-100 transition-opacity" />
                  </button>
                ))
              ) : (
                <p className="py-6 text-center text-sm text-on-surface-variant">
                  No queues available for this location.
                </p>
              );
            })()}
          </div>

          <div className="flex justify-end pt-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setTvModalOpen(false)}>
              Close
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
