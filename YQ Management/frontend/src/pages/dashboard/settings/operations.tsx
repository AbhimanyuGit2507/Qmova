import React, { useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import SettingsLayout from '../../../components/SettingsLayout';
import { LocationsSettings } from '../../../components/settings/LocationsSettings';
import { ServicesSettings } from '../../../components/settings/ServicesSettings';
import { ResourcesSettings } from '../../../components/settings/ResourcesSettings';

type OperationsTab = 'locations' | 'services' | 'resources';

const VALID_TABS: OperationsTab[] = ['locations', 'services', 'resources'];

const TAB_META: Record<OperationsTab, { title: string; subtitle: string }> = {
  locations: {
    title: 'Branches',
    subtitle: 'Add or remove branches, copy booking links, and jump into branch hours and rules.',
  },
  services: {
    title: 'Services',
    subtitle: 'Create and edit services — open any service to configure pricing, visit flow, and rules.',
  },
  resources: {
    title: 'Rooms and equipment',
    subtitle: 'Manage rooms, chairs, counters, and equipment linked to your services.',
  },
};

export default function OperationsSettingsPage() {
  const router = useRouter();
  const rawTab = typeof router.query.tab === 'string' ? router.query.tab : 'locations';

  useEffect(() => {
    if (router.query.tab === 'providers') {
      router.replace('/dashboard/settings/team?tab=team');
    }
  }, [router]);

  const activeTab: OperationsTab = VALID_TABS.includes(rawTab as OperationsTab)
    ? (rawTab as OperationsTab)
    : 'locations';

  return (
    <>
      <Head>
        <title>{TAB_META[activeTab].title} | Settings | Qmova</title>
      </Head>

      {activeTab === 'locations' && <LocationsSettings />}
      {activeTab === 'services' && <ServicesSettings />}
      {activeTab === 'resources' && <ResourcesSettings />}
    </>
  );
}

OperationsSettingsPage.getLayout = function getLayout(page: React.ReactElement) {
  return (
    <OperationsSettingsLayoutWrapper>{page}</OperationsSettingsLayoutWrapper>
  );
};

function OperationsSettingsLayoutWrapper({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const rawTab = typeof router.query.tab === 'string' ? router.query.tab : 'locations';
  const activeTab: OperationsTab = VALID_TABS.includes(rawTab as OperationsTab)
    ? (rawTab as OperationsTab)
    : 'locations';
  const meta = TAB_META[activeTab];

  return (
    <SettingsLayout pageTitle={meta.title} pageSubtitle={meta.subtitle}>
      {children}
    </SettingsLayout>
  );
}
