import React from 'react';
import Head from 'next/head';
import SettingsLayout from '../../../components/SettingsLayout';
import DeveloperSettings from '../../../components/settings/developer';

export default function DeveloperSettingsPage() {
  return (
    <>
      <Head>
        <title>Developer | Settings</title>
      </Head>
      <div className="mx-auto flex w-full flex-col gap-8">
        <DeveloperSettings />
      </div>
    </>
  );
}

DeveloperSettingsPage.getLayout = function getLayout(page: React.ReactElement) {
  return (
    <SettingsLayout
      pageTitle="Developer"
      pageSubtitle="API keys for your own integrations, and a downloadable audit trail."
    >
      {page}
    </SettingsLayout>
  );
};
