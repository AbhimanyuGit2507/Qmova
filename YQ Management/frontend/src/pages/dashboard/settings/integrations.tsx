import React, { useEffect } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import { toast } from 'sonner';
import SettingsLayout from '../../../components/SettingsLayout';
import WhatsAppConnect from '../../../components/settings/communications/WhatsAppConnect';
import EmailChannel from '../../../components/settings/communications/EmailChannel';
import CustomerMessages from '../../../components/settings/communications/CustomerMessages';
import OmnichannelTemplatesTab from '../../../components/settings/communications/OmnichannelTemplatesTab';
import DeliveryAnalyticsTab from '../../../components/settings/communications/DeliveryAnalyticsTab';
import ChatbotSettings from '../../../components/settings/chatbot';
import WebhooksSettings from '../../../components/settings/webhooks';
import AnnouncementsSettings from '../../../components/settings/announcements';
import GoogleBusinessSettings from '../../../components/settings/google-business';

type IntegrationTabId =
  | 'whatsapp'
  | 'email'
  | 'matrix'
  | 'templates'
  | 'analytics'
  | 'announcements'
  | 'webhooks'
  | 'google';

const VALID_TABS: IntegrationTabId[] = [
  'whatsapp',
  'email',
  'matrix',
  'templates',
  'analytics',
  'announcements',
  'webhooks',
  'google',
];

const TAB_META: Record<IntegrationTabId, { title: string; subtitle: string }> = {
  whatsapp: {
    title: 'WhatsApp & AI Desk',
    subtitle: 'Connect WhatsApp, then set up the assistant that answers customers.',
  },
  email: {
    title: 'Email',
    subtitle: 'Sender name, email sending domain (DKIM), SMTP and email branding.',
  },
  matrix: {
    title: 'Messages & Templates',
    subtitle: 'Turn automated messages on/off, choose channels, spend caps and edit copy.',
  },
  templates: {
    title: 'Messages & Templates',
    subtitle: 'Turn automated messages on/off, choose channels, spend caps and edit copy.',
  },
  analytics: {
    title: 'Delivery Logs',
    subtitle: 'Monitor message delivery rates, retries, and provider health in real time.',
  },
  announcements: {
    title: 'AI Announcements & TV',
    subtitle: 'Configure voice synthesis, bilingual callouts, and lobby TV screen appearance.',
  },
  webhooks: {
    title: 'Webhooks',
    subtitle: 'Manage outbound event webhook URLs when visits, queues, or bookings update.',
  },
  google: {
    title: 'Google Business',
    subtitle: 'Connect Google Business for 2-way Calendar sync, post-visit reviews, and Maps booking links.',
  },
};

function resolveIntegrationTab(query: Record<string, unknown>): IntegrationTabId {
  if (query.googleAuth === 'success' || query.googleAuth === 'error') return 'google';
  const raw = typeof query.tab === 'string' ? query.tab : '';
  if (raw === 'channels') return 'whatsapp'; // old links
  return VALID_TABS.includes(raw as IntegrationTabId) ? (raw as IntegrationTabId) : 'whatsapp';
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
        {activeTab === 'whatsapp' && (
          <div className="space-y-6">
            <section aria-labelledby="wa-step-1" className="space-y-3">
              <h2 id="wa-step-1" className="text-label-caps text-on-surface-variant">
                Step 1 · Connect WhatsApp
              </h2>
              <WhatsAppConnect />
            </section>
            <section aria-labelledby="wa-step-2" className="space-y-3">
              <h2 id="wa-step-2" className="text-label-caps text-on-surface-variant">
                Step 2 · Automatic answers
              </h2>
              <ChatbotSettings />
            </section>
          </div>
        )}
        {activeTab === 'email' && <EmailChannel />}
        {activeTab === 'matrix' && <CustomerMessages />}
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
