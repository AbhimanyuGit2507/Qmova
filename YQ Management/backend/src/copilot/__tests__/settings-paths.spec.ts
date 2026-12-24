import {
  COPILOT_SETTINGS_REGISTRY,
  DEFAULT_TTS_CONFIG,
  DEFAULT_TV_DISPLAY_CONFIG,
  getAtPath,
  type ChatbotConfig,
  type CustomerExperienceConfig,
} from '@yq/shared';
import { Prisma } from '@prisma/client';

/**
 * The assistant may only offer settings something really reads. The nested
 * ones below are written the way the settings pages save them.
 */
const chatbotConfig: ChatbotConfig = {
  botName: 'x',
  welcomeMessage: 'x',
  booking: { mode: 'BOTH' },
};
const customerExperience: CustomerExperienceConfig = {
  portal: { welcomeTitle: 'x', welcomeMessage: 'x' },
  pwa: { enabled: true },
  geolocation: {
    enabled: true,
    enforceCheckinRadius: true,
    autoSelectNearest: true,
  },
  otp: { requiredOnBooking: true, channels: ['email'] },
  tvPrivacyMode: 'FULL_NAME',
  ttsAnnouncements: DEFAULT_TTS_CONFIG,
  tvDisplay: DEFAULT_TV_DISPLAY_CONFIG,
};
const quietHours = {
  enabled: true,
  startLocalTime: '21:00',
  endLocalTime: '07:00',
};
const saved = {
  tenant: {
    branding: { enabled: true, primaryColor: '#1571FF' },
    chatbotConfig,
    customerExperience,
    communicationConfig: {
      quietHours,
      waterfallRules: {
        skipWhatsAppIfTabActive: true,
        onlyUrgentWhatsApp: true,
        maxWhatsAppPerVisit: 1,
      },
    },
    taxConfig: {
      country: 'ZA',
      businessLegalName: 'x',
      taxNumber: 'x',
      defaultTaxRatePercent: 15,
      taxInclusive: true,
    },
  },
  location: {
    communicationConfig: {
      quietHours,
      senderName: 'x',
      channels: { webPush: true, email: true, whatsapp: true },
    },
    smartRules: {
      autoQueueBeforeStart: true,
      stopWalkInsPastClosing: true,
      completeOnCallNext: true,
    },
  },
  emailSettings: {},
};
const columns = {
  tenant: Prisma.TenantScalarFieldEnum,
  location: Prisma.LocationScalarFieldEnum,
  emailSettings: Prisma.TenantEmailSettingsScalarFieldEnum,
};

// Entries without a path only point people to a page.
it.each(
  COPILOT_SETTINGS_REGISTRY.filter((s) => s.storagePath).map(
    (s) => [s.key, s] as const,
  ),
)('%s is saved where it is read', (_key, { scope, storagePath }) => {
  expect(Object.keys(columns[scope])).toContain(storagePath.split('.')[0]);
  if (storagePath.includes('.')) {
    expect(getAtPath(saved[scope], storagePath)).toBeDefined();
  }
});
