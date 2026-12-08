import React from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import SettingsLayout from '../../../components/SettingsLayout';
import WorkspaceSettingsPage from '../../../components/settings/workspace';
import QRCodesSettings from '../../../components/settings/qr-codes';
import CustomerExperienceSettings from '../../../components/settings/experience';
import { Tabs } from '../../../components/ui';

type WorkspaceTab = 'identity' | 'customer' | 'info';

const WORKSPACE_TABS: readonly { id: WorkspaceTab; label: string }[] = [
  { id: 'identity', label: 'Identity & Branding' },
  { id: 'customer', label: 'Customer Experience' },
  { id: 'info', label: 'Check-In QR & Links' },
];

export default function WorkspaceSettingsWrapper() {
  const router = useRouter();
  const rawTab = typeof router.query.tab === 'string' ? router.query.tab : 'identity';
  const activeTab: WorkspaceTab =
    rawTab === 'customer' || rawTab === 'info' ? rawTab : 'identity';

  const handleTabChange = (next: WorkspaceTab) => {
    router.replace(
      { pathname: router.pathname, query: next === 'identity' ? {} : { tab: next } },
      undefined,
      { shallow: true },
    );
  };

  return (
    <>
      <Head>
        <title>Workspace & Identity | Settings | Qmova</title>
      </Head>

      <div className="mb-4">
        <Tabs
          items={WORKSPACE_TABS}
          value={activeTab}
          onChange={handleTabChange}
          variant="pills"
          aria-label="Workspace settings sections"
        />
      </div>

      <div className="flex w-full flex-col gap-5">
        {activeTab === 'identity' && <WorkspaceSettingsPage />}
        {activeTab === 'customer' && <CustomerExperienceSettings />}
        {activeTab === 'info' && <QRCodesSettings />}
      </div>
    </>
  );
}

WorkspaceSettingsWrapper.getLayout = function getLayout(page: React.ReactElement) {
  return (
    <SettingsLayout pageTitle="Workspace & Identity" pageSubtitle="Manage your organization's core settings, customer experience, and check-in assets.">
      {page}
    </SettingsLayout>
  );
};
