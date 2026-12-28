import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Bell,
  Building2,
  ChevronDown,
  ChevronRight,
  Coins,
  Cpu,
  Globe,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageSquare,
  Monitor,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import { useAuth } from './AuthContext';
import { useTheme, type Theme } from './ThemeProvider';
import { useUI } from './UIContext';
import { fetchApi } from '../lib/api';
import { cn } from '../lib/utils';
import { Logo } from './Logo';
import NotificationsModal, { useNotifications } from './NotificationsModal';
import { Badge, Dialog, DialogBody, DialogHeader, DialogTitle, DialogDescription } from './ui';
import { SUPER_ADMIN_COMMANDS } from '../lib/super-admin';

interface SuperAdminLayoutProps {
  children: React.ReactNode;
  pageTitle?: string;
  pageSubtitle?: string;
  breadcrumbs?: Array<{ label: string; href?: string }>;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  matchExact?: boolean;
}

const NAV_GROUPS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: 'Platform',
    items: [
      { label: 'Overview', href: '/super-admin', icon: LayoutDashboard, matchExact: true },
      { label: 'Businesses', href: '/super-admin/tenants', icon: Building2 },
      { label: 'Plans & Pricing', href: '/super-admin/pricing', icon: Package },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      { label: 'Usage & Wait Times', href: '/super-admin/analytics', icon: Activity, matchExact: true },
      { label: 'WhatsApp & Channels', href: '/super-admin/analytics/messaging', icon: MessageSquare },
      { label: 'Revenue & Unit Costs', href: '/super-admin/analytics/economics', icon: Coins },
      { label: 'Industries & Geo', href: '/super-admin/analytics/segments', icon: Globe },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Email', href: '/super-admin/email', icon: Mail },
      { label: 'Growth & Content', href: '/super-admin/growth', icon: Megaphone },
      { label: 'System & AI', href: '/super-admin/system', icon: Cpu },
    ],
  },
];

export default function SuperAdminLayout({
  children,
  pageTitle = 'Super Admin',
  breadcrumbs,
}: SuperAdminLayoutProps) {
  const router = useRouter();
  const { user, loading: authLoading, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const { isSidebarCollapsed, toggleSidebar } = useUI();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifsOpen, setNotifsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const { unreadCount } = useNotifications();

  const profileRef = useRef<HTMLDivElement>(null);

  const { data: tenantsLookup } = useQuery({
    queryKey: ['super-admin-quick-tenants'],
    queryFn: () => fetchApi<Array<{ id: string; name: string; subdomain: string; planName?: string }>>('/super-admin/tenants'),
    enabled: searchOpen && user?.role === 'SUPER_ADMIN',
    staleTime: 60_000,
  });

  const isAuthorizedSuperAdmin = user?.role === 'SUPER_ADMIN';

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
    } else if (!authLoading && user && !isAuthorizedSuperAdmin) {
      router.replace('/dashboard');
    }
  }, [authLoading, isAuthorizedSuperAdmin, router, user]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isActive = (item: NavItem) => {
    if (item.matchExact) return router.pathname === item.href;
    if (item.href === '/super-admin/tenants') {
      return router.pathname.startsWith('/super-admin/tenants');
    }
    return router.pathname === item.href || router.pathname.startsWith(`${item.href}/`);
  };

  const filteredCommands = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return SUPER_ADMIN_COMMANDS.slice(0, 7);
    return SUPER_ADMIN_COMMANDS.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q) ||
        c.keywords.some((k) => k.includes(q)),
    );
  }, [searchQuery]);

  const filteredTenants = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!tenantsLookup || !q) return [];
    return tenantsLookup
      .filter(
        (t) =>
          t.name?.toLowerCase().includes(q) ||
          t.subdomain?.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [tenantsLookup, searchQuery]);

  const renderSidebar = (onCloseMobile?: () => void) => {
    const collapsed = isSidebarCollapsed && !onCloseMobile;

    return (
      <div className="flex h-full flex-col bg-sidebar text-on-surface">
        {/* Sidebar Brand Header (52px) */}
        <div
          className={cn(
            'flex h-header-h shrink-0 items-center border-b border-sidebar-border px-3',
            collapsed ? 'justify-center' : 'justify-between gap-2',
          )}
        >
          {!collapsed && (
            <Link
              href="/super-admin"
              onClick={onCloseMobile}
              className="flex min-w-0 items-center gap-2 focus:outline-none"
            >
              <Logo height={26} href="" />
              <Badge tone="info" size="sm" className="px-1.5 text-[10px]">
                ADMIN
              </Badge>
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

        {/* Grouped Navigation */}
        <nav aria-label="Super Admin navigation" className="min-h-0 flex-1 overflow-y-auto px-2.5 py-3 space-y-4">
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              {!collapsed && (
                <p className="px-2.5 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant/75">
                  {group.label}
                </p>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isActive(item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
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
                    <Icon className="size-4 shrink-0" strokeWidth={1.75} />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Switch to Tenant Dashboard */}
        <div className="shrink-0 border-t border-sidebar-border p-2.5">
          <Link
            href="/dashboard/service-desk"
            onClick={onCloseMobile}
            title={collapsed ? 'Tenant Workspace' : undefined}
            className={cn(
              'flex items-center rounded-lg text-[0.8125rem] font-medium text-on-surface-variant hover:bg-sidebar-accent hover:text-on-surface transition-colors',
              collapsed ? 'mx-auto size-9 justify-center' : 'gap-2.5 px-2.5 py-1.5',
            )}
          >
            <ArrowLeft className="size-4 shrink-0" strokeWidth={1.75} />
            {!collapsed && <span className="truncate">Tenant Workspace</span>}
          </Link>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-canvas text-on-surface">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Super Admin Sidebar"
        className={cn(
          'hidden md:flex shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out overflow-hidden',
          isSidebarCollapsed ? 'w-[64px]' : 'w-sidebar-w',
        )}
      >
        {renderSidebar()}
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-[110] flex bg-black/50 backdrop-blur-xs md:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="h-full w-[264px] border-r border-sidebar-border bg-sidebar shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebar(() => setMobileOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col h-full overflow-hidden">
        {/* Compact 52px TopBar matching Tenant Workspace */}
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

            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[0.8125rem]">
              <Link href="/super-admin" className="hidden sm:inline shrink-0 text-on-surface-variant hover:text-on-surface transition-colors">
                Super Admin
              </Link>
              {breadcrumbs && breadcrumbs.length > 0 ? (
                breadcrumbs.map((crumb, idx) => (
                  <React.Fragment key={`${crumb.label}-${idx}`}>
                    <ChevronRight className="hidden sm:inline size-3.5 shrink-0 text-outline" aria-hidden />
                    {crumb.href ? (
                      <Link href={crumb.href} className="truncate text-on-surface-variant hover:text-on-surface">
                        {crumb.label}
                      </Link>
                    ) : (
                      <span className="truncate font-semibold text-on-surface">{crumb.label}</span>
                    )}
                  </React.Fragment>
                ))
              ) : (
                <>
                  <ChevronRight className="hidden sm:inline size-3.5 shrink-0 text-outline" aria-hidden />
                  <span className="truncate font-semibold text-on-surface">{pageTitle}</span>
                </>
              )}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Global Command Search Trigger */}
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchOpen(true);
              }}
              className="inline-flex h-8 items-center gap-2 rounded-lg border border-border bg-surface-container-low px-2.5 text-xs text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors cursor-pointer"
            >
              <Search className="size-3.5 shrink-0" />
              <span className="hidden sm:inline">Search tenants or views</span>
              <kbd className="hidden md:inline-block rounded border border-border bg-card px-1.5 py-0.5 text-[10px] font-mono text-on-surface-variant">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setNotifsOpen(true)}
              aria-label="Open notifications"
              className="relative flex size-8 items-center justify-center rounded-lg border border-border bg-surface-container-low text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors cursor-pointer"
            >
              <Bell className="size-4" />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex size-4 items-center justify-center rounded-full bg-danger text-[9px] font-bold text-white">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {/* Account & Theme Dropdown */}
            <div className="relative" ref={profileRef}>
              <button
                type="button"
                onClick={() => setProfileOpen((p) => !p)}
                aria-expanded={profileOpen}
                className="flex h-8 items-center gap-2 rounded-lg border border-border bg-surface-container-low px-2 text-xs font-medium text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
              >
                <span className="flex size-5 items-center justify-center rounded-md bg-info-soft text-[11px] font-semibold text-primary">
                  <Shield className="size-3" />
                </span>
                <span className="hidden md:inline max-w-[120px] truncate">
                  {user?.name || user?.email?.split('@')[0] || 'Admin'}
                </span>
                <ChevronDown className="size-3.5 text-on-surface-variant" />
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-1.5 w-64 rounded-xl border border-border bg-card p-2 shadow-xl z-50 space-y-2">
                  <div className="px-2 py-1.5 border-b border-border">
                    <p className="text-xs font-semibold text-on-surface truncate">
                      {user?.name || 'Platform Super Admin'}
                    </p>
                    <p className="text-[11px] text-on-surface-variant truncate">{user?.email}</p>
                  </div>

                  {/* Theme Switcher */}
                  <div className="px-2 py-1">
                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Appearance
                    </p>
                    <div className="grid grid-cols-3 gap-1 rounded-lg border border-border bg-surface-container-low p-0.5">
                      {(
                        [
                          { id: 'light', label: 'Light', Icon: Sun },
                          { id: 'system', label: 'Auto', Icon: Monitor },
                          { id: 'dark', label: 'Dark', Icon: Moon },
                        ] as const
                      ).map(({ id, label, Icon }) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setTheme(id as Theme)}
                          className={cn(
                            'flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-medium transition-colors cursor-pointer',
                            theme === id
                              ? 'bg-card text-on-surface shadow-xs'
                              : 'text-on-surface-variant hover:text-on-surface',
                          )}
                        >
                          <Icon className="size-3" />
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="border-t border-border pt-1 space-y-0.5">
                    <Link
                      href="/dashboard/service-desk"
                      onClick={() => setProfileOpen(false)}
                      className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-on-surface hover:bg-surface-container transition-colors"
                    >
                      <BarChart3 className="size-3.5 text-on-surface-variant" />
                      <span>Open Tenant Dashboard</span>
                    </Link>
                    <button
                      type="button"
                      onClick={logout}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-danger hover:bg-danger-soft transition-colors cursor-pointer"
                    >
                      <LogOut className="size-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Content Viewport */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden">
          <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
            {isAuthorizedSuperAdmin ? children : null}
          </div>
        </main>
      </div>

      {/* Global Command Search Modal */}
      <NotificationsModal open={notifsOpen} onClose={() => setNotifsOpen(false)} />
      <Dialog open={searchOpen} onOpenChange={setSearchOpen} size="md" flush>
        <DialogHeader onClose={() => setSearchOpen(false)}>
          <DialogTitle>Quick Jump</DialogTitle>
          <DialogDescription>Jump directly to any Super Admin module or tenant profile.</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-on-surface-variant" />
            <input
              autoFocus
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search businesses, analytics pages, or tools..."
              className="h-10 w-full rounded-lg border border-border bg-surface-container-low pl-9 pr-3 text-sm text-on-surface placeholder:text-on-surface-variant focus:outline-none focus:ring-2 focus:ring-ring/35"
            />
          </div>

          {filteredTenants.length > 0 && (
            <div className="space-y-1">
              <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
                Matching Businesses
              </p>
              {filteredTenants.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSearchOpen(false);
                    router.push(`/super-admin/tenants/${t.id}`);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-surface-container transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-on-surface truncate">{t.name}</p>
                    <p className="text-[11px] text-on-surface-variant font-mono truncate">{t.subdomain}</p>
                  </div>
                  {t.planName && <Badge tone="neutral" size="sm">{t.planName}</Badge>}
                </button>
              ))}
            </div>
          )}

          <div className="space-y-1">
            <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant">
              Super Admin Destinations
            </p>
            {filteredCommands.map((cmd) => (
              <button
                key={cmd.id}
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  router.push(cmd.href);
                }}
                className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-surface-container transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium text-on-surface truncate">{cmd.title}</p>
                  <p className="text-[11px] text-on-surface-variant truncate">{cmd.subtitle}</p>
                </div>
                <Badge tone="neutral" size="sm">{cmd.group}</Badge>
              </button>
            ))}
          </div>
        </DialogBody>
      </Dialog>
    </div>
  );
}
