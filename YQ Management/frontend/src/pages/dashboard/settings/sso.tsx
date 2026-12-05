import React from 'react';
import Head from 'next/head';
import SettingsLayout from '../../../components/SettingsLayout';
import SsoSettings from '../../../components/settings/sso';

export default function SsoSettingsPage() {
  return (
    <>
      <Head>
        <title>Single sign-on | Settings</title>
      </Head>

      <div className="flex flex-col gap-8 w-full mx-auto">
        <SsoSettings />
      </div>
    </>
  );
}

SsoSettingsPage.getLayout = function getLayout(page: React.ReactElement) {
  return (
    <SettingsLayout
      pageTitle="Single sign-on"
      pageSubtitle="Connect your identity provider (OIDC or SAML) and control how your team signs in."
    >
      {page}
    </SettingsLayout>
  );
};
