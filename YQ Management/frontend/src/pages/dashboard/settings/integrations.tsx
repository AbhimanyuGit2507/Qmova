import React, { useState, useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { toast } from 'sonner';
import SettingsLayout from '../../../components/SettingsLayout';
import ChannelInfrastructureTab from '../../../components/settings/communications/ChannelInfrastructureTab';
import CommunicationMatrixTab from '../../../components/settings/communications/CommunicationMatrixTab';
import OmnichannelTemplatesTab from '../../../components/settings/communications/OmnichannelTemplatesTab';
import DeliveryAnalyticsTab from '../../../components/settings/communications/DeliveryAnalyticsTab';
import ChatbotSettings from '../../../components/settings/chatbot';
import WebhooksSettings from '../../../components/settings/webhooks';
import AnnouncementsSettings from '../../../components/settings/announcements';
import GoogleBusinessSettings from '../../../components/settings/google-business';

type TabId = 'channels' | 'matrix' | 'templates' | 'analytics' | 'announcements' | 'webhooks' | 'google';

const TABS: { id: TabId; label: string; badge?: string }[] = [
  { id: 'channels', label: 'Channels & Providers' },
  { id: 'matrix', label: 'Communication Matrix' },
  { id: 'templates', label: 'Omnichannel Templates' },
  { id: 'analytics', label: 'Delivery Intelligence & Logs' },
  { id: 'announcements', label: 'AI Announcements' },
  { id: 'webhooks', label: 'Webhooks' },
  { id: 'google', label: 'Google' },
];

export default function IntegrationsSettingsPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabId>('channels');

  useEffect(() => {
    if (router.query.googleAuth === 'success') {
      setActiveTab('google');
      toast.success('Successfully connected to Google!');
      router.replace('/dashboard/settings/integrations', undefined, { shallow: true });
    } else if (router.query.googleAuth === 'error') {
      setActiveTab('google');
      toast.error('Failed to connect to Google. Please try again.');
      router.replace('/dashboard/settings/integrations', undefined, { shallow: true });
    } else if (router.query.tab) {
      const tabStr = router.query.tab as string;
      if (tabStr === 'whatsapp') setActiveTab('channels');
      else setActiveTab(tabStr as TabId);
    }
  }, [router.query]);

  return (
    <>
      <Head>
        <title>Centralized Integrations & Communications | Settings</title>
      </Head>

      <div className="flex space-x-1 border-b border-border dark:border-dark-border mb-6 overflow-x-auto">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id);
              router.replace({ pathname: router.pathname, query: { ...router.query, tab: tab.id } }, undefined, { shallow: true });
            }}
            className={`px-4 py-2 text-xs font-bold whitespace-nowrap border-b-2 transition-all flex items-center gap-1.5 ${
              activeTab === tab.id
                ? 'border-primary text-primary'
                : 'border-transparent text-on-surface-variant dark:text-zinc-400 hover:text-on-surface dark:hover:text-zinc-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-8 w-full mx-auto">
        {activeTab === 'channels' && (
          <div className="space-y-8">
            <ChannelInfrastructureTab />
            <ChatbotSettings />
          </div>
        )}
        {activeTab === 'matrix' && <CommunicationMatrixTab />}
        {activeTab === 'templates' && <OmnichannelTemplatesTab />}
        {activeTab === 'analytics' && <DeliveryAnalyticsTab />}
        {activeTab === 'announcements' && <AnnouncementsSettings />}
        {activeTab === 'webhooks' && <WebhooksSettings />}
        {activeTab === 'google' && <GoogleBusinessSettings />}
      </div>
    </>
  );
}

IntegrationsSettingsPage.getLayout = function getLayout(page: React.ReactElement) {
  return (
    <SettingsLayout
      pageTitle="Integrations & Communications"
      pageSubtitle="Manage multi-channel delivery (WhatsApp, AWS SES, Web Push), lifecycle matrix routing, cost waterfall guardrails, and templates."
    >
      {page}
    </SettingsLayout>
  );
};
