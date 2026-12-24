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
  { id: 'identity', label: 'Your business' },
  { id: 'customer', label: 'Customer experience' },
  { id: 'info', label: 'QR poster' },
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
        <title>Your business | Settings | Qmova</title>
      </Head>

      <div className="mb-4">
        <Tabs
          items={WORKSPACE_TABS}
          value={activeTab}
          onChange={handleTabChange}
          variant="pills"
          aria-label="Your business sections"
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
    <SettingsLayout pageTitle="Your business" pageSubtitle="Your name and web address, what customers see, and the QR poster for your door.">
      {page}
    </SettingsLayout>
  );
};
