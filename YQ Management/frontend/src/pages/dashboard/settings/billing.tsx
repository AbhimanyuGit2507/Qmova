import React from 'react';
import Head from 'next/head';
import SettingsLayout from '../../../components/SettingsLayout';
import BillingSettings from '../../../components/settings/billing';

export default function billingSettingsPage() {
  return (
    <>
      <Head>
        <title>Qmova Plan &amp; Billing | Settings | Qmova</title>
      </Head>

      <div className="flex flex-col gap-8 w-full mx-auto">
        <BillingSettings />
      </div>
    </>
  );
}


billingSettingsPage.getLayout = function getLayout(page: React.ReactElement) {
  return (
    <SettingsLayout pageTitle="Qmova Plan & Billing" pageSubtitle="Manage your Qmova subscription, plan limits, and billing receipts.">
      {page}
    </SettingsLayout>
  );
};
