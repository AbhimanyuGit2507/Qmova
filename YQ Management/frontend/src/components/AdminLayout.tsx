import { getTenantUrl, slugify } from "../lib/utils";
import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useTheme } from './ThemeProvider';
import { Logo } from './Logo';
import { DashboardTour } from './DashboardTour';
import { WhatsAppStatusIndicator } from './WhatsAppStatusIndicator';
import { useAuth } from './AuthContext';
import { useLocation } from './LocationContext';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchApi } from '../lib/api';
import { useUI } from "./UIContext";
import { usePlan } from '../hooks/usePlan';
import { toast } from 'sonner';
import dynamic from 'next/dynamic';
import { useSocket } from '../components/SocketProvider';
import { useIndustry } from '../hooks/useIndustry';

const QueueMigrationModal = dynamic(() => import('./modals/QueueMigrationModal').then(mod => mod.QueueMigrationModal), { ssr: false });
const ServiceModal = dynamic(() => import('./modals/ServiceModal').then(mod => mod.ServiceModal), { ssr: false });
const PlanGateModal = dynamic(() => import('./PlanGateModal').then(mod => mod.PlanGateModal), { ssr: false });
const PlanWelcomeModal = dynamic(() => import('./PlanWelcomeModal').then(mod => mod.PlanWelcomeModal), { ssr: false });

const WelcomeModal = dynamic(() => import('./modals/WelcomeModal').then(mod => mod.WelcomeModal), { ssr: false });

interface AdminLayoutProps {
  children: React.ReactNode;
  pageTitle?: string;
  pageSubtitle?: string;
  topNavLinks?: { label: string; href: string }[];
  settingsMode?: boolean;
  settingsNavLinks?: { label: string; href: string; icon?: React.ReactNode }[];
  noPadding?: boolean;
  settingsHeaderAction?: React.ReactNode;
  hideSettingsTabs?: boolean;
}

export default function AdminLayout({
  children,
  pageTitle,
  pageSubtitle,
  topNavLinks = [],
  settingsMode = false,
  settingsNavLinks = [],
  noPadding = false,
  settingsHeaderAction = null,
  hideSettingsTabs = false,
}: AdminLayoutProps) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const { activeLocationId, setActiveLocationId, allowedLocations: locations } = useLocation();
  const { socket } = useSocket();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isSidebarCollapsed, toggleSidebar } = useUI();
  const plan = usePlan();
  const queryClient = useQueryClient();

  const [profileOpen, setProfileOpen] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const [bookingPreviewExpanded, setBookingPreviewExpanded] = useState(false);
  const [tvModalOpen, setTvModalOpen] = useState(false);
  const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [tenantDropdownOpen, setTenantDropdownOpen] = useState(false);
  const locationDropdownRef = useRef<HTMLDivElement>(null);
  const previewDropdownRef = useRef<HTMLDivElement>(null);
  const profileDropdownRef = useRef<HTMLDivElement>(null);
  const tenantDropdownRef = useRef<HTMLDivElement>(null);

  // Offline detection and reconnection sync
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

    if (!navigator.onLine) {
      setIsOffline(true);
    }

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [queryClient]);

  // Listen for admin-toast custom events (dispatched from inline components without Sonner access)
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

  // Socket connection for notifications
  useEffect(() => {
    if (!socket || !user?.tenantId) return;
    
    const handleAppointment = (data: AnyFixMe) => {
      toast.success(`New Appointment!`, {
        description: `${data.appointment?.customerName || 'A customer'} booked an appointment.`,
        duration: 8000,
      });
    };

    const handleToken = (data: AnyFixMe) => {
      toast.info(`New Walk-in`, {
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

  // Check if policies are already accepted in localStorage or in the user's profile
  const userHasAcceptedFromProfile = Boolean(
    user?.policyAcceptances?.some((p: AnyFixMe) => p.policy?.type === 'TERMS_OF_SERVICE') &&
    user?.policyAcceptances?.some((p: AnyFixMe) => p.policy?.type === 'PRIVACY_POLICY')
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

  // Sync profile acceptance to localStorage & local state
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const userId = user?.id;
    if (userHasAcceptedFromProfile && userId) {
      localStorage.setItem(`qmova_policies_accepted_${userId}`, 'true');
      localStorage.setItem('qmova_policies_accepted_v1', 'true');
      setTimeout(() => setIsLocallyAccepted(true), 0);
    } else if (userId && (localStorage.getItem(`qmova_policies_accepted_${userId}`) === 'true' || localStorage.getItem('qmova_policies_accepted_v1') === 'true')) {
      setTimeout(() => setIsLocallyAccepted(true), 0);
    }
  }, [user?.id, userHasAcceptedFromProfile]);

  const { data: acceptedPolicies, isLoading: isLoadingPolicies, isError: isPoliciesError } = useQuery({
    queryKey: ['policies', 'accepted', user?.id],
    queryFn: () => fetchApi('/policies/accepted'),
    enabled: !!user?.id && !isLocallyAccepted && !userHasAcceptedFromProfile,
    staleTime: Infinity,
    retry: 1,
  });

  // If server confirms policies are accepted, cache in localStorage
  useEffect(() => {
    if (Array.isArray(acceptedPolicies) && user?.id) {
      const hasTos = acceptedPolicies.some((p: AnyFixMe) => p.policy?.type === 'TERMS_OF_SERVICE');
      const hasPrivacy = acceptedPolicies.some((p: AnyFixMe) => p.policy?.type === 'PRIVACY_POLICY');
      if (hasTos && hasPrivacy) {
        localStorage.setItem(`qmova_policies_accepted_${user.id}`, 'true');
        localStorage.setItem('qmova_policies_accepted_v1', 'true');
        setTimeout(() => setIsLocallyAccepted(true), 0);
      }
    }
  }, [acceptedPolicies, user?.id]);

  const hasAcceptedPolicies =
    isLocallyAccepted ||
    userHasAcceptedFromProfile ||
    isLoadingPolicies ||
    isPoliciesError || // CRITICAL: NEVER show policy modal when backend is disconnected/offline!
    !user ||
    (Array.isArray(acceptedPolicies) &&
      acceptedPolicies.some((p: AnyFixMe) => p.policy?.type === 'TERMS_OF_SERVICE') &&
      acceptedPolicies.some((p: AnyFixMe) => p.policy?.type === 'PRIVACY_POLICY'));
  // Sequential Post-Onboarding Modal Flow: Welcome -> Plan -> Policies -> Dashboard
  const isTenantAdmin = Boolean(
    user?.tenantId && ['SUPER_ADMIN', 'OWNER', 'ADMIN'].includes(user?.role || '')
  );

  const [hasSeenWelcome, setHasSeenWelcome] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return localStorage.getItem('hasSeenIntro') === 'true' || localStorage.getItem('qmova_welcome_seen') === 'true';
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const seen = localStorage.getItem('hasSeenIntro') === 'true' || localStorage.getItem('qmova_welcome_seen') === 'true';
    if (seen !== hasSeenWelcome) {
      const timer = setTimeout(() => setHasSeenWelcome(seen), 0);
      return () => clearTimeout(timer);
    }
  }, [hasSeenWelcome]);

  const [planWelcomeDismissed, setPlanWelcomeDismissed] = useState(false);

  // Modal 1: Welcome to Qmova
  const showWelcomeModal = !hasSeenWelcome && isTenantAdmin && user?.personalSettings?.onboardingCompleted !== false;

  // Modal 2: Plan Welcome ("You're on this Plan") - only after WelcomeModal is completed
  const showPlanModal = !showWelcomeModal && !planWelcomeDismissed && !plan.isLoading && plan.canAccess && isTenantAdmin;

  // Modal 3: Accept Policies - only after WelcomeModal AND PlanModal are completed
  const showPoliciesModal = !showWelcomeModal && planWelcomeDismissed && !hasAcceptedPolicies && !!user?.tenantId && user?.personalSettings?.onboardingCompleted !== false;

  // Step 4: Dashboard Tour / access - only when all modals have been cleared and policies accepted
  const canStartTour = !showWelcomeModal && planWelcomeDismissed && hasAcceptedPolicies;

  const handleLocationSelect = (id: string) => {
    setActiveLocationId(id);
    setLocationOpen(false);
  };

  const activeLocation = activeLocationId === 'all' 
    ? { id: 'all', name: 'All Locations' }
    : locations.find((l: AnyFixMe) => l.id === activeLocationId) || locations[0];

  const industry = useIndustry();

  const isExecutive = user?.role === 'OWNER' || user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN';

  const navItems = isExecutive ? [
    { label: industry.navLabel, href: '/dashboard/service-desk', icon: industry.industryIcon, pageId: 'service-desk' },
    { label: 'Quick Check-In', href: '/dashboard/scan', icon: 'qr_code_scanner', pageId: 'service-desk' },
    { label: 'Analytics', href: '/dashboard/analytics', icon: 'analytics', pageId: 'analytics' },
    { label: 'Queues', href: '/dashboard/queues', icon: 'list_alt', pageId: 'queues', id: 'tour-queues-nav' },
    { label: 'Journeys', href: '/dashboard/journeys', icon: 'route', pageId: 'journeys', id: 'tour-journeys-nav' },
    { label: 'Schedule', href: '/dashboard/appointments', icon: 'calendar_today', pageId: 'appointments' },
    { label: 'Customers & History', href: '/dashboard/people', icon: 'people', pageId: 'people' },
    { label: 'WhatsApp Inbox', href: '/dashboard/inbox', icon: 'support_agent', pageId: 'inbox' },
  ] : [
    { label: industry.navLabel, href: '/dashboard/service-desk', icon: industry.industryIcon, pageId: 'service-desk' },
    { label: 'Quick Check-In', href: '/dashboard/scan', icon: 'qr_code_scanner', pageId: 'service-desk' },
    { label: 'WhatsApp Inbox', href: '/dashboard/inbox', icon: 'support_agent', pageId: 'inbox' },
    { label: 'Schedule', href: '/dashboard/appointments', icon: 'calendar_today', pageId: 'appointments' },
    { label: 'Journeys', href: '/dashboard/journeys', icon: 'route', pageId: 'journeys', id: 'tour-journeys-nav' },
    { label: 'Queues', href: '/dashboard/queues', icon: 'list_alt', pageId: 'queues', id: 'tour-queues-nav' },
    { label: 'Customers & History', href: '/dashboard/people', icon: 'people', pageId: 'people' },
    { label: 'Analytics', href: '/dashboard/analytics', icon: 'analytics', pageId: 'analytics' },
  ];

  const isSuperAdmin = user?.role === 'SUPER_ADMIN' || (process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL && user?.email?.toLowerCase() === process.env.NEXT_PUBLIC_SUPER_ADMIN_EMAIL.toLowerCase());

  const { data: superAdminTenants } = useQuery({
    queryKey: ['super-admin-tenants-all'],
    queryFn: () => fetchApi('/super-admin/tenants'),
    enabled: !!isSuperAdmin,
  });

  const bottomItems = [
    ...(isSuperAdmin ? [{ label: 'Super Admin', href: '/super-admin', icon: 'shield', adminOnly: true, pageId: 'super-admin' }] : []),
    { label: 'Settings', href: '/dashboard/settings/workspace', icon: 'settings', id: 'tour-settings-nav', adminOnly: true, pageId: 'settings' },
  ];

  const hasPageAccess = (pageId?: string) => {
    if (!pageId) return true;
    if (user?.role === 'SUPER_ADMIN' || user?.role === 'OWNER' || user?.role === 'ADMIN') return true;
    
    if (pageId === 'settings') {
      return user?.allowedPages?.some((p: string) => p.startsWith('settings-')) || false;
    }
    
    return user?.allowedPages?.includes(pageId);
  };

  const checkCurrentRouteAccess = () => {
    if (!user) return true; // Auth Context handles unauthenticated

    const path = router.pathname;
    
    // My Desk is EXCLUSIVELY for on-ground STAFF service providers (doctors, specialists)
    if (path.startsWith('/dashboard/my-desk')) {
      return user?.role === 'STAFF';
    }

    // On-ground STAFF can ONLY access My Desk and Personal Settings
    if (user?.role === 'STAFF') {
      return path.startsWith('/dashboard/my-desk') || path.startsWith('/dashboard/settings/personal');
    }

    if (user?.role === 'SUPER_ADMIN' || user?.role === 'OWNER' || user?.role === 'ADMIN') return true;

    if (path === '/dashboard') return true; // Base dashboard always accessible
    
    if (path.startsWith('/dashboard/inbox')) return user?.allowedPages?.includes('inbox');
    if (path.startsWith('/dashboard/service-desk')) return user?.allowedPages?.includes('service-desk');
    if (path.startsWith('/dashboard/scan')) return user?.allowedPages?.includes('service-desk') || user?.allowedPages?.includes('check-in') || user?.allowedPages?.includes('scan');
    if (path.startsWith('/dashboard/appointments')) return user?.allowedPages?.includes('appointments');
    if (path.startsWith('/dashboard/journeys')) return user?.allowedPages?.includes('journeys') || user?.allowedPages?.includes('service-flow');
    if (path.startsWith('/dashboard/people')) return user?.allowedPages?.includes('people') || user?.allowedPages?.includes('customers');
    if (path.startsWith('/dashboard/analytics')) return user?.allowedPages?.includes('analytics');
    if (path.startsWith('/dashboard/queues')) return user?.allowedPages?.includes('queues');
    
    if (path.startsWith('/dashboard/settings')) {
      if (path.startsWith('/dashboard/settings/personal')) return true;
      if (path.startsWith('/dashboard/settings/workspace')) return user?.allowedPages?.includes('settings-workspace');
      if (path.startsWith('/dashboard/settings/team')) return user?.allowedPages?.includes('settings-team');
      if (path.startsWith('/dashboard/settings/operations')) return user?.allowedPages?.includes('settings-operations');
      if (path.startsWith('/dashboard/settings/integrations')) return user?.allowedPages?.includes('settings-integrations');
      if (path.startsWith('/dashboard/settings/templates')) return user?.allowedPages?.includes('settings-templates');
      if (path.startsWith('/dashboard/settings/billing')) return user?.allowedPages?.includes('settings-billing');
      if (path.startsWith('/dashboard/settings/payments')) return user?.allowedPages?.includes('settings-payments');
      if (path.startsWith('/dashboard/settings/staff-view')) return user?.allowedPages?.includes('settings-staff-view');
      if (path === '/dashboard/settings') {
         return user?.allowedPages?.some((p: string) => p.startsWith('settings-')) || false;
      }
    }
    
    return true; // Default allow for unmapped paths
  };

  const isAccessDenied = !checkCurrentRouteAccess();

  useEffect(() => {
    if (isAccessDenied && router.isReady) {
      if (user?.role === 'STAFF') {
        router.replace('/dashboard/my-desk');
      } else {
        router.replace('/dashboard');
      }
      const toastEvent = new CustomEvent('admin-toast', { detail: { message: 'Access Denied: You do not have permission to view this page.', type: 'error' } });
      window.dispatchEvent(toastEvent);
    }
  }, [isAccessDenied, router.isReady, router.asPath, user?.role]);

  const actualNavItems = user?.role === 'STAFF' 
    ? [{ label: 'My Desk', href: '/dashboard/my-desk', icon: 'desk', pageId: 'my-desk' }] 
    : navItems;
    
  const filteredNavItems = actualNavItems.filter(item => user?.role === 'STAFF' || hasPageAccess(item.pageId));
  const filteredBottomItems = user?.role === 'STAFF'
    ? [{ label: 'Personal Settings', href: '/dashboard/settings/personal', icon: 'manage_accounts', pageId: 'personal-settings', adminOnly: false, id: 'tour-personal-settings-nav' }]
    : bottomItems.filter(item => hasPageAccess(item.pageId));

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

  // Plan enforcement: redirect to billing if expired/cancelled is now handled inline via PlanGateModal
  // (old redirect logic removed — the modal is non-dismissable and safer)

  const [showQueueMigration, setShowQueueMigration] = useState(true);

  // Derive unlinked queues for the transition modal
  const hasQueuePermissions = user?.role === 'SUPER_ADMIN' || user?.role === 'OWNER' || user?.role === 'ADMIN';
  const unlinkedQueues = tenant?.queues?.filter((q: AnyFixMe) => !q.services || q.services.length === 0) || [];
  const services = tenant?.services || [];

  return (
    <div className="bg-canvas dark:bg-dark-canvas text-on-surface dark:text-white font-body-md min-h-screen flex flex-col antialiased">
      {/* Plan gate: shown for tenanted users with no subscription at all */}
      {!plan.isLoading && plan.hasNoPlan && !!user?.tenantId && (
        <PlanGateModal mode="no-plan" />
      )}
      {/* Expired/cancelled gate */}
      {!plan.isLoading && !plan.hasNoPlan && !plan.canAccess && !!user?.tenantId && !router.pathname.startsWith('/dashboard/settings') && (
        <PlanGateModal mode="expired" />
      )}
      {/* --- SEQUENTIAL POST-ONBOARDING MODAL FLOW --- */}
      {/* 1. Welcome to Qmova Modal */}
      {showWelcomeModal && (
        <WelcomeModal
          isOpen={true}
          onClose={() => {
            localStorage.setItem('hasSeenIntro', 'true');
            localStorage.setItem('qmova_welcome_seen', 'true');
            setHasSeenWelcome(true);
          }}
        />
      )}

      {/* 2. You Are On This Plan Modal (PlanWelcomeModal) */}
      {showPlanModal && (
        <PlanWelcomeModal onDismiss={() => setPlanWelcomeDismissed(true)} />
      )}

      {/* 3. Accept Policies Modal (AdvancedPoliciesModal) */}
      {showPoliciesModal && (
        <AdvancedPoliciesModal onAccepted={() => setIsLocallyAccepted(true)} userId={user?.id} />
      )}



      {/* 4. Dashboard Tour (only after all modals are dismissed & policies accepted) */}
      {canStartTour && <DashboardTour canStart={true} />}

      {/* Mobile overlay */}
      {mobileOpen && (
        <div 
          className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[65] md:hidden" 
          onClick={() => setMobileOpen(false)} 
        />
      )}

      {/* Offline Mode Resilience Alert */}
      {isOffline && (
        <div className="fixed top-0 left-0 right-0 z-[100] bg-rose-600 text-white text-xs font-bold py-1.5 px-4 text-center flex items-center justify-center gap-2 shadow-md">
          <span className="material-symbols-outlined text-sm">wifi_off</span>
          <span>Offline Mode: Internet connection lost. Operational actions are held locally and will sync once reconnected.</span>
        </div>
      )}

      {/* TopAppBar */}
      <header className={`fixed top-0 right-0 bg-surface dark:bg-dark-card border-b border-border dark:border-dark-border flex flex-col justify-end transition-all duration-300 z-50 ${mobileOpen ? 'w-full' : (isSidebarCollapsed ? 'w-full md:w-[calc(100%-80px)]' : 'w-full md:w-[calc(100%-256px)]')} ${settingsMode ? 'h-auto' : 'h-header-h'}`}>
        {settingsMode ? (
          /* ── Settings-specific header ── */
          <div className="flex flex-col">
            {/* Top row: back link + title + theme toggle */}
            <div className="flex items-center justify-between px-gutter h-14">
              <div className="flex items-center gap-3">
                <button onClick={() => setMobileOpen(true)} className="md:hidden text-on-surface-variant p-2 -ml-2 rounded-lg hover:bg-surface-container-low transition-colors flex items-center justify-center">
                  <span className="material-symbols-outlined">menu</span>
                </button>
                <Link href="/dashboard" className="flex items-center gap-1.5 text-on-surface-variant hover:text-primary transition-colors text-sm font-medium">
                  <span className="material-symbols-outlined text-[18px]">arrow_back</span>
                  <span className="hidden sm:inline">Dashboard</span>
                </Link>
                <span className="text-border dark:text-dark-border">/</span>
                <span className="text-sm font-semibold text-on-surface dark:text-white">Settings</span>
              </div>
              <button
                onClick={toggleTheme}
                className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-surface-container-low transition-colors text-on-surface-variant"
                title={theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
              >
                <span className="material-symbols-outlined text-[20px]">{theme === 'dark' ? 'light_mode' : 'dark_mode'}</span>
              </button>
            </div>
            {/* Bottom row: settings tabs — horizontally scrollable, no clip */}
            <div className="relative border-t border-border/50 dark:border-dark-border/50">
              <nav className="flex items-center gap-0.5 px-gutter overflow-x-auto scrollbar-none pb-px">
                {settingsNavLinks.map(link => {
                  const active = router.pathname === link.href;
                  return (
                    <Link
                      key={link.href}
                      href={link.href}
                      className={`flex items-center gap-1.5 px-3 py-3 text-sm font-medium whitespace-nowrap transition-all border-b-2 shrink-0 ${
                        active
                          ? 'text-primary dark:text-sky-400 border-primary dark:border-sky-400'
                          : 'text-on-surface-variant dark:text-outline border-transparent hover:text-on-surface dark:hover:text-white hover:border-border'
                      }`}
                    >
                      {link.icon && <span className={active ? 'text-primary dark:text-sky-400' : 'text-on-surface-variant dark:text-outline'}>{link.icon}</span>}
                      {link.label}
                    </Link>
                  );
                })}
              </nav>
              {/* Right fade — indicates scroll is available */}
              <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-surface dark:from-dark-card to-transparent" />
            </div>
          </div>
        ) : (
          /* ── Normal dashboard header ── */
          <div className="flex items-center justify-between px-gutter h-full">
            <div className="flex items-center h-full gap-4 lg:gap-8">
              <button onClick={() => setMobileOpen(true)} className="md:hidden text-on-surface-variant p-2 -ml-2 rounded-lg hover:bg-surface-container-low transition-colors flex items-center justify-center">
                <span className="material-symbols-outlined">menu</span>
              </button>
              {topNavLinks.length === 0 ? (
                <span className="font-headline-sm text-headline-sm font-semibold text-primary dark:text-primary-fixed-dim hidden sm:block">
                  {pageTitle || tenant?.name || 'Dashboard'}
                </span>
              ) : (
                <h2 className="font-headline-sm text-headline-sm font-semibold text-primary dark:text-primary-fixed-dim">
                  {pageTitle || tenant?.name || 'Dashboard'}
                </h2>
              )}
              {topNavLinks.length > 0 && (
                <nav className="hidden lg:flex items-end h-full gap-6">
                  {topNavLinks.map(link => (
                    <Link key={link.href} href={link.href} className={`pb-4 transition-colors cursor-pointer font-body-md text-body-md ${
                      router.pathname === link.href ? 'text-primary dark:text-primary-fixed font-bold border-b-2 border-primary' : 'text-on-surface-variant dark:text-surface-variant hover:text-primary dark:hover:text-primary-fixed'
                    }`}>
                      {link.label}
                    </Link>
                  ))}
                </nav>
              )}
            </div>
            <div className="flex items-center gap-3 md:gap-4">
              <div className="relative hidden sm:block" ref={previewDropdownRef}>
                <button
                  onClick={() => {
                    setPreviewOpen(!previewOpen);
                    if (previewOpen) setBookingPreviewExpanded(false);
                  }}
                  className="bg-transparent hover:bg-surface-container-low dark:hover:bg-zinc-800 text-on-surface dark:text-zinc-100 hover:text-primary dark:hover:text-primary-fixed px-3.5 h-[38px] rounded-lg font-body-sm font-medium transition-colors flex items-center gap-2 text-sm border border-border/80 dark:border-zinc-700 shadow-xs cursor-pointer"
                  title="View customer-facing live portals"
                >
                  <span className="material-symbols-outlined text-[16px] text-primary dark:text-sky-400">open_in_new</span>
                  <span>View Live Portal ↗</span>
                </button>
                {previewOpen && (
                  <div className="absolute top-full right-0 mt-2 w-56 bg-card dark:bg-zinc-900 border border-border dark:border-zinc-800 rounded-xl shadow-lg shadow-black/5 dark:shadow-black/40 z-[100] py-1 animate-in fade-in" onClick={e => e.stopPropagation()}>
                    <div className="px-4 py-2 border-b border-border dark:border-zinc-800">
                      <p className="font-label-caps text-[10px] uppercase tracking-widest text-outline dark:text-zinc-400 font-bold">Customer Views</p>
                    </div>
                    <button
                      onClick={() => {
                        setPreviewOpen(false);
                        const locParam = activeLocationId && activeLocationId !== 'all' ? `?locationId=${activeLocationId}` : '';
                        window.open(getTenantUrl(tenant?.subdomain || '', `/tv/${tenant?.id}${locParam}`), '_blank');
                      }}
                      className="flex items-center gap-3 w-full text-left px-4 py-2.5 text-sm font-medium hover:bg-surface-container-low dark:hover:bg-zinc-800 transition-colors text-on-surface dark:text-zinc-200 hover:text-primary dark:hover:text-white"
                    >
                      <span className="material-symbols-outlined text-[18px] text-primary dark:text-sky-400">live_tv</span>
                      Global TV Display
                    </button>
                    <button
                      onClick={() => {
                        setPreviewOpen(false);
                        setTvModalOpen(true);
                      }}
                      className="flex items-center gap-3 w-full text-left px-4 py-2.5 text-sm font-medium hover:bg-surface-container-low dark:hover:bg-zinc-800 transition-colors text-on-surface dark:text-zinc-200 hover:text-primary dark:hover:text-white"
                    >
                      <span className="material-symbols-outlined text-[18px] text-primary dark:text-sky-400">tv</span>
                      Specific Queue TV
                    </button>
                    <button
                      className="flex items-center justify-between w-full text-left px-4 py-2.5 text-sm font-medium hover:bg-surface-container-low dark:hover:bg-zinc-800 transition-colors text-on-surface dark:text-zinc-200 hover:text-primary dark:hover:text-white"
                      onClick={() => setBookingPreviewExpanded(!bookingPreviewExpanded)}
                    >
                      <div className="flex items-center gap-3">
                        <span className="material-symbols-outlined text-[18px] text-emerald-500">book_online</span>
                        Booking Page
                      </div>
                      <span className={`material-symbols-outlined text-[16px] transition-transform ${bookingPreviewExpanded ? 'rotate-180' : ''}`}>expand_more</span>
                    </button>
                    
                    {bookingPreviewExpanded && (
                      <div className="bg-surface-container-lowest/50 dark:bg-zinc-950/60 py-1 animate-in slide-in-from-top-1">
                        <a
                          href={tenant?.subdomain ? getTenantUrl(tenant.subdomain, '/booking') : '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block px-4 py-2 pl-11 text-sm text-on-surface dark:text-zinc-300 hover:bg-surface-container-low dark:hover:bg-zinc-800 transition-colors hover:text-primary dark:hover:text-white"
                          onClick={() => setPreviewOpen(false)}
                        >
                          Global Landing Page
                        </a>
                        {locations?.map((loc: AnyFixMe) => (
                          <a
                            key={loc.id}
                            href={tenant?.subdomain ? getTenantUrl(tenant.subdomain, `/booking/${slugify(loc.name)}`) : '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block px-4 py-2 pl-11 text-sm text-on-surface dark:text-zinc-300 hover:bg-surface-container-low dark:hover:bg-zinc-800 transition-colors hover:text-primary dark:hover:text-white truncate"
                            onClick={() => setPreviewOpen(false)}
                          >
                            {loc.name}
                          </a>
                        ))}
                      </div>
                    )}

                  </div>
                )}
              </div>
              <WhatsAppStatusIndicator />
              {isSuperAdmin && (
                <div className="relative hidden sm:block" ref={tenantDropdownRef}>
                  <button
                    onClick={() => setTenantDropdownOpen(!tenantDropdownOpen)}
                    className="bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30 px-3 h-[38px] rounded-lg font-body-sm font-semibold transition-colors flex items-center gap-1.5 text-xs shadow-xs cursor-pointer"
                    title="Super Admin: Switch Active Workspace"
                  >
                    <span className="material-symbols-outlined text-[16px] text-indigo-500">domain</span>
                    <span className="max-w-[120px] truncate">{tenant?.name || 'Workspace'}</span>
                    <span className="material-symbols-outlined text-[16px]">expand_more</span>
                  </button>
                  {tenantDropdownOpen && (
                    <div
                      className="absolute top-full right-0 mt-2 w-64 bg-card dark:bg-zinc-900 border border-border dark:border-zinc-800 rounded-xl shadow-xl shadow-black/10 z-[100] py-1 animate-in fade-in cursor-default max-h-80 overflow-y-auto"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="px-3 py-2 border-b border-border dark:border-zinc-800 flex items-center justify-between">
                        <p className="font-label-caps text-[10px] uppercase tracking-widest text-outline font-bold">Switch Workspace</p>
                        <Link href="/super-admin" className="text-[10px] text-indigo-500 hover:underline font-bold flex items-center gap-0.5">
                          Admin Panel ↗
                        </Link>
                      </div>
                      {(superAdminTenants || []).map((t: AnyFixMe) => (
                        <button
                          key={t.id}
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
                            } catch (err: any) {
                              toast.error(err?.message || 'Failed to switch workspace');
                            }
                          }}
                          className={`w-full text-left px-3 py-2 text-xs font-medium hover:bg-surface-container-low dark:hover:bg-zinc-800 transition-colors flex items-center justify-between ${
                            tenant?.id === t.id ? 'text-primary dark:text-sky-400 font-bold bg-primary/5' : 'text-on-surface-variant dark:text-zinc-300'
                          }`}
                        >
                          <span className="truncate">{t.name}</span>
                          {tenant?.id === t.id && (
                            <span className="material-symbols-outlined text-[16px] text-primary dark:text-sky-400">check</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <div className="relative hidden sm:block" ref={locationDropdownRef}>
                <button 
                  onClick={() => setLocationOpen(!locationOpen)}
                  className="bg-primary text-on-primary px-4 h-[38px] rounded-lg font-body-sm font-semibold hover:bg-primary-container transition-colors flex items-center gap-2 text-sm"
                >
                  <span className="max-w-[110px] truncate">{activeLocation?.name || 'Facility'}</span>
                  <span className="material-symbols-outlined text-[16px]">expand_more</span>
                </button>
                {locationOpen && (
                  <div className="absolute top-full right-0 mt-2 w-56 bg-card border border-border rounded-xl shadow-lg shadow-black/5 z-[100] py-1 animate-in fade-in cursor-default" onClick={e => e.stopPropagation()}>
                    <div className="px-4 py-2 border-b border-border">
                      <p className="font-label-caps text-[10px] uppercase tracking-widest text-outline font-bold">Select Location</p>
                    </div>
                    {(user?.role === 'SUPER_ADMIN' || user?.role === 'OWNER' || user?.role === 'ADMIN') && (
                      <button 
                        onClick={() => handleLocationSelect('all')} 
                        className={`w-full text-left px-4 py-2.5 text-sm font-medium hover:bg-surface-container-low transition-colors flex items-center justify-between ${activeLocationId === 'all' ? 'text-primary' : 'text-on-surface-variant'}`}
                      >
                        All Locations {activeLocationId === 'all' && <span className="material-symbols-outlined text-[18px]">check</span>}
                      </button>
                    )}
                    {locations.length > 0 ? (
                      locations.map((loc: AnyFixMe) => (
                        <button 
                          key={loc.id}
                          onClick={() => handleLocationSelect(loc.id)} 
                          className={`w-full text-left px-4 py-2.5 text-sm font-medium hover:bg-surface-container-low transition-colors flex items-center justify-between ${activeLocationId === loc.id ? 'text-primary' : 'text-on-surface-variant'}`}
                        >
                          {loc.name} {activeLocationId === loc.id && <span className="material-symbols-outlined text-[18px]">check</span>}
                        </button>
                      ))
                    ) : (
                      <div className="px-4 py-2 text-sm text-on-surface-variant">No locations found</div>
                    )}
                    <div className="border-t border-border mt-1 pt-1">
                      <Link href="/dashboard/settings/operations" className="w-full text-left px-4 py-2.5 text-sm font-medium hover:bg-surface-container-low transition-colors text-on-surface-variant flex items-center gap-3">
                        <span className="material-symbols-outlined text-[18px]">settings</span> Manage Locations
                      </Link>
                    </div>
                  </div>
                )}
              </div>
              <div className="relative" ref={profileDropdownRef}>
                <button
                  type="button"
                  className="w-8.5 h-8.5 rounded-full overflow-hidden border border-border/80 dark:border-dark-border cursor-pointer flex items-center justify-center bg-linear-to-tr from-indigo-600 to-purple-600 text-white font-bold text-xs relative select-none hover:ring-2 hover:ring-primary/40 focus:outline-hidden transition-all shadow-xs active:scale-95"
                  onClick={() => setProfileOpen((prev) => !prev)}
                  title="Account & Settings"
                  aria-expanded={profileOpen}
                >
                  {user?.email ? user.email.substring(0, 2).toUpperCase() : '??'}
                </button>

                {profileOpen && (
                  <div
                    className="absolute top-full right-0 mt-2.5 w-76 sm:w-80 bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 rounded-2xl shadow-2xl shadow-black/20 dark:shadow-black/60 z-[100] overflow-hidden animate-in fade-in zoom-in-95 duration-150 cursor-default divide-y divide-zinc-100 dark:divide-zinc-800/80"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {/* Header Info */}
                    <div className="p-4 bg-linear-to-b from-primary/10 via-primary/[0.02] to-transparent">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-full bg-linear-to-tr from-indigo-600 via-purple-600 to-pink-500 text-white font-bold text-sm shadow-md flex items-center justify-center shrink-0 border border-white/20">
                          {user?.email ? user.email.substring(0, 2).toUpperCase() : '??'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-zinc-900 dark:text-white text-sm truncate">
                            {user?.name || user?.email?.split('@')[0] || 'Operator'}
                          </p>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                            {user?.email || ''}
                          </p>
                          <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-primary/15 text-primary text-[10px] font-bold uppercase tracking-wider border border-primary/25">
                              {user?.role || 'User'}
                            </span>
                            {tenant?.name && (
                              <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400 truncate max-w-[120px]">
                                {tenant.name}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Actions Menu */}
                    <div className="p-2 space-y-1">
                      {/* Theme Toggle */}
                      <button
                        onClick={() => toggleTheme()}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 rounded-xl transition-all cursor-pointer group"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-300 group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                            <span className="material-symbols-outlined text-[17px]">
                              {theme === 'dark' ? 'light_mode' : 'dark_mode'}
                            </span>
                          </div>
                          <span>{theme === 'dark' ? 'Light Appearance' : 'Dark Appearance'}</span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 capitalize">
                          {theme}
                        </span>
                      </button>

                      {/* Profile Settings */}
                      <Link
                        href="/dashboard/settings/personal"
                        onClick={() => setProfileOpen(false)}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 rounded-xl transition-all group"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-300 group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                            <span className="material-symbols-outlined text-[17px]">person</span>
                          </div>
                          <div>
                            <p className="font-semibold text-zinc-900 dark:text-white">Profile Settings</p>
                            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Personal details & preferences</p>
                          </div>
                        </div>
                        <span className="material-symbols-outlined text-[16px] text-zinc-400 group-hover:translate-x-0.5 transition-transform">
                          chevron_right
                        </span>
                      </Link>

                      {/* Workspace Settings */}
                      <Link
                        href="/dashboard/settings/workspace"
                        onClick={() => setProfileOpen(false)}
                        className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 rounded-xl transition-all group"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center text-zinc-700 dark:text-zinc-300 group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                            <span className="material-symbols-outlined text-[17px]">settings</span>
                          </div>
                          <div>
                            <p className="font-semibold text-zinc-900 dark:text-white">Workspace Settings</p>
                            <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Team, billing & operations</p>
                          </div>
                        </div>
                        <span className="material-symbols-outlined text-[16px] text-zinc-400 group-hover:translate-x-0.5 transition-transform">
                          chevron_right
                        </span>
                      </Link>

                      {/* Super Admin Link (if Super Admin) */}
                      {user?.role === 'SUPER_ADMIN' && (
                        <Link
                          href="/super-admin"
                          onClick={() => setProfileOpen(false)}
                          className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 rounded-xl transition-all group"
                        >
                          <div className="flex items-center gap-2.5">
                            <div className="w-7 h-7 rounded-lg bg-amber-500/15 flex items-center justify-center text-amber-600 dark:text-amber-400">
                              <span className="material-symbols-outlined text-[17px]">shield_person</span>
                            </div>
                            <div>
                              <p className="font-bold">Super Admin Portal</p>
                              <p className="text-[10px] text-amber-600/70 dark:text-amber-400/70">System controls & logs</p>
                            </div>
                          </div>
                          <span className="material-symbols-outlined text-[16px] text-amber-500 group-hover:translate-x-0.5 transition-transform">
                            chevron_right
                          </span>
                        </Link>
                      )}
                    </div>

                    {/* Sign Out Footer */}
                    <div className="p-2 bg-zinc-50/70 dark:bg-zinc-900/70">
                      <button
                        onClick={() => {
                          setProfileOpen(false);
                          logout();
                        }}
                        className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-[18px]">logout</span>
                        Sign out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* SideNavBar */}
      <nav 
        aria-label="Main Navigation" 
        className={`fixed left-0 top-0 h-full bg-surface dark:bg-dark-canvas border-r border-border dark:border-dark-border flex flex-col py-gutter z-[70] transition-all duration-300 ease-in-out md:translate-x-0 overflow-x-hidden ${mobileOpen ? 'translate-x-0 w-sidebar-w' : '-translate-x-full'} ${isSidebarCollapsed ? 'md:w-20 md:px-2' : 'md:w-sidebar-w px-4'}`}
      >
        <div className={`mb-8 flex flex-col mt-2 ${isSidebarCollapsed ? 'pl-0 items-center w-full' : 'pl-3'}`}>
          <div className={`flex items-center w-full transition-all duration-300 ease-in-out ${isSidebarCollapsed ? 'justify-center' : 'justify-between'}`}>
            <div className={`flex flex-col overflow-hidden transition-all duration-300 ease-in-out ${isSidebarCollapsed ? 'hidden max-w-0 opacity-0 -translate-x-4 pointer-events-none' : 'max-w-[160px] opacity-100 translate-x-0 flex-1'}`}>
              <Logo width={140} height={22} />
              {!plan.isLoading && (
                <span className={`text-[9px] font-bold tracking-[0.2em] uppercase mt-1 ml-1 opacity-80 whitespace-nowrap ${
                  plan.status === 'EXPIRED' ? 'text-red-500 dark:text-red-400' : 'text-primary dark:text-primary'
                }`}>
                  {plan.status === 'EXPIRED' ? 'Trial Expired' : plan.isTrialActive ? 'Trial' : plan.planName?.replace(' Plan', '')}
                </span>
              )}
            </div>
            <button
              onClick={toggleSidebar}
              className={`hidden md:flex rounded-xl hover:bg-surface-container-low text-on-surface-variant shrink-0 transition-all duration-300 ease-in-out items-center justify-center ${
                isSidebarCollapsed ? 'w-11 h-11 mx-auto' : 'p-2'
              }`}
            >
              <span className="material-symbols-outlined">{isSidebarCollapsed ? 'menu' : 'menu_open'}</span>
            </button>
            <button onClick={() => setMobileOpen(false)} className={`md:hidden p-2 rounded-lg hover:bg-surface-container-low text-on-surface-variant shrink-0 ${isSidebarCollapsed ? 'hidden' : 'ml-auto'}`}>
              <span className="material-symbols-outlined">close</span>
            </button>
          </div>
        </div>

        <div className={`flex-1 flex flex-col gap-2 overflow-y-auto scrollbar-none ${isSidebarCollapsed ? 'items-center' : ''}`}>
          {filteredNavItems.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                id={(item as { id?: string }).id}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center rounded-xl transition-all duration-200 cursor-pointer active:opacity-80 font-body-md text-body-md relative group ${
                  isSidebarCollapsed
                    ? 'w-11 h-11 mx-auto justify-center p-0'
                    : 'w-full py-3 px-3 justify-start gap-3'
                } ${
                  active 
                    ? 'text-primary dark:text-white font-semibold bg-surface-container-low dark:bg-white/10' 
                    : 'text-on-surface-variant dark:text-outline hover:bg-surface-container-low dark:hover:bg-white/5'
                }`}
                title={isSidebarCollapsed ? item.label : undefined}
              >
                <span className="material-symbols-outlined shrink-0" style={{ fontVariationSettings: active ? "'FILL' 1" : "'FILL' 0" }}>{item.icon}</span>
                <span className={`whitespace-nowrap transition-all duration-300 overflow-hidden ${isSidebarCollapsed ? 'hidden opacity-0 w-0 -translate-x-2' : 'opacity-100 w-auto translate-x-0'}`}>
                  {item.label}
                </span>
              </Link>
            );
          })}
          {/* Setup CTA (replaces ghost heuristic) */}
          <div className={`transition-all duration-300 overflow-hidden ${isSidebarCollapsed ? 'opacity-0 h-0 scale-95 pointer-events-none' : 'opacity-100 h-auto scale-100'}`}>
          {tenant && !tenant.setupComplete && (user?.role === 'SUPER_ADMIN' || user?.role === 'ADMIN' || user?.role === 'OWNER') && (
            <div className="px-2 pb-2 mt-4">
              <Link href="/dashboard/setup-guide" className="block bg-surface-container-low hover:bg-surface-container-high dark:bg-zinc-900 border border-primary/20 dark:border-sky-900 rounded-2xl p-4 transition-colors">
                <div className="flex items-center gap-2 mb-1">
                  <span className="material-symbols-outlined text-primary text-[18px]">rocket_launch</span>
                  <p className="text-sm font-bold text-on-surface dark:text-white">Workspace Setup</p>
                </div>
                <p className="text-xs text-on-surface-variant dark:text-zinc-400">Click here to complete your workspace setup guide.</p>
              </Link>
            </div>
          )}

          {/* Upgrade / Trial Card */}
          {(() => {
            if (plan.isLoading) return null;
            if (user?.role !== 'SUPER_ADMIN' && user?.role !== 'ADMIN' && user?.role !== 'OWNER') return null;

            // Trial card: always show regardless of setup progress
            if (plan.status === 'TRIAL') {
              return (
                <div className="px-2 pb-2 mt-4">
                  <div className="bg-gradient-to-br from-indigo-500 to-purple-600 p-4 rounded-2xl text-white shadow-lg shadow-indigo-500/20 relative overflow-hidden group cursor-pointer transition-transform hover:-translate-y-0.5">
                    <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10"></div>
                    <div className="relative z-10">
                      <div className="flex justify-between items-start mb-2">
                        <span className="material-symbols-outlined text-[20px]">stars</span>
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-full backdrop-blur-md">Trial</span>
                      </div>
                      <h4 className="font-bold text-sm mb-1">Upgrade to Standard</h4>
                      <p className="text-xs text-white/80 mb-3">{plan.trialDaysLeft > 0 ? `${plan.trialDaysLeft} days left in trial` : 'Trial period ending'}</p>
                      <Link href="/dashboard/settings/billing" className="block w-full text-center bg-white text-indigo-600 font-bold text-xs py-2 rounded-lg hover:bg-indigo-50 transition-colors">
                        View Plans
                      </Link>
                    </div>
                  </div>
                </div>
              );
            }

            // Expired or Cancelled: always show regardless of setup progress
            if (plan.status === 'EXPIRED' || plan.status === 'CANCELLED') {
              return (
                <div className="px-2 pb-2 mt-4">
                  <div className="bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-900 p-4 rounded-2xl shadow-sm relative overflow-hidden group cursor-pointer transition-transform hover:-translate-y-0.5">
                    <div className="relative z-10">
                      <div className="flex justify-between items-start mb-2">
                        <span className="material-symbols-outlined text-[20px] text-red-600 dark:text-red-400">warning</span>
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-red-100 dark:bg-red-900 text-red-600 dark:text-red-400 px-2 py-0.5 rounded-full">{plan.status === 'CANCELLED' ? 'Cancelled' : 'Expired'}</span>
                      </div>
                      <h4 className="font-bold text-sm text-red-900 dark:text-red-300 mb-1">{plan.status === 'CANCELLED' ? 'Subscription Cancelled' : 'Trial Expired'}</h4>
                      <p className="text-xs text-red-700 dark:text-red-400/80 mb-3">Please choose a plan to restore access.</p>
                      <Link href="/dashboard/settings/billing" className="block w-full text-center bg-red-600 text-white font-bold text-xs py-2 rounded-lg hover:bg-red-700 transition-colors">
                        View Plans
                      </Link>
                    </div>
                  </div>
                </div>
              );
            }

            // All other cards only show after setup is complete
            if (!tenant?.setupComplete) return null;

            return (
              <div className="px-2 pb-2 mt-4">
                {!plan.status && user?.role !== 'SUPER_ADMIN' && (
                  <div className="bg-surface-container-low dark:bg-zinc-900 border border-border dark:border-zinc-800 p-4 rounded-2xl shadow-sm relative overflow-hidden group cursor-pointer transition-transform hover:-translate-y-0.5 hover:border-primary">
                    <div className="relative z-10">
                      <div className="flex justify-between items-start mb-2">
                        <span className="material-symbols-outlined text-[20px] text-primary">rocket_launch</span>
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary px-2 py-0.5 rounded-full">No Plan</span>
                      </div>
                      <h4 className="font-bold text-sm text-on-surface dark:text-white mb-1">Choose a Plan</h4>
                      <p className="text-xs text-on-surface-variant dark:text-zinc-400 mb-3">Subscribe to access features.</p>
                      <Link href="/dashboard/settings/billing" className="block w-full text-center bg-primary text-on-primary font-bold text-xs py-2 rounded-lg hover:bg-primary-container transition-colors">
                        View Plans
                      </Link>
                    </div>
                  </div>
                )}
                {plan.status === 'ACTIVE' && plan.planTier === 'standard' && (
                  <div className="bg-surface-container-low dark:bg-zinc-900 border border-border dark:border-zinc-800 p-4 rounded-2xl shadow-sm relative overflow-hidden group cursor-pointer transition-transform hover:-translate-y-0.5 hover:border-primary">
                    <div className="relative z-10">
                      <div className="flex justify-between items-start mb-2">
                        <span className="material-symbols-outlined text-[20px] text-primary">rocket_launch</span>
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-primary/10 text-primary px-2 py-0.5 rounded-full">Standard</span>
                      </div>
                      <h4 className="font-bold text-sm text-on-surface dark:text-white mb-1">Unlock Features</h4>
                      <p className="text-xs text-on-surface-variant dark:text-zinc-400 mb-3">Upgrade to access AI & Webhooks.</p>
                      <Link href="/dashboard/settings/billing" className="block w-full text-center bg-primary text-on-primary font-bold text-xs py-2 rounded-lg hover:bg-primary-container transition-colors">
                        Upgrade
                      </Link>
                    </div>
                  </div>
                )}
                {plan.status === 'PAST_DUE' && (
                  <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50 p-4 rounded-2xl shadow-sm relative overflow-hidden group cursor-pointer transition-transform hover:-translate-y-0.5">
                    <div className="relative z-10">
                      <div className="flex justify-between items-start mb-2">
                        <span className="material-symbols-outlined text-[20px] text-amber-600 dark:text-amber-500">credit_card_off</span>
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-amber-100 dark:bg-amber-900/60 text-amber-600 dark:text-amber-400 px-2 py-0.5 rounded-full">Past Due</span>
                      </div>
                      <h4 className="font-bold text-sm text-amber-900 dark:text-amber-400 mb-1">Grace Period</h4>
                      <p className="text-xs text-amber-700 dark:text-amber-400/80 mb-3">Please update payment method.</p>
                      <Link href="/dashboard/settings/billing" className="block w-full text-center bg-amber-500 text-white font-bold text-xs py-2 rounded-lg hover:bg-amber-600 transition-colors">
                        Fix Payment
                      </Link>
                    </div>
                  </div>
                )}
                {plan.status === 'PENDING_PAYMENT' && (
                  <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50 p-4 rounded-2xl shadow-sm relative overflow-hidden group cursor-pointer transition-transform hover:-translate-y-0.5">
                    <div className="relative z-10">
                      <div className="flex justify-between items-start mb-2">
                        <span className="material-symbols-outlined text-[20px] text-blue-600 dark:text-blue-400">pending</span>
                        <span className="text-[10px] font-bold uppercase tracking-wider bg-blue-100 dark:bg-blue-900/60 text-blue-600 dark:text-blue-400 px-2 py-0.5 rounded-full">Processing</span>
                      </div>
                      <h4 className="font-bold text-sm text-blue-900 dark:text-blue-300 mb-1">Payment Pending</h4>
                      <p className="text-xs text-blue-700 dark:text-blue-400/80 mb-3">Your payment is being verified.</p>
                      <Link href="/dashboard/settings/billing" className="block w-full text-center bg-blue-600 text-white font-bold text-xs py-2 rounded-lg hover:bg-blue-700 transition-colors">
                        View Status
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
          </div>
        </div>

        <div className={`flex flex-col gap-2 pt-4 border-t border-border dark:border-dark-border ${isSidebarCollapsed ? 'items-center' : ''}`}>
          {filteredBottomItems.map((item) => {
            if (item.adminOnly && (!user || !['OWNER', 'ADMIN', 'SUPER_ADMIN'].includes(user.role))) return null;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                id={item.id}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center rounded-xl transition-all duration-200 cursor-pointer active:opacity-80 font-body-md text-body-md relative group ${
                  isSidebarCollapsed
                    ? 'w-11 h-11 mx-auto justify-center p-0'
                    : 'w-full py-3 px-3 justify-start gap-3'
                } ${
                  active 
                    ? 'text-primary dark:text-white font-semibold bg-surface-container-low dark:bg-white/10' 
                    : 'text-on-surface-variant dark:text-outline hover:bg-surface-container-low dark:hover:bg-white/5'
                }`}
                title={isSidebarCollapsed ? item.label : undefined}
              >
                <span className="material-symbols-outlined shrink-0" style={{ fontVariationSettings: active ? "'FILL' 1" : "'FILL' 0" }}>{item.icon}</span>
                <span className={`whitespace-nowrap transition-all duration-300 overflow-hidden ${isSidebarCollapsed ? 'hidden opacity-0 w-0 -translate-x-2' : 'opacity-100 w-auto translate-x-0'}`}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      <main className={`ml-0 w-full flex-1 flex flex-col bg-canvas dark:bg-dark-canvas relative min-w-0 transition-all duration-300 ${isSidebarCollapsed ? 'md:ml-20 md:w-[calc(100%-80px)]' : 'md:ml-sidebar-w md:w-[calc(100%-256px)]'} ${settingsMode ? 'pt-[108px]' : 'pt-header-h'}`}>
        <div className={`flex-1 w-full min-w-0 relative flex flex-col ${noPadding ? '' : 'p-margin-mobile md:p-margin-desktop'}`}>
           {!plan.isLoading && !plan.canAccess && !plan.hasNoPlan && !!user?.tenantId && router.pathname.startsWith('/dashboard/settings') && (
             <div className="bg-red-500/10 border border-red-500/20 text-red-500 px-4 py-3 rounded-xl mb-6 flex items-center gap-3 shadow-sm mx-4 mt-4 md:mx-0 md:mt-0">
               <span className="material-symbols-outlined text-[20px] shrink-0">warning</span>
               <div className="flex-1">
                 <p className="text-sm font-bold">Subscription Expired (Read-Only Mode)</p>
                 <p className="text-xs opacity-90 mt-0.5">You only have access to settings and data exports. <Link href="/dashboard/settings/billing" className="underline font-semibold ml-1 text-red-400">Renew now</Link> to restore full access.</p>
               </div>
             </div>
           )}
           {isAccessDenied ? null : children}
        </div>
      </main>



      {showQueueMigration && hasQueuePermissions && unlinkedQueues.length > 0 && (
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
        <ServiceModal
          isOpen={isServiceModalOpen}
          onClose={() => setIsServiceModalOpen(false)}
        />
      )}

      {tvModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[150] flex items-center justify-center p-4">
          <div className="bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-2xl p-6 w-full max-w-md shadow-2xl relative">
            <h2 className="text-xl font-bold text-on-surface dark:text-white mb-2">Select TV Display Queue</h2>
            <p className="text-sm text-on-surface-variant dark:text-zinc-400 mb-6">Choose a queue to display on the TV.</p>
            
            <div className="space-y-2 max-h-60 overflow-y-auto custom-scrollbar">
              <button
                onClick={() => {
                  setTvModalOpen(false);
                  const locParam = activeLocationId && activeLocationId !== 'all' ? `?locationId=${activeLocationId}` : '';
                  window.open(getTenantUrl(tenant?.subdomain || '', `/tv/${tenant?.id}${locParam}`), '_blank');
                }}
                className="w-full text-left px-4 py-3 rounded-xl border border-border dark:border-dark-border hover:border-primary hover:bg-primary/5 transition-colors font-medium flex justify-between items-center group mb-4"
              >
                <div className="flex items-center gap-2 text-primary font-bold">
                  <span className="material-symbols-outlined text-[18px]">live_tv</span>
                  All Services (Global Display)
                </div>
                <span className="material-symbols-outlined text-[18px] text-primary opacity-0 group-hover:opacity-100 transition-opacity">open_in_new</span>
              </button>

              {(() => {
                const displayQueues = tenant?.queues?.filter((q: AnyFixMe) => 
                  !activeLocationId || activeLocationId === 'all' || q.locationId === activeLocationId
                ) || [];
                
                return displayQueues.length > 0 ? (
                  displayQueues.map((q: AnyFixMe) => (
                    <button
                      key={q.id}
                      onClick={() => {
                        setTvModalOpen(false);
                        const locParam = activeLocationId && activeLocationId !== 'all' ? `&locationId=${activeLocationId}` : '';
                        window.open(getTenantUrl(tenant.subdomain || '', `/tv/${tenant.id}?queueId=${q.id}${locParam}`), '_blank');
                      }}
                      className="w-full text-left px-4 py-3 rounded-xl border border-border dark:border-dark-border hover:border-primary hover:bg-primary/5 transition-colors font-medium flex justify-between items-center group"
                    >
                      {q.name}
                      <span className="material-symbols-outlined text-[18px] text-primary opacity-0 group-hover:opacity-100 transition-opacity">open_in_new</span>
                    </button>
                  ))
                ) : (
                  <p className="text-sm text-on-surface-variant dark:text-zinc-500 text-center py-4">No queues available for this location.</p>
                );
              })()}
            </div>

            <div className="mt-6 flex justify-end">
              <button 
                onClick={() => setTvModalOpen(false)}
                className="px-4 py-2 text-sm font-semibold text-on-surface hover:bg-surface-container rounded-xl transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function AdvancedPoliciesModal({ onAccepted, userId }: { onAccepted: () => void; userId?: string }) {
  const [hasScrolledToBottom, setHasScrolledToBottom] = useState(false);
  const [isChecked, setIsChecked] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();

  // Check if content doesn't overflow on mount
  useEffect(() => {
    if (scrollRef.current) {
      if (scrollRef.current.scrollHeight <= scrollRef.current.clientHeight) {
        setHasScrolledToBottom(true);
      }
    }
  }, []);

  const handleScroll = () => {
    if (scrollRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
      if (scrollTop + clientHeight >= scrollHeight - 20) {
        setHasScrolledToBottom(true);
      }
    }
  };

  const handleAccept = async () => {
    if (!isChecked) return;
    setIsSubmitting(true);
    try {
      await fetchApi('/policies/accept', { method: 'POST', body: JSON.stringify({ type: 'TERMS_OF_SERVICE', version: '1.0' }) });
      await fetchApi('/policies/accept', { method: 'POST', body: JSON.stringify({ type: 'PRIVACY_POLICY', version: '1.0' }) });
      if (userId) {
        localStorage.setItem(`qmova_policies_accepted_${userId}`, 'true');
      }
      localStorage.setItem('qmova_policies_accepted_v1', 'true');
      toast.success('Policies accepted');
      onAccepted();
      queryClient.invalidateQueries({ queryKey: ['policies', 'accepted'] });
    } catch (e) {
      toast.error('Failed to accept policies. Please check your connection.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-[9999] flex items-center justify-center p-4 sm:p-6 animate-in fade-in zoom-in duration-300">
      <div className="bg-surface dark:bg-dark-card border border-border dark:border-dark-border rounded-3xl shadow-2xl max-w-3xl w-full flex flex-col max-h-[90vh] overflow-hidden">
        {/* Header */}
        <div className="p-6 border-b border-border dark:border-dark-border bg-surface-container-lowest dark:bg-black/20 shrink-0">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-primary shrink-0">
              <span className="material-symbols-outlined text-[24px]">gavel</span>
            </div>
            <div>
              <h2 className="text-xl font-headline-sm font-bold tracking-tight text-on-surface dark:text-white">Legal & Privacy Agreements</h2>
              <p className="text-sm font-body-sm text-on-surface-variant dark:text-outline mt-1">
                Below are brief summaries. Please read the full policies via the provided links before proceeding.
              </p>
            </div>
          </div>
        </div>

        {/* Scrollable Content */}
        <div 
          ref={scrollRef}
          onScroll={handleScroll}
          className="p-6 sm:p-8 overflow-y-auto font-body-md text-on-surface-variant dark:text-outline leading-relaxed space-y-8 flex-1"
          style={{ scrollBehavior: 'smooth' }}
        >
          <section>
            <h3 className="text-lg font-bold text-on-surface dark:text-white mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-[20px]">description</span>
                Terms of Service (Summary)
              </div>
              <Link href="/docs/legal/terms-of-service" target="_blank" className="text-sm text-primary hover:underline font-medium">Read Full Document &rarr;</Link>
            </h3>
            <div className="space-y-4 text-sm bg-surface-container-lowest dark:bg-black/10 p-5 rounded-2xl border border-border dark:border-dark-border">
              <p><strong>1. Acceptance of Terms:</strong> By accessing and using Qmova, you agree to be bound by these Terms of Service and all applicable laws and regulations.</p>
              <p><strong>2. Use License:</strong> Permission is granted to temporarily use the materials and services on Qmova for personal, non-commercial transitory viewing only.</p>
              <p><strong>3. Disclaimer:</strong> The materials on Qmova are provided on an &apos;as is&apos; basis. We make no warranties, expressed or implied, and hereby disclaim and negate all other warranties including, without limitation, implied warranties or conditions of merchantability.</p>
              <p><strong>4. Limitations:</strong> In no event shall Qmova or its suppliers be liable for any damages (including, without limitation, damages for loss of data or profit, or due to business interruption) arising out of the use or inability to use the materials on Qmova.</p>
              <p><strong>5. Governing Law:</strong> These terms and conditions are governed by and construed in accordance with the laws of the applicable jurisdiction.</p>
            </div>
          </section>
          
          <section>
            <h3 className="text-lg font-bold text-on-surface dark:text-white mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-emerald-500 text-[20px]">shield</span>
                Privacy Policy (Summary)
              </div>
              <Link href="/docs/legal/privacy-policy" target="_blank" className="text-sm text-primary hover:underline font-medium">Read Full Document &rarr;</Link>
            </h3>
            <div className="space-y-4 text-sm bg-surface-container-lowest dark:bg-black/10 p-5 rounded-2xl border border-border dark:border-dark-border">
              <p><strong>1. Information Collection:</strong> We collect information from you when you register on our site, place an order, subscribe to our newsletter, respond to a survey, or fill out a form.</p>
              <p><strong>2. Information Usage:</strong> Any of the information we collect from you may be used to personalize your experience, improve our website, improve customer service, process transactions, or send periodic emails.</p>
              <p><strong>3. Information Protection:</strong> We implement a variety of security measures to maintain the safety of your personal information when you enter, submit, or access your personal information.</p>
              <p><strong>4. Cookie Usage:</strong> Yes (Cookies are small files that a site or its service provider transfers to your computers hard drive through your Web browser (if you allow) that enables the sites or service providers systems to recognize your browser and capture and remember certain information).</p>
              <p><strong>5. Information Disclosure:</strong> We do not sell, trade, or otherwise transfer to outside parties your personally identifiable information. This does not include trusted third parties who assist us in operating our website, conducting our business, or servicing you, so long as those parties agree to keep this information confidential.</p>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-border dark:border-dark-border bg-surface-container-lowest dark:bg-black/20 shrink-0">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
            
            <div className="flex items-center gap-3 w-full sm:w-auto flex-1">
              <label className={`flex items-start sm:items-center justify-between w-full gap-4 cursor-pointer group ${!hasScrolledToBottom ? 'opacity-70' : ''}`}>
                <span className="text-sm font-medium text-on-surface dark:text-white">
                  I have read the full <Link href="/docs/legal/terms-of-service" target="_blank" className="text-primary hover:underline">Terms and Conditions</Link>, <Link href="/docs/legal/privacy-policy" target="_blank" className="text-primary hover:underline">Privacy Policy</Link>, and other legal notices.
                </span>
                <div className={`mt-0.5 sm:mt-0 w-6 h-6 shrink-0 rounded-md border-2 flex items-center justify-center transition-colors ${!hasScrolledToBottom ? 'bg-surface-container-highest/30 border-border dark:border-dark-border cursor-not-allowed' : isChecked ? 'bg-primary border-primary text-white' : 'bg-surface dark:bg-dark-canvas border-outline group-hover:border-primary'}`}>
                  {isChecked && <span className="material-symbols-outlined text-[16px] font-bold">check</span>}
                </div>
                <input 
                  type="checkbox" 
                  className="hidden" 
                  disabled={!hasScrolledToBottom || isSubmitting}
                  checked={isChecked}
                  onChange={(e) => setIsChecked(e.target.checked)}
                />
              </label>
            </div>

            <button 
              onClick={handleAccept}
              disabled={!isChecked || isSubmitting}
              className="w-full sm:w-auto px-8 h-[48px] bg-primary hover:bg-primary-container text-white rounded-xl font-bold transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              {isSubmitting ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
              ) : (
                <>
                  Accept & Continue
                  <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                </>
              )}
            </button>

          </div>
          {!hasScrolledToBottom && (
            <p className="text-xs text-alert text-center sm:text-left mt-3 font-medium">
              * Please scroll to the bottom of the policies to enable the checkbox.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}