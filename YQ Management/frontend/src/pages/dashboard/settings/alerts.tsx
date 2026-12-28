import React from 'react';
import Head from 'next/head';
import SettingsLayout from '../../../components/SettingsLayout';
import AlertsAndReports from '../../../components/settings/alerts';

export default function AlertsSettingsPage() {
  return (
    <>
      <Head>
        <title>Alerts and reports | Settings</title>
      </Head>
      <AlertsAndReports />
    </>
  );
}

AlertsSettingsPage.getLayout = function getLayout(page: React.ReactElement) {
  return (
    <SettingsLayout pageTitle="Alerts and reports" pageSubtitle="Which emails you get about your business.">
      {page}
    </SettingsLayout>
  );
};
