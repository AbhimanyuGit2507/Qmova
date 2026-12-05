import React from 'react';
import { useRouter } from 'next/router';
import AdminLayout from './AdminLayout';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from './AuthContext';
import { findActiveGroup, getVisibleSettingsGroups, isSettingsItemActive } from '../lib/navigation';

interface SettingsLayoutProps {
  children: React.ReactNode;
  pageTitle?: string;
  pageSubtitle?: string;
  hideNavTabs?: boolean;
  hideHeader?: boolean;
  headerAction?: React.ReactNode;
  noPadding?: boolean;
}

export default function SettingsLayout({
  children,
  pageTitle = 'Settings',
  pageSubtitle = '',
  hideNavTabs = false,
  hideHeader = false,
  headerAction = null,
  noPadding = false,
}: SettingsLayoutProps) {
  const router = useRouter();
  const { user } = useAuth();

  // Groups (Organization, Branches, Offerings, Team & Roles, Messaging, Payments,
  // Billing, Developer) filtered by the same route access rules AdminLayout enforces.
  const groups = getVisibleSettingsGroups(user);
  const tab = typeof router.query.tab === 'string' ? router.query.tab : null;
  const activeGroup = findActiveGroup(groups, router.pathname, tab);
  const activeItem = activeGroup?.items.find(i => isSettingsItemActive(i, router.pathname, tab));
  const displayTitle = pageTitle === 'Settings' ? (activeItem?.label || activeGroup?.label || 'Settings') : pageTitle;

  return (
    <AdminLayout
      pageTitle="Settings"
      settingsMode
      settingsNavGroups={groups}
      settingsHeaderAction={headerAction}
      hideSettingsTabs={hideNavTabs}
      noPadding={noPadding}
    >
      <div className={noPadding ? "w-full" : "w-full mx-auto px-4 sm:px-6 lg:px-8"}>
        {/* Page Header */}
        {!hideHeader && (
          <header className="mb-8">
            <h1 className="text-2xl font-semibold text-on-surface dark:text-white tracking-tight">
              {displayTitle}
            </h1>
            {pageSubtitle && (
              <p className="text-sm text-on-surface-variant dark:text-zinc-400 mt-1 max-w-2xl leading-relaxed">
                {pageSubtitle}
              </p>
            )}
          </header>
        )}

        <AnimatePresence mode="wait">
          <motion.div
            key={router.pathname}
            initial={noPadding ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={noPadding ? undefined : { opacity: 0, y: -12 }}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className="w-full"
          >
            {children}
          </motion.div>
        </AnimatePresence>

        {!noPadding && <div className="h-24" />}
      </div>
    </AdminLayout>
  );
}
