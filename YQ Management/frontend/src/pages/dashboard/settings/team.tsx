import React from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import SettingsLayout from '../../../components/SettingsLayout';
import StaffSettingsPage from '../../../components/settings/staff';
import { RolesTable as RolesSettingsPage } from '../../../components/settings/RolesTable';
import SecuritySettingsPage from '../../../components/settings/security';
import StaffViewBuilder from '../../../components/settings/StaffViewBuilder';

type TeamTab = 'team' | 'staff-view' | 'roles' | 'security';

const TAB_META: Record<TeamTab, { title: string; subtitle: string }> = {
  team: {
    title: 'Team & Staff',
    subtitle: 'Manage workspace administrators, operators, and on-ground service providers.',
  },
  'staff-view': {
    title: 'Staff View Builder',
    subtitle: 'Design dedicated desk layouts and live queue widgets for on-ground staff.',
  },
  roles: {
    title: 'Roles & Permissions',
    subtitle: 'Configure role-based access rules across dashboard modules and settings.',
  },
  security: {
    title: 'Security & Access',
    subtitle: 'Manage password requirements, session policies, and multi-factor authentication.',
  },
};

function resolveTeamTab(raw: unknown): TeamTab {
  if (raw === 'staff-view' || raw === 'roles' || raw === 'security') return raw;
  return 'team';
}

export default function TeamSettingsWrapper() {
  const router = useRouter();
  const activeTab = resolveTeamTab(router.query.tab);

  return (
    <>
      <Head>
        <title>{TAB_META[activeTab].title} | Settings | Qmova</title>
      </Head>

      <div className="flex flex-col gap-6 w-full">
        {activeTab === 'team' && <StaffSettingsPage />}
        {activeTab === 'staff-view' && <StaffViewBuilder />}
        {activeTab === 'roles' && <RolesSettingsPage />}
        {activeTab === 'security' && <SecuritySettingsPage />}
      </div>
    </>
  );
}

TeamSettingsWrapper.getLayout = function getLayout(page: React.ReactElement) {
  return <TeamSettingsLayoutWrapper>{page}</TeamSettingsLayoutWrapper>;
};

function TeamSettingsLayoutWrapper({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const activeTab = resolveTeamTab(router.query.tab);
  const meta = TAB_META[activeTab];

  return (
    <SettingsLayout pageTitle={meta.title} pageSubtitle={meta.subtitle}>
      {children}
    </SettingsLayout>
  );
}
