import React, { useEffect } from 'react';
import { useRouter } from 'next/router';
import AdminLayout from './AdminLayout';
import { useAuth } from './AuthContext';
import { getVisibleSettingsGroups } from '../lib/navigation';
import { spotlightSettingById } from '../lib/settings-highlight';
import { findSettingsPageItemForRoute, recordRecentSetting } from '../lib/settings-search';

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
  hideNavTabs = false,
  headerAction = null,
  noPadding = false,
}: SettingsLayoutProps) {
  const router = useRouter();
  const { user } = useAuth();

  const groups = getVisibleSettingsGroups(user);
  const tab = typeof router.query.tab === 'string' ? router.query.tab : null;
  const highlight = typeof router.query.highlight === 'string' ? router.query.highlight : null;

  useEffect(() => {
    const pageItem = findSettingsPageItemForRoute(router.pathname, tab);
    if (pageItem) {
      recordRecentSetting({
        id: pageItem.id,
        title: pageItem.title,
        kind: pageItem.kind,
        breadcrumb: pageItem.breadcrumb,
        path: pageItem.path,
        href: pageItem.href,
      });
    }
  }, [router.pathname, tab]);

  useEffect(() => {
    if (!highlight) return;
    return spotlightSettingById(highlight);
  }, [highlight, router.asPath]);

  const displayTitle =
    pageTitle === 'Settings'
      ? groups
          .flatMap((g) => g.items)
          .find(
            (i) =>
              i.path ===
                (router.pathname === '/dashboard/settings/staff-view'
                  ? '/dashboard/settings/team'
                  : router.pathname) &&
              (!i.tab ||
                i.tab ===
                  (router.pathname === '/dashboard/settings/staff-view' ? 'staff-view' : tab)),
          )?.label || 'Settings'
      : pageTitle;

  return (
    <AdminLayout
      pageTitle={displayTitle}
      settingsMode
      settingsNavGroups={groups}
      settingsHeaderAction={headerAction}
      hideSettingsTabs={hideNavTabs}
      noPadding={noPadding}
    >
      <div className="w-full">
        {headerAction && (
          <div className="mb-4 flex items-center justify-end">{headerAction}</div>
        )}

        <div className="w-full">{children}</div>
      </div>
    </AdminLayout>
  );
}
