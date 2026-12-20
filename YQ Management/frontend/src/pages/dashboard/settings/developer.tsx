import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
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
        <Link
          href="/dashboard/settings/integrations?tab=webhooks"
          className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card px-5 py-4 text-card-foreground shadow-sm transition-colors hover:bg-surface-container-low"
        >
          <div>
            <p className="text-sm font-semibold">Outbound CRM &amp; Event Webhooks</p>
            <p className="text-xs text-on-surface-variant">
              Add or remove outbound webhook endpoints for visit and booking events.
            </p>
          </div>
          <ArrowRight className="size-4 shrink-0 text-on-surface-variant" aria-hidden />
        </Link>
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
