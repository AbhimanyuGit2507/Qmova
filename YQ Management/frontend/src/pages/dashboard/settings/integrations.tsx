import React, { useEffect } from 'react';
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

type IntegrationTabId =
  | 'channels'
  | 'matrix'
  | 'templates'
  | 'analytics'
  | 'announcements'
  | 'webhooks'
  | 'google';

const VALID_TABS: IntegrationTabId[] = [
  'channels',
  'matrix',
  'templates',
  'analytics',
  'announcements',
  'webhooks',
  'google',
];

const TAB_META: Record<IntegrationTabId, { title: string; subtitle: string }> = {
  channels: {
    title: 'Channels & Providers',
    subtitle: 'Configure WhatsApp Business, AWS SES email, web push, and automated chatbot routing.',
  },
  matrix: {
    title: 'Communication Matrix',
    subtitle: 'Control which lifecycle events trigger customer notifications across each channel.',
  },
  templates: {
    title: 'Omnichannel Templates',
    subtitle: 'Edit approved notification copy and dynamic visit variables for messages.',
  },
  analytics: {
    title: 'Delivery Logs',
    subtitle: 'Monitor message delivery rates, retries, and provider health in real time.',
  },
  announcements: {
    title: 'AI Announcements',
    subtitle: 'Configure voice synthesis and automated customer callout announcements.',
  },
  webhooks: {
    title: 'Webhooks',
    subtitle: 'Send signed real-time event payloads when visits, queues, or bookings update.',
  },
  google: {
    title: 'Google Business',
    subtitle: 'Connect Google Business Profile to request and sync customer reviews.',
  },
};

function resolveIntegrationTab(query: Record<string, unknown>): IntegrationTabId {
  if (query.googleAuth === 'success' || query.googleAuth === 'error') return 'google';
  const raw = typeof query.tab === 'string' ? query.tab : '';
  if (raw === 'whatsapp') return 'channels';
  return VALID_TABS.includes(raw as IntegrationTabId) ? (raw as IntegrationTabId) : 'channels';
}

export default function IntegrationsSettingsPage() {
  const router = useRouter();
  const activeTab = resolveIntegrationTab(router.query);

  useEffect(() => {
    if (router.query.googleAuth === 'success') {
      toast.success('Successfully connected to Google Business.');
      router.replace('/dashboard/settings/integrations?tab=google', undefined, { shallow: true });
    } else if (router.query.googleAuth === 'error') {
      toast.error('Failed to connect to Google Business. Please try again.');
      router.replace('/dashboard/settings/integrations?tab=google', undefined, { shallow: true });
    }
  }, [router]);

  return (
    <>
      <Head>
        <title>{TAB_META[activeTab].title} | Settings | Qmova</title>
      </Head>

      <div className="flex flex-col gap-6 w-full">
        {activeTab === 'channels' && (
          <div className="space-y-6">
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
  return <IntegrationsSettingsLayoutWrapper>{page}</IntegrationsSettingsLayoutWrapper>;
};

function IntegrationsSettingsLayoutWrapper({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const activeTab = resolveIntegrationTab(router.query);
  const meta = TAB_META[activeTab];

  return (
    <SettingsLayout pageTitle={meta.title} pageSubtitle={meta.subtitle}>
      {children}
    </SettingsLayout>
  );
}
