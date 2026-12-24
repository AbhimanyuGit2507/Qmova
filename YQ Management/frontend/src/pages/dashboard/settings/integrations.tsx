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
    title: 'WhatsApp',
    subtitle: 'Connect WhatsApp, then set up the assistant that answers customers.',
  },
  email: {
    title: 'Email',
    subtitle: 'Who emails to your customers come from, and how they look.',
  },
  matrix: {
    title: 'Messages',
    subtitle: 'Choose which messages customers get, how they get them, and what they say.',
  },
  templates: {
    title: 'Messages',
    subtitle: 'Choose which messages customers get, how they get them, and what they say.',
  },
  analytics: {
    title: 'Message log',
    subtitle: 'Every message sent to a customer, and whether it arrived.',
  },
  announcements: {
    title: 'Lobby screen and voice',
    subtitle: 'What the TV in your waiting area shows, and the voice that calls people.',
  },
  webhooks: {
    title: 'Webhooks',
    subtitle: 'Tell your other software when something happens in Qmova.',
  },
  google: {
    title: 'Google',
    subtitle: 'Calendar, reviews, and a booking button on Google Maps.',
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
      toast.success('Google is connected.');
      router.replace('/dashboard/settings/integrations?tab=google', undefined, { shallow: true });
    } else if (router.query.googleAuth === 'error') {
      toast.error('We could not connect to Google. Try again.');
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
