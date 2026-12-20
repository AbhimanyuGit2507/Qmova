/**
 * Canonical Customer Experience configuration, geolocation helpers,
 * and WCAG contrast utilities shared across Tenant Settings, Backend,
 * and Customer Portal pages.
 */

export type PortalTemplateId = 'studio' | 'clinical' | 'editorial' | 'warm' | 'express';
export type PortalCornerStyle = 'sharp' | 'rounded' | 'pill';
export type PortalMotionStyle = 'smooth' | 'crisp' | 'gentle' | 'none';
export type PortalThemeMode = 'light' | 'dark' | 'system';

export interface PortalTemplateSpec {
  id: PortalTemplateId;
  name: string;
  tagline: string;
  vibe: string;
  defaultColor: string;
  corners: PortalCornerStyle;
  motion: PortalMotionStyle;
  headingFont: 'sans' | 'serif' | 'newsreader' | 'display';
  previewBg: string;
  previewCard: string;
}

export const PORTAL_TEMPLATES: readonly PortalTemplateSpec[] = [
  {
    id: 'studio',
    name: 'Modern Studio',
    tagline: 'Clean, balanced, ultra-fast',
    vibe: 'Salons, clinics, offices & modern retail',
    defaultColor: '#1571FF',
    corners: 'rounded',
    motion: 'smooth',
    headingFont: 'sans',
    previewBg: '#F8FAFC',
    previewCard: '#FFFFFF',
  },
  {
    id: 'clinical',
    name: 'Clinical Calm',
    tagline: 'Serene, reassuring, high-trust',
    vibe: 'Hospitals, dentists, diagnostics & wellness',
    defaultColor: '#0F766E',
    corners: 'rounded',
    motion: 'gentle',
    headingFont: 'sans',
    previewBg: '#F2F7F6',
    previewCard: '#FFFFFF',
  },
  {
    id: 'editorial',
    name: 'Editorial Luxury',
    tagline: 'Refined serif display, gallery poise',
    vibe: 'Boutiques, aesthetic clinics, spas & lounges',
    defaultColor: '#1F2937',
    corners: 'sharp',
    motion: 'gentle',
    headingFont: 'serif',
    previewBg: '#FAF8F5',
    previewCard: '#FFFFFF',
  },
  {
    id: 'warm',
    name: 'Warm Hospitality',
    tagline: 'Inviting, soft, friendly warmth',
    vibe: 'Restaurants, cafes, barbers & events',
    defaultColor: '#B45309',
    corners: 'pill',
    motion: 'smooth',
    headingFont: 'newsreader',
    previewBg: '#FBF7F2',
    previewCard: '#FFFFFF',
  },
  {
    id: 'express',
    name: 'Bold Express',
    tagline: 'High-contrast, crisp, snappy action',
    vibe: 'Auto bays, tech repair, banks & fast queues',
    defaultColor: '#18181B',
    corners: 'sharp',
    motion: 'crisp',
    headingFont: 'display',
    previewBg: '#F4F4F5',
    previewCard: '#FFFFFF',
  },
];

export function resolvePortalTemplate(id?: string | null): PortalTemplateSpec {
  return PORTAL_TEMPLATES.find((t) => t.id === id) ?? PORTAL_TEMPLATES[0];
}

export interface CustomerPortalConfig {
  welcomeTitle?: string;
  welcomeMessage?: string;
  supportContact?: string;
  faviconUrl?: string;
  whiteLabelEnabled?: boolean;
  templateId?: PortalTemplateId;
  cornerStyle?: PortalCornerStyle;
  motionStyle?: PortalMotionStyle;
}

export interface CustomerPwaConfig {
  enabled: boolean;
  appName?: string;
  shortName?: string;
  promptMessage?: string;
}

export interface CustomerGeolocationConfig {
  enabled: boolean;
  autoSelectNearest: boolean;
  enforceCheckinRadius: boolean;
  checkinRadiusMeters?: number | null;
}

export interface CustomerOtpConfig {
  requiredOnBooking: boolean;
  requiredOnCheckin: boolean;
  channels: Array<'whatsapp' | 'email'>;
}

export interface CustomerFeedbackConfig {
  enabled: boolean;
  questions: Array<{ id?: string; label: string; type?: 'rating' | 'text' }>;
}

export type TtsEmotion = 'friendly' | 'calm' | 'professional' | 'energetic';
export type TtsProvider = 'edge-neural' | 'browser';
export type TtsChimeStyle = 'classic' | 'soft' | 'bell' | 'none';
export type TvTheme = 'obsidian' | 'midnight' | 'daylight';

export interface TtsAnnouncementConfig {
  enabled: boolean;
  provider?: TtsProvider;
  language: string;
  voice: 'female' | 'male';
  voiceId?: string;
  emotion?: TtsEmotion;
  rate?: number;
  pitch?: number;
  template: string;
  bilingualEnabled?: boolean;
  secondaryLanguage?: string;
  secondaryVoiceId?: string;
  secondaryTemplate?: string;
  repeatCount?: 1 | 2;
  chimeStyle?: TtsChimeStyle;
}

export interface TvDisplayConfig {
  theme?: TvTheme;
  showClock?: boolean;
  showQrCode?: boolean;
  showRecentlyServed?: boolean;
  showEstimatedWait?: boolean;
  tickerMessage?: string;
}

export interface CustomerExperienceConfig {
  themeMode?: PortalThemeMode;
  portal?: CustomerPortalConfig;
  pwa?: CustomerPwaConfig;
  geolocation?: CustomerGeolocationConfig;
  otp?: CustomerOtpConfig;
  globalIntakeForm?: Array<{
    id: string;
    label: string;
    type: string;
    required?: boolean;
    placeholder?: string;
    options?: string[];
  }>;
  feedback?: CustomerFeedbackConfig;
  tvPrivacyMode?: string;
  ttsAnnouncements?: TtsAnnouncementConfig | Record<string, unknown>;
  tvDisplay?: TvDisplayConfig;
}

export const DEFAULT_CUSTOMER_EXPERIENCE: Required<
  Pick<CustomerExperienceConfig, 'portal' | 'pwa' | 'geolocation' | 'otp' | 'feedback'>
> = {
  portal: {
    welcomeTitle: '',
    welcomeMessage: '',
    supportContact: '',
  },
  pwa: {
    enabled: true,
    appName: '',
    shortName: '',
    promptMessage: 'Get instant lock-screen alerts when your turn approaches.',
  },
  geolocation: {
    enabled: true,
    autoSelectNearest: false,
    enforceCheckinRadius: false,
    checkinRadiusMeters: null,
  },
  otp: {
    requiredOnBooking: true,
    requiredOnCheckin: true,
    channels: ['whatsapp', 'email'],
  },
  feedback: {
    enabled: true,
    questions: [],
  },
};

export function normalizeCustomerExperience(raw: unknown): CustomerExperienceConfig {
  const obj =
    raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const portal =
    obj.portal && typeof obj.portal === 'object'
      ? (obj.portal as Record<string, unknown>)
      : {};
  const pwa =
    obj.pwa && typeof obj.pwa === 'object'
      ? (obj.pwa as Record<string, unknown>)
      : {};
  const geolocation =
    obj.geolocation && typeof obj.geolocation === 'object'
      ? (obj.geolocation as Record<string, unknown>)
      : {};
  const otp =
    obj.otp && typeof obj.otp === 'object'
      ? (obj.otp as Record<string, unknown>)
      : {};
  const feedback =
    obj.feedback && typeof obj.feedback === 'object'
      ? (obj.feedback as Record<string, unknown>)
      : {};

  return {
    ...obj,
    themeMode:
      obj.themeMode === 'light' || obj.themeMode === 'dark' || obj.themeMode === 'system'
        ? obj.themeMode
        : undefined,
    portal: {
      welcomeTitle: typeof portal.welcomeTitle === 'string' ? portal.welcomeTitle : '',
      welcomeMessage: typeof portal.welcomeMessage === 'string' ? portal.welcomeMessage : '',
      supportContact: typeof portal.supportContact === 'string' ? portal.supportContact : '',
      faviconUrl: typeof portal.faviconUrl === 'string' ? portal.faviconUrl : '',
      whiteLabelEnabled: portal.whiteLabelEnabled !== undefined ? Boolean(portal.whiteLabelEnabled) : undefined,
      templateId: PORTAL_TEMPLATES.some((t) => t.id === portal.templateId)
        ? (portal.templateId as PortalTemplateId)
        : 'studio',
      cornerStyle:
        portal.cornerStyle === 'sharp' || portal.cornerStyle === 'rounded' || portal.cornerStyle === 'pill'
          ? portal.cornerStyle
          : undefined,
      motionStyle:
        portal.motionStyle === 'smooth' ||
        portal.motionStyle === 'crisp' ||
        portal.motionStyle === 'gentle' ||
        portal.motionStyle === 'none'
          ? portal.motionStyle
          : undefined,
    },
    pwa: {
      enabled: pwa.enabled !== undefined ? Boolean(pwa.enabled) : true,
      appName: typeof pwa.appName === 'string' ? pwa.appName : '',
      shortName: typeof pwa.shortName === 'string' ? pwa.shortName : '',
      promptMessage:
        typeof pwa.promptMessage === 'string' && pwa.promptMessage.trim()
          ? pwa.promptMessage
          : DEFAULT_CUSTOMER_EXPERIENCE.pwa.promptMessage,
    },
    geolocation: {
      enabled: geolocation.enabled !== undefined ? Boolean(geolocation.enabled) : true,
      autoSelectNearest: Boolean(geolocation.autoSelectNearest),
      enforceCheckinRadius: Boolean(geolocation.enforceCheckinRadius),
      checkinRadiusMeters:
        typeof geolocation.checkinRadiusMeters === 'number' &&
        Number.isFinite(geolocation.checkinRadiusMeters)
          ? geolocation.checkinRadiusMeters
          : null,
    },
    otp: {
      requiredOnBooking:
        otp.requiredOnBooking !== undefined ? Boolean(otp.requiredOnBooking) : true,
      requiredOnCheckin:
        otp.requiredOnCheckin !== undefined ? Boolean(otp.requiredOnCheckin) : true,
      channels:
        Array.isArray(otp.channels) && otp.channels.length > 0
          ? (otp.channels.filter((c) => c === 'whatsapp' || c === 'email') as Array<
              'whatsapp' | 'email'
            >)
          : ['whatsapp', 'email'],
    },
    feedback: {
      enabled: feedback.enabled !== undefined ? Boolean(feedback.enabled) : true,
      questions: Array.isArray(feedback.questions)
        ? (feedback.questions as CustomerFeedbackConfig['questions'])
        : [],
    },
    globalIntakeForm: Array.isArray(obj.globalIntakeForm)
      ? (obj.globalIntakeForm as CustomerExperienceConfig['globalIntakeForm'])
      : [],
  };
}

/** Great-circle Haversine distance in kilometers between two lat/lng points. */
export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistanceKm(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '';
  if (km < 1) return `${Math.max(50, Math.round((km * 1000) / 50) * 50)} m away`;
  if (km < 10) return `${km.toFixed(1)} km away`;
  return `${Math.round(km)} km away`;
}

/** Returns accessible foreground ('#FFFFFF' or '#0F172A') with maximum WCAG 2.1 contrast for any hex brand color. */
export function getContrastForeground(hexColor?: string | null): string {
  const raw = (hexColor || '#1571FF').replace('#', '').trim();
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((c) => c + c)
          .join('')
      : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return '#FFFFFF';
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const luminance = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  // Compare exact WCAG contrast ratios against #FFFFFF (L=1.0) and #0F172A (L≈0.0074).
  const whiteContrast = 1.05 / (luminance + 0.05);
  const darkContrast = (luminance + 0.05) / (0.0074 + 0.05);
  return whiteContrast >= 4.5 || whiteContrast >= darkContrast ? '#FFFFFF' : '#0F172A';
}

export const DEFAULT_TTS_CONFIG: TtsAnnouncementConfig = {
  enabled: false,
  provider: 'edge-neural',
  language: 'en-US',
  voice: 'female',
  voiceId: 'en-US-AriaNeural',
  emotion: 'friendly',
  rate: 0.95,
  pitch: 0,
  template: 'Ticket {{token}}, {{name}}, please proceed to {{resource}}.',
  bilingualEnabled: false,
  secondaryLanguage: 'hi-IN',
  secondaryVoiceId: 'hi-IN-SwaraNeural',
  secondaryTemplate: 'टोकन नंबर {{token}}, {{name}}, कृपया {{resource}} पर जाएं।',
  repeatCount: 1,
  chimeStyle: 'classic',
};

export const DEFAULT_TV_DISPLAY_CONFIG: Required<TvDisplayConfig> = {
  theme: 'obsidian',
  showClock: true,
  showQrCode: true,
  showRecentlyServed: true,
  showEstimatedWait: true,
  tickerMessage: '',
};

export function normalizeTtsConfig(raw: unknown): TtsAnnouncementConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const validEmotions: TtsEmotion[] = ['friendly', 'calm', 'professional', 'energetic'];
  const validChimes: TtsChimeStyle[] = ['classic', 'soft', 'bell', 'none'];
  const rateNum = typeof obj.rate === 'number' && Number.isFinite(obj.rate)
    ? Math.min(1.4, Math.max(0.7, obj.rate))
    : DEFAULT_TTS_CONFIG.rate!;
  const pitchNum = typeof obj.pitch === 'number' && Number.isFinite(obj.pitch)
    ? Math.min(12, Math.max(-12, Math.round(obj.pitch)))
    : DEFAULT_TTS_CONFIG.pitch!;

  return {
    enabled: obj.enabled !== undefined ? Boolean(obj.enabled) : false,
    provider: obj.provider === 'browser' ? 'browser' : 'edge-neural',
    language: typeof obj.language === 'string' && obj.language ? obj.language : DEFAULT_TTS_CONFIG.language,
    voice: obj.voice === 'male' ? 'male' : 'female',
    voiceId: typeof obj.voiceId === 'string' && obj.voiceId ? obj.voiceId : undefined,
    emotion: validEmotions.includes(obj.emotion as TtsEmotion) ? (obj.emotion as TtsEmotion) : 'friendly',
    rate: rateNum,
    pitch: pitchNum,
    template: typeof obj.template === 'string' && obj.template.trim()
      ? obj.template
      : DEFAULT_TTS_CONFIG.template,
    bilingualEnabled: Boolean(obj.bilingualEnabled),
    secondaryLanguage: typeof obj.secondaryLanguage === 'string' && obj.secondaryLanguage
      ? obj.secondaryLanguage
      : DEFAULT_TTS_CONFIG.secondaryLanguage,
    secondaryVoiceId: typeof obj.secondaryVoiceId === 'string' && obj.secondaryVoiceId
      ? obj.secondaryVoiceId
      : undefined,
    secondaryTemplate: typeof obj.secondaryTemplate === 'string' && obj.secondaryTemplate.trim()
      ? obj.secondaryTemplate
      : DEFAULT_TTS_CONFIG.secondaryTemplate,
    repeatCount: obj.repeatCount === 2 ? 2 : 1,
    chimeStyle: validChimes.includes(obj.chimeStyle as TtsChimeStyle)
      ? (obj.chimeStyle as TtsChimeStyle)
      : 'classic',
  };
}

export function normalizeTvDisplayConfig(raw: unknown): Required<TvDisplayConfig> {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const validThemes: TvTheme[] = ['obsidian', 'midnight', 'daylight'];
  return {
    theme: validThemes.includes(obj.theme as TvTheme) ? (obj.theme as TvTheme) : 'obsidian',
    showClock: obj.showClock !== undefined ? Boolean(obj.showClock) : true,
    showQrCode: obj.showQrCode !== undefined ? Boolean(obj.showQrCode) : true,
    showRecentlyServed: obj.showRecentlyServed !== undefined ? Boolean(obj.showRecentlyServed) : true,
    showEstimatedWait: obj.showEstimatedWait !== undefined ? Boolean(obj.showEstimatedWait) : true,
    tickerMessage: typeof obj.tickerMessage === 'string' ? obj.tickerMessage : '',
  };
}

export function formatTtsAnnouncementText(
  template: string,
  vars: {
    token?: string;
    name?: string;
    service?: string;
    resource?: string;
    location?: string;
  },
  privacyMode: 'FULL_NAME' | 'MASKED_NAME' | 'TICKET_ONLY' | string = 'FULL_NAME',
): string {
  const token = (vars.token || 'A1').replace(/^#/, '');
  const spokenName =
    privacyMode === 'TICKET_ONLY'
      ? ''
      : privacyMode === 'MASKED_NAME'
        ? (vars.name || '').split(' ')[0] || ''
        : vars.name || '';
  const service = vars.service || vars.location || 'service';
  const resource = vars.resource || 'the counter';
  const location = vars.location || '';

  return (template || DEFAULT_TTS_CONFIG.template)
    .replace(/\{\{?token\}?\}/g, token)
    .replace(/\{\{?name\}?\}/g, spokenName)
    .replace(/\{\{?service\}?\}/g, service)
    .replace(/\{\{?queueName\}?\}/g, service)
    .replace(/\{\{?resource\}?\}/g, resource)
    .replace(/\{\{?location\}?\}/g, location)
    .replace(/,\s*,+/g, ',')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+,/g, ',')
    .trim();
}

const MULTI_PART_PUBLIC_SUFFIXES = new Set([
  'co.uk',
  'org.uk',
  'me.uk',
  'co.za',
  'org.za',
  'net.za',
  'com.au',
  'net.au',
  'org.au',
  'co.in',
  'net.in',
  'org.in',
  'com.br',
  'com.mx',
  'co.nz',
  'co.jp',
  'com.sg',
  'com.ng',
  'co.ke',
  'com.gh',
  'ae',
]);

export function normalizePortalDomainInput(raw: string): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split('?')[0]
    .split('#')[0]
    .split(':')[0]
    .replace(/\.+$/, '')
    .trim();
}

export function extractRegistrableDomain(hostname: string): string {
  const clean = normalizePortalDomainInput(hostname);
  const parts = clean.split('.').filter(Boolean);
  if (parts.length <= 2) return clean;
  const lastTwo = parts.slice(-2).join('.');
  if (MULTI_PART_PUBLIC_SUFFIXES.has(lastTwo) && parts.length >= 3) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}

export function isApexPortalDomain(hostname: string): boolean {
  const clean = normalizePortalDomainInput(hostname);
  if (!clean) return false;
  return clean === extractRegistrableDomain(clean);
}

export function extractDomainHostLabel(hostname: string): string {
  const clean = normalizePortalDomainInput(hostname);
  const root = extractRegistrableDomain(clean);
  if (!clean || clean === root) return '@';
  return clean.slice(0, clean.length - root.length - 1) || '@';
}

export function resolveTenantPortalBaseUrl(
  tenant?: {
    subdomain?: string | null;
    customPortalDomain?: string | null;
    customPortalDomainStatus?: string | null;
  } | null,
  fallbackDomainBase: string = 'qmova.yqbuddy.com',
): string {
  if (
    tenant?.customPortalDomain &&
    tenant?.customPortalDomainStatus === 'VERIFIED'
  ) {
    return `https://${tenant.customPortalDomain}`;
  }
  const cleanBase = normalizePortalDomainInput(fallbackDomainBase) || 'qmova.yqbuddy.com';
  if (tenant?.subdomain) {
    return `https://${tenant.subdomain}.${cleanBase}`;
  }
  return `https://${cleanBase}`;
}



