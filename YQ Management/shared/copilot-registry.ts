/**
 * Unified Settings & Sub-Settings Knowledge Base for the Qmova AI Copilot.
 * Single source of truth for semantic discovery, schema validation, RBAC,
 * deep-link routing, cache invalidation, and secret guardrails.
 */

export type CopilotSettingScope = 'tenant' | 'location' | 'emailSettings';
export type CopilotSafetyTier =
  | 'DRAFT_CONFIRM'
  | 'HIGH_RISK_CONFIRM'
  | 'UI_ONLY_SECRET';
export type CopilotValueType =
  | 'boolean'
  | 'string'
  | 'number'
  | 'enum'
  | 'time'
  | 'color'
  | 'email'
  | 'url';

export interface CopilotSettingSpec {
  /** Stable dot-key, e.g. `branch.quietHours.enabled` */
  key: string;
  title: string;
  group: string;
  description: string;
  synonyms: string[];
  scope: CopilotSettingScope;
  /** Exact Prisma column or JSON dot-path (empty for UI_ONLY_SECRET entries). */
  storagePath: string;
  valueType: CopilotValueType;
  enumValues?: readonly string[];
  min?: number;
  max?: number;
  safetyTier: CopilotSafetyTier;
  requiredRoles: readonly ('OWNER' | 'ADMIN' | 'SUPER_ADMIN' | 'MANAGER')[];
  uiHref: string;
  invalidateQueryKeys: readonly string[];
  /** Optional guidance note for precedence or side-effects. */
  note?: string;
}

const ADMIN_ROLES = ['OWNER', 'ADMIN', 'SUPER_ADMIN'] as const;
const MANAGER_UP = ['OWNER', 'ADMIN', 'SUPER_ADMIN', 'MANAGER'] as const;

export const COPILOT_SETTINGS_REGISTRY: readonly CopilotSettingSpec[] = [
  // ── Branch Details & Rules ──────────────────────────────────────────────
  {
    key: 'branch.name',
    title: 'Branch name',
    group: 'Branch',
    description: 'Display name of a specific branch or location.',
    synonyms: ['location name', 'clinic name', 'store name', 'branch title'],
    scope: 'location',
    storagePath: 'name',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/branch?tab=details',
    invalidateQueryKeys: ['locations', 'location'],
  },
  {
    key: 'branch.address',
    title: 'Branch street address',
    group: 'Branch',
    description: 'Street address shown on booking pages and confirmations.',
    synonyms: ['location address', 'street', 'directions'],
    scope: 'location',
    storagePath: 'address',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/branch?tab=details',
    invalidateQueryKeys: ['locations', 'location'],
  },
  {
    key: 'branch.city',
    title: 'Branch city',
    group: 'Branch',
    description: 'City name for this branch.',
    synonyms: ['town', 'location city'],
    scope: 'location',
    storagePath: 'city',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/branch?tab=details',
    invalidateQueryKeys: ['locations', 'location'],
  },
  {
    key: 'branch.timezone',
    title: 'Branch timezone',
    group: 'Branch',
    description: 'IANA timezone used for opening hours, reminders, and quiet hours.',
    synonyms: ['tz', 'time zone', 'clock', 'ist', 'gmt', 'utc'],
    scope: 'location',
    storagePath: 'timezone',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/branch?tab=details',
    invalidateQueryKeys: ['locations', 'location'],
  },
  {
    key: 'branch.totalFloors',
    title: 'Branch floor count',
    group: 'Branch',
    description: 'Number of floors in this branch building (1-200).',
    synonyms: ['floors', 'levels', 'storeys'],
    scope: 'location',
    storagePath: 'totalFloors',
    valueType: 'number',
    min: 1,
    max: 200,
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/branch?tab=details',
    invalidateQueryKeys: ['locations', 'location'],
  },
  {
    key: 'branch.checkinRadiusMeters',
    title: 'Check-in distance (meters)',
    group: 'Branch',
    description: 'How close customers must be to check in from their phone (meters).',
    synonyms: ['geofence', 'gps radius', 'distance', 'check-in radius'],
    scope: 'location',
    storagePath: 'checkinRadiusMeters',
    valueType: 'number',
    min: 0,
    max: 50000,
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: MANAGER_UP,
    uiHref: '/dashboard/settings/branch?tab=checkin',
    invalidateQueryKeys: ['locations', 'location'],
    note: 'Applies when tenant-wide experience.enforceCheckinRadius is enabled.',
  },
  {
    key: 'branch.commWebPush',
    title: 'Branch browser alerts channel',
    group: 'Branch',
    description: 'Allow browser push notifications for this branch.',
    synonyms: ['push', 'browser notifications', 'web push'],
    scope: 'location',
    storagePath: 'communicationConfig.channels.webPush',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/branch?tab=messages',
    invalidateQueryKeys: ['locations', 'location'],
  },
  {
    key: 'branch.commEmail',
    title: 'Branch email channel',
    group: 'Branch',
    description: 'Allow email notifications for this branch.',
    synonyms: ['branch email', 'email alerts'],
    scope: 'location',
    storagePath: 'communicationConfig.channels.email',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/branch?tab=messages',
    invalidateQueryKeys: ['locations', 'location'],
  },
  {
    key: 'branch.commWhatsApp',
    title: 'Branch WhatsApp channel',
    group: 'Branch',
    description: 'Allow WhatsApp notifications for this branch.',
    synonyms: ['branch whatsapp', 'whatsapp alerts'],
    scope: 'location',
    storagePath: 'communicationConfig.channels.whatsapp',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/branch?tab=messages',
    invalidateQueryKeys: ['locations', 'location'],
  },
  {
    key: 'branch.quietHours.enabled',
    title: 'Branch quiet hours enabled',
    group: 'Branch',
    description: 'Hold non-urgent reminders overnight for this branch.',
    synonyms: ['quiet hours', 'night mode', 'stop texting at night', 'do not disturb', 'dnd'],
    scope: 'location',
    storagePath: 'communicationConfig.quietHours.enabled',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/branch?tab=messages',
    invalidateQueryKeys: ['locations', 'location'],
    note: 'Overrides workspace quiet hours for this branch.',
  },
  {
    key: 'branch.quietHours.start',
    title: 'Branch quiet hours start time',
    group: 'Branch',
    description: 'Local start time (HH:MM 24h) when quiet hours begin.',
    synonyms: ['quiet start', 'night start', 'stop messages after'],
    scope: 'location',
    storagePath: 'communicationConfig.quietHours.startLocalTime',
    valueType: 'time',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/branch?tab=messages',
    invalidateQueryKeys: ['locations', 'location'],
  },
  {
    key: 'branch.quietHours.end',
    title: 'Branch quiet hours end time',
    group: 'Branch',
    description: 'Local end time (HH:MM 24h) when quiet hours end.',
    synonyms: ['quiet end', 'morning resume', 'resume messages at'],
    scope: 'location',
    storagePath: 'communicationConfig.quietHours.endLocalTime',
    valueType: 'time',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/branch?tab=messages',
    invalidateQueryKeys: ['locations', 'location'],
  },
  {
    key: 'branch.quietHours.allowUrgent',
    title: 'Allow turn alerts during quiet hours',
    group: 'Branch',
    description: 'Still send "It is your turn" alerts during branch quiet hours.',
    synonyms: ['urgent quiet hours', 'your turn overnight'],
    scope: 'location',
    storagePath: 'communicationConfig.quietHours.allowUrgentTurnCallsDuringQuietHours',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/branch?tab=messages',
    invalidateQueryKeys: ['locations', 'location'],
  },
  {
    key: 'branch.senderName',
    title: 'Branch email sender name',
    group: 'Branch',
    description: 'Optional sender name shown instead of workspace name on this branch’s emails.',
    synonyms: ['from name', 'branch sender'],
    scope: 'location',
    storagePath: 'communicationConfig.senderName',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/branch?tab=messages',
    invalidateQueryKeys: ['locations', 'location'],
  },
  {
    key: 'branch.smartRules.autoQueue',
    title: 'Auto-queue bookings 15m before start',
    group: 'Branch',
    description: 'Automatically move booked appointments into the waiting line 15 minutes early.',
    synonyms: ['auto check-in', 'auto queue', 'smart rules', 'early queue'],
    scope: 'location',
    storagePath: 'smartRules.autoQueueBeforeStart',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: MANAGER_UP,
    uiHref: '/dashboard/settings/branch?tab=rules',
    invalidateQueryKeys: ['locations', 'location'],
  },
  {
    key: 'branch.smartRules.stopWalkIns',
    title: 'Stop walk-ins when wait passes closing',
    group: 'Branch',
    description: 'Automatically pause walk-in intake once estimated wait runs past closing time.',
    synonyms: ['walk-in cutoff', 'closing cutoff', 'stop walkins'],
    scope: 'location',
    storagePath: 'smartRules.stopWalkInsPastClosing',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: MANAGER_UP,
    uiHref: '/dashboard/settings/branch?tab=rules',
    invalidateQueryKeys: ['locations', 'location'],
  },
  {
    key: 'branch.smartRules.completeOnCallNext',
    title: 'Auto-complete current customer on Call Next',
    group: 'Branch',
    description: 'Automatically complete the active customer when staff call the next ticket.',
    synonyms: ['call next', 'auto complete', 'one click advance'],
    scope: 'location',
    storagePath: 'smartRules.completeOnCallNext',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: MANAGER_UP,
    uiHref: '/dashboard/settings/branch?tab=rules',
    invalidateQueryKeys: ['locations', 'location'],
  },
  {
    key: 'branch.googlePlaceId',
    title: 'Branch Google Place ID',
    group: 'Google Business',
    description: 'Google Place ID used to generate direct Google review links for this branch.',
    synonyms: ['google review link', 'place id', 'gbp place'],
    scope: 'location',
    storagePath: 'googlePlaceId',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=google',
    invalidateQueryKeys: ['locations', 'location'],
  },

  // ── Workspace & Identity ────────────────────────────────────────────────
  {
    key: 'workspace.name',
    title: 'Workspace name',
    group: 'Workspace',
    description: 'Public business name shown across customer booking pages, tickets, and emails.',
    synonyms: ['business name', 'company name', 'org name', 'tenant name'],
    scope: 'tenant',
    storagePath: 'name',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/workspace?tab=identity',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'workspace.selfServeModeEnabled',
    title: 'Self-serve mode (no receptionist)',
    group: 'Workspace',
    description: 'Let walk-in customers check themselves in via QR poster and phone.',
    synonyms: ['self check-in', 'self serve', 'kiosk mode', 'no receptionist'],
    scope: 'tenant',
    storagePath: 'selfServeModeEnabled',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/workspace?tab=identity',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'workspace.selfServeOtpEnabled',
    title: 'Require WhatsApp OTP for self-serve check-in',
    group: 'Workspace',
    description: 'Verify customer phone numbers via OTP before issuing self-serve tickets.',
    synonyms: ['otp check-in', 'whatsapp otp', 'verify phone', 'spam protection'],
    scope: 'tenant',
    storagePath: 'selfServeOtpEnabled',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/workspace?tab=identity',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'workspace.showSupportInfo',
    title: 'Show support contact to customers',
    group: 'Workspace',
    description: 'Display support email and phone in booking and ticket page footers.',
    synonyms: ['support footer', 'help contact'],
    scope: 'tenant',
    storagePath: 'showSupportInfo',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/workspace?tab=identity',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'workspace.supportEmail',
    title: 'Customer support email',
    group: 'Workspace',
    description: 'Public email address shown to customers on booking and ticket screens.',
    synonyms: ['help email', 'contact email'],
    scope: 'tenant',
    storagePath: 'supportEmail',
    valueType: 'email',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/workspace?tab=identity',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'workspace.supportPhone',
    title: 'Customer support phone',
    group: 'Workspace',
    description: 'Public phone number shown to customers on booking and ticket screens.',
    synonyms: ['help phone', 'contact number', 'reception number'],
    scope: 'tenant',
    storagePath: 'supportPhone',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/workspace?tab=identity',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'workspace.appointmentApprovalMode',
    title: 'Appointment approval mode',
    group: 'Workspace',
    description: 'AUTO confirms bookings immediately; MANUAL requires staff approval.',
    synonyms: ['manual approval', 'auto confirm bookings', 'approval mode'],
    scope: 'tenant',
    storagePath: 'appointmentApprovalMode',
    valueType: 'enum',
    enumValues: ['AUTO', 'MANUAL'],
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/workspace?tab=identity',
    invalidateQueryKeys: ['tenant'],
  },

  // ── Customer Experience, Branding & TV Privacy ──────────────────────────
  {
    key: 'experience.branding.enabled',
    title: 'Custom branding enabled',
    group: 'Customer Experience',
    description: 'Apply your own brand colors and logo on customer-facing pages.',
    synonyms: ['white label', 'brand theme', 'custom logo'],
    scope: 'tenant',
    storagePath: 'customerExperience.branding.enabled',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/workspace?tab=customer',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'experience.branding.primaryColor',
    title: 'Brand primary color',
    group: 'Customer Experience',
    description: 'Hex color (e.g. #1571FF) for customer booking buttons and highlights.',
    synonyms: ['brand color', 'theme color', 'accent hex'],
    scope: 'tenant',
    storagePath: 'customerExperience.branding.primaryColor',
    valueType: 'color',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/workspace?tab=customer',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'experience.portal.welcomeTitle',
    title: 'Booking portal welcome title',
    group: 'Customer Experience',
    description: 'Main headline shown at the top of your customer booking portal.',
    synonyms: ['portal title', 'welcome heading', 'booking heading'],
    scope: 'tenant',
    storagePath: 'customerExperience.portal.welcomeTitle',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/workspace?tab=customer',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'experience.portal.welcomeMessage',
    title: 'Booking portal welcome message',
    group: 'Customer Experience',
    description: 'Short intro message displayed on your customer booking page.',
    synonyms: ['portal intro', 'greeting', 'welcome copy'],
    scope: 'tenant',
    storagePath: 'customerExperience.portal.welcomeMessage',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/workspace?tab=customer',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'experience.pwa.enabled',
    title: 'Customer PWA & live alerts',
    group: 'Customer Experience',
    description: 'Let customers install the live ticket screen and enable browser alerts.',
    synonyms: ['pwa', 'install prompt', 'web app'],
    scope: 'tenant',
    storagePath: 'customerExperience.pwa.enabled',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/workspace?tab=customer',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'experience.enforceCheckinRadius',
    title: 'Enforce GPS check-in distance',
    group: 'Customer Experience',
    description: 'Require customers to be inside the branch check-in radius to self check-in.',
    synonyms: ['enforce gps', 'geofence on', 'location check'],
    scope: 'tenant',
    storagePath: 'customerExperience.geolocation.enforceCheckinRadius',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/workspace?tab=customer',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'experience.otp.requiredOnBooking',
    title: 'Require OTP on online bookings',
    group: 'Customer Experience',
    description: 'Verify phone or email with a one-time code before confirming online bookings.',
    synonyms: ['booking otp', 'verify booking', 'prevent fake bookings'],
    scope: 'tenant',
    storagePath: 'customerExperience.otp.requiredOnBooking',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/workspace?tab=customer',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'experience.tvPrivacyMode',
    title: 'Waiting room TV privacy mode',
    group: 'Customer Experience',
    description: 'Control what shows on lobby TVs: FULL_NAME, MASKED_NAME, or TICKET_ONLY.',
    synonyms: ['hide names on tv', 'hide names', 'patient privacy', 'ticket only', 'tv privacy', 'hipaa'],
    scope: 'tenant',
    storagePath: 'customerExperience.tvPrivacyMode',
    valueType: 'enum',
    enumValues: ['FULL_NAME', 'MASKED_NAME', 'TICKET_ONLY'],
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/workspace?tab=customer',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'experience.feedback.enabled',
    title: 'Post-visit feedback survey',
    group: 'Customer Experience',
    description: 'Automatically collect a post-visit rating and feedback survey.',
    synonyms: ['survey', 'rating prompt', 'customer feedback'],
    scope: 'tenant',
    storagePath: 'customerExperience.feedback.enabled',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/workspace?tab=customer&subtab=feedback',
    invalidateQueryKeys: ['tenant'],
  },

  // ── AI Announcements & Lobby TV ─────────────────────────────────────────
  {
    key: 'tv.tts.enabled',
    title: 'AI TV voice announcements enabled',
    group: 'TV & Announcements',
    description: 'Speak ticket callouts aloud on lobby TV screens.',
    synonyms: ['tv voice', 'audio callouts', 'quiet tv', 'mute tv', 'tts', 'speak names'],
    scope: 'tenant',
    storagePath: 'communicationConfig.ttsAnnouncements.enabled',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=announcements',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'tv.tts.tone',
    title: 'TV voice tone',
    group: 'TV & Announcements',
    description: 'Voice style for AI TV announcements: friendly, calm, professional, or upbeat.',
    synonyms: ['voice emotion', 'voice style', 'calm voice'],
    scope: 'tenant',
    storagePath: 'communicationConfig.ttsAnnouncements.tone',
    valueType: 'enum',
    enumValues: ['friendly', 'calm', 'professional', 'upbeat'],
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=announcements',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'tv.tts.bilingualEnabled',
    title: 'Bilingual TV announcements',
    group: 'TV & Announcements',
    description: 'Announce each ticket callout in two languages.',
    synonyms: ['two languages', 'bilingual', 'hindi english'],
    scope: 'tenant',
    storagePath: 'communicationConfig.ttsAnnouncements.bilingualEnabled',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=announcements',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'tv.display.theme',
    title: 'Lobby TV screen theme',
    group: 'TV & Announcements',
    description: 'Visual theme for waiting room TVs: obsidian, midnight, or daylight.',
    synonyms: ['tv theme', 'dark tv', 'light tv', 'screen color'],
    scope: 'tenant',
    storagePath: 'communicationConfig.tvDisplay.theme',
    valueType: 'enum',
    enumValues: ['obsidian', 'midnight', 'daylight'],
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=announcements',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'tv.display.tickerNotice',
    title: 'Lobby TV bottom ticker notice',
    group: 'TV & Announcements',
    description: 'Scrolling notice text shown along the bottom of lobby TV displays.',
    synonyms: ['ticker', 'tv banner', 'lobby announcement', 'scrolling message'],
    scope: 'tenant',
    storagePath: 'communicationConfig.tvDisplay.tickerNotice',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: MANAGER_UP,
    uiHref: '/dashboard/settings/integrations?tab=announcements',
    invalidateQueryKeys: ['tenant'],
  },

  // ── Messaging Guardrails & Quiet Hours ──────────────────────────────────
  {
    key: 'comms.skipWhatsAppIfTabActive',
    title: 'Skip WhatsApp when customer tab is open',
    group: 'Messaging',
    description: 'Avoid sending paid WhatsApp messages when the customer already has their live ticket open.',
    synonyms: ['cost saver', 'waterfall', 'save whatsapp money', 'active tab'],
    scope: 'tenant',
    storagePath: 'communicationConfig.waterfallRules.skipWhatsAppIfTabActive',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=matrix',
    invalidateQueryKeys: ['communication', 'tenant'],
  },
  {
    key: 'comms.onlyUrgentWhatsApp',
    title: 'Only send urgent "Your Turn" WhatsApp alerts',
    group: 'Messaging',
    description: 'Restrict WhatsApp messages to urgent turn-call notifications.',
    synonyms: ['urgent whatsapp', 'limit whatsapp'],
    scope: 'tenant',
    storagePath: 'communicationConfig.waterfallRules.onlyUrgentWhatsApp',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=matrix',
    invalidateQueryKeys: ['communication', 'tenant'],
  },
  {
    key: 'comms.maxWhatsAppPerVisit',
    title: 'Max WhatsApp messages per visit',
    group: 'Messaging',
    description: 'Cap how many WhatsApp messages a single visit can send (0-5).',
    synonyms: ['whatsapp cap', 'max messages'],
    scope: 'tenant',
    storagePath: 'communicationConfig.waterfallRules.maxWhatsAppPerVisit',
    valueType: 'number',
    min: 0,
    max: 5,
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=matrix',
    invalidateQueryKeys: ['communication', 'tenant'],
  },
  {
    key: 'comms.dailySpendCapUsd',
    title: 'Daily WhatsApp spend cap (USD)',
    group: 'Messaging',
    description: 'Hard daily spend cap on metered WhatsApp notifications ($1-$100).',
    synonyms: ['daily cap', 'spend limit', 'budget'],
    scope: 'tenant',
    storagePath: 'communicationConfig.waterfallRules.dailySpendCapUsd',
    valueType: 'number',
    min: 1,
    max: 100,
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=matrix',
    invalidateQueryKeys: ['communication', 'tenant'],
  },
  {
    key: 'comms.quietHours.enabled',
    title: 'Workspace quiet hours enabled',
    group: 'Messaging',
    description: 'Hold non-urgent automated messages overnight across all branches unless overridden.',
    synonyms: ['workspace quiet hours', 'global quiet hours', 'stop messages at night'],
    scope: 'tenant',
    storagePath: 'communicationConfig.quietHours.enabled',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=matrix',
    invalidateQueryKeys: ['communication', 'tenant'],
  },
  {
    key: 'comms.quietHours.start',
    title: 'Workspace quiet hours start',
    group: 'Messaging',
    description: 'Start time (HH:MM 24h) for workspace-wide quiet hours.',
    synonyms: ['quiet start global'],
    scope: 'tenant',
    storagePath: 'communicationConfig.quietHours.startLocalTime',
    valueType: 'time',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=matrix',
    invalidateQueryKeys: ['communication', 'tenant'],
  },
  {
    key: 'comms.quietHours.end',
    title: 'Workspace quiet hours end',
    group: 'Messaging',
    description: 'End time (HH:MM 24h) for workspace-wide quiet hours.',
    synonyms: ['quiet end global'],
    scope: 'tenant',
    storagePath: 'communicationConfig.quietHours.endLocalTime',
    valueType: 'time',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=matrix',
    invalidateQueryKeys: ['communication', 'tenant'],
  },

  // ── WhatsApp Chatbot ────────────────────────────────────────────────────
  {
    key: 'chatbot.enabled',
    title: 'WhatsApp chatbot enabled',
    group: 'WhatsApp Chatbot',
    description: 'Turn automated WhatsApp replies and guided booking on or off.',
    synonyms: ['bot', 'auto reply', 'whatsapp assistant', 'ai bot'],
    scope: 'tenant',
    storagePath: 'chatbotEnabled',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=whatsapp',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'chatbot.botName',
    title: 'Chatbot display name',
    group: 'WhatsApp Chatbot',
    description: 'Friendly persona name the WhatsApp assistant introduces itself with.',
    synonyms: ['assistant name', 'bot persona'],
    scope: 'tenant',
    storagePath: 'chatbotConfig.botName',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=whatsapp',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'chatbot.welcomeMessage',
    title: 'Chatbot welcome message',
    group: 'WhatsApp Chatbot',
    description: 'First greeting sent when a customer messages on WhatsApp.',
    synonyms: ['bot greeting', 'first message', 'whatsapp welcome'],
    scope: 'tenant',
    storagePath: 'chatbotConfig.welcomeMessage',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=whatsapp',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'chatbot.booking.flowMode',
    title: 'Chatbot booking flow mode',
    group: 'WhatsApp Chatbot',
    description: 'Allowed modes on WhatsApp: BOTH, WALKIN_ONLY, or APPOINTMENT_ONLY.',
    synonyms: ['bot walk-in', 'bot bookings only', 'whatsapp booking mode'],
    scope: 'tenant',
    storagePath: 'chatbotConfig.booking.flowMode',
    valueType: 'enum',
    enumValues: ['BOTH', 'WALKIN_ONLY', 'APPOINTMENT_ONLY'],
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=whatsapp',
    invalidateQueryKeys: ['tenant'],
  },

  // ── Google Business & Reviews ───────────────────────────────────────────
  {
    key: 'google.enableSmartReviews',
    title: 'Post-Visit CSAT & Recovery',
    group: 'Google Business',
    description: 'Ask every customer for a rating and a Google review after their visit, and alert a manager privately on a long wait or a low score.',
    synonyms: ['google reviews', 'csat', 'review request', 'recovery alert', 'review shield'],
    scope: 'tenant',
    storagePath: 'enableSmartReviews',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=google',
    invalidateQueryKeys: ['tenant'],
  },
  {
    key: 'google.reviewWaitThresholdMins',
    title: 'Long-wait alert threshold (mins)',
    group: 'Google Business',
    description: 'Alert a manager privately when a customer waited longer than this many minutes (5-60). Review requests still go to every customer.',
    synonyms: ['review threshold', 'long wait alert', 'wait alert', 'recovery threshold'],
    scope: 'tenant',
    storagePath: 'reviewWaitThresholdMins',
    valueType: 'number',
    min: 5,
    max: 60,
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=google',
    invalidateQueryKeys: ['tenant'],
  },

  // ── Email Channel ───────────────────────────────────────────────────────
  {
    key: 'email.displayName',
    title: 'Email sender display name',
    group: 'Email',
    description: 'From-name displayed in customer inboxes.',
    synonyms: ['email from name', 'sender name'],
    scope: 'emailSettings',
    storagePath: 'displayName',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=email',
    invalidateQueryKeys: ['email-settings', 'tenant'],
  },
  {
    key: 'email.replyToEmail',
    title: 'Email reply-to address',
    group: 'Email',
    description: 'Address that receives customer replies to automated emails.',
    synonyms: ['reply to', 'response email'],
    scope: 'emailSettings',
    storagePath: 'replyToEmail',
    valueType: 'email',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=email',
    invalidateQueryKeys: ['email-settings', 'tenant'],
  },
  {
    key: 'email.isEmailPaused',
    title: 'Pause outgoing emails',
    group: 'Email',
    description: 'Temporarily pause all outgoing transactional emails.',
    synonyms: ['stop emails', 'pause email'],
    scope: 'emailSettings',
    storagePath: 'isEmailPaused',
    valueType: 'boolean',
    safetyTier: 'HIGH_RISK_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=email',
    invalidateQueryKeys: ['email-settings', 'tenant'],
  },
  {
    key: 'email.footerAddress',
    title: 'Email footer business address',
    group: 'Email',
    description: 'Physical address appended to customer email footers.',
    synonyms: ['email address footer', 'company footer'],
    scope: 'emailSettings',
    storagePath: 'footerAddress',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=email',
    invalidateQueryKeys: ['email-settings', 'tenant'],
  },

  // ── Tax & Invoice Numbering ─────────────────────────────────────────────
  {
    key: 'tax.country',
    title: 'Tax country / regime',
    group: 'Payments & Tax',
    description: 'Country code controlling tax rules (e.g. IN, ZA, US, GB, OTHER).',
    synonyms: ['tax country', 'gst regime', 'vat country'],
    scope: 'tenant',
    storagePath: 'taxConfig.country',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/payments',
    invalidateQueryKeys: ['tenant', 'tax'],
  },
  {
    key: 'tax.legalName',
    title: 'Business legal name (invoices)',
    group: 'Payments & Tax',
    description: 'Registered legal entity name printed on customer invoices.',
    synonyms: ['legal name', 'registered company name', 'invoice name'],
    scope: 'tenant',
    storagePath: 'taxConfig.legalName',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/payments',
    invalidateQueryKeys: ['tenant', 'tax'],
  },
  {
    key: 'tax.taxId',
    title: 'Tax registration / GST / VAT number',
    group: 'Payments & Tax',
    description: 'GSTIN, VAT number, or EIN printed on customer invoices.',
    synonyms: ['gst', 'gstin', 'vat number', 'ein', 'tax id'],
    scope: 'tenant',
    storagePath: 'taxConfig.taxId',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/payments',
    invalidateQueryKeys: ['tenant', 'tax'],
  },
  {
    key: 'tax.defaultTaxRate',
    title: 'Default tax rate (%)',
    group: 'Payments & Tax',
    description: 'Percentage tax applied to customer invoices (0-100).',
    synonyms: ['gst rate', 'vat rate', 'sales tax', 'tax percent'],
    scope: 'tenant',
    storagePath: 'taxConfig.defaultTaxRate',
    valueType: 'number',
    min: 0,
    max: 100,
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/payments',
    invalidateQueryKeys: ['tenant', 'tax'],
  },
  {
    key: 'tax.pricesInclusive',
    title: 'Prices include tax',
    group: 'Payments & Tax',
    description: 'When enabled, listed service prices already include GST/VAT.',
    synonyms: ['tax inclusive', 'vat included', 'gst included'],
    scope: 'tenant',
    storagePath: 'taxConfig.pricesInclusive',
    valueType: 'boolean',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/payments',
    invalidateQueryKeys: ['tenant', 'tax'],
  },
  {
    key: 'tax.invoicePrefix',
    title: 'Invoice number prefix',
    group: 'Payments & Tax',
    description: 'Prefix shown on customer invoices (e.g. INV, CLINIC).',
    synonyms: ['invoice prefix', 'receipt prefix', 'bill numbering'],
    scope: 'tenant',
    storagePath: 'invoicePrefix',
    valueType: 'string',
    safetyTier: 'DRAFT_CONFIRM',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/payments',
    invalidateQueryKeys: ['tenant', 'tax'],
  },

  // ── UI-Only Secret / High-Sensitivity Guardrail Entries ─────────────────
  {
    key: 'secrets.whatsappMetaToken',
    title: 'WhatsApp Meta API token & credentials',
    group: 'Messaging',
    description: 'Configure securely in the WhatsApp setup form (Copilot cannot view or store tokens).',
    synonyms: ['meta token', 'waba id', 'phone number id', 'whatsapp api key'],
    scope: 'tenant',
    storagePath: '',
    valueType: 'string',
    safetyTier: 'UI_ONLY_SECRET',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=whatsapp',
    invalidateQueryKeys: [],
  },
  {
    key: 'secrets.smtpCredentials',
    title: 'SMTP password & email server credentials',
    group: 'Email',
    description: 'Enter SMTP host/password directly in Email settings (never shared with AI).',
    synonyms: ['smtp password', 'smtp host', 'email password', 'app password'],
    scope: 'emailSettings',
    storagePath: '',
    valueType: 'string',
    safetyTier: 'UI_ONLY_SECRET',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/integrations?tab=email',
    invalidateQueryKeys: [],
  },
  {
    key: 'secrets.paymentGatewayAccounts',
    title: 'Stripe Connect / Paystack bank payout accounts',
    group: 'Payments & Tax',
    description: 'Connect bank accounts and payment gateways directly in Customer Payments & Tax.',
    synonyms: ['stripe connect', 'paystack bank', 'payout account', 'iban', 'bank number'],
    scope: 'tenant',
    storagePath: '',
    valueType: 'string',
    safetyTier: 'UI_ONLY_SECRET',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/payments',
    invalidateQueryKeys: [],
  },
  {
    key: 'secrets.ssoClientSecret',
    title: 'SSO client secret & SAML signing certificate',
    group: 'Security & SSO',
    description: 'Manage OIDC secrets and SAML X.509 certificates directly in Single sign-on.',
    synonyms: ['sso secret', 'saml cert', 'okta', 'entra', 'oidc secret'],
    scope: 'tenant',
    storagePath: '',
    valueType: 'string',
    safetyTier: 'UI_ONLY_SECRET',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/sso',
    invalidateQueryKeys: [],
  },
  {
    key: 'secrets.apiKeys',
    title: 'Developer API keys',
    group: 'Developer',
    description: 'Create or revoke API keys directly in Developer settings (secrets are never exposed to AI).',
    synonyms: ['api key', 'secret key', 'access token', 'revoke key'],
    scope: 'tenant',
    storagePath: '',
    valueType: 'string',
    safetyTier: 'UI_ONLY_SECRET',
    requiredRoles: ADMIN_ROLES,
    uiHref: '/dashboard/settings/developer',
    invalidateQueryKeys: [],
  },
];

export const COPILOT_SETTINGS_MAP = new Map<string, CopilotSettingSpec>(
  COPILOT_SETTINGS_REGISTRY.map((s) => [s.key, s]),
);

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'to', 'of', 'for', 'and', 'or', 'in', 'on', 'at', 'my',
  'our', 'me', 'we', 'is', 'are', 'can', 'how', 'set', 'turn', 'make', 'change',
  'update', 'edit', 'enable', 'disable', 'off', 'up', 'with', 'from', 'that',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

/** Semantic keyword + synonym scorer across the Settings Knowledge Base. */
export function searchSettingsRegistry(
  query: string,
  opts?: { scope?: CopilotSettingScope; limit?: number; role?: string },
): CopilotSettingSpec[] {
  const limit = Math.max(1, Math.min(opts?.limit ?? 10, 25));
  const tokens = tokenize(query);
  const qLower = query.toLowerCase().trim();

  const pool = COPILOT_SETTINGS_REGISTRY.filter((s) => {
    if (opts?.scope && s.scope !== opts.scope) return false;
    if (opts?.role && !s.requiredRoles.includes(opts.role as never)) return false;
    return true;
  });

  if (tokens.length === 0) {
    return pool.slice(0, limit);
  }

  const scored = pool.map((spec) => {
    const keyL = spec.key.toLowerCase();
    const titleL = spec.title.toLowerCase();
    const groupL = spec.group.toLowerCase();
    const descL = spec.description.toLowerCase();
    const synL = spec.synonyms.join(' ').toLowerCase();
    let score = 0;

    if (keyL === qLower) score += 20;
    else if (keyL.includes(qLower)) score += 8;
    if (titleL.includes(qLower)) score += 10;
    if (synL.includes(qLower)) score += 8;
    for (const syn of spec.synonyms) {
      const sL = syn.toLowerCase();
      if (sL.length >= 4 && qLower.includes(sL)) score += 9;
    }

    for (const tok of tokens) {
      if (titleL.includes(tok)) score += 4;
      if (keyL.includes(tok)) score += 3;
      if (synL.includes(tok)) score += 3.5;
      if (groupL.includes(tok)) score += 1.5;
      if (descL.includes(tok)) score += 1;
    }

    return { spec, score };
  });

  return scored
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.spec);
}

/** Validate & normalize a proposed setting value against its registry spec. */
export function validateSettingValue(
  spec: CopilotSettingSpec,
  raw: unknown,
): { ok: true; value: unknown } | { ok: false; error: string } {
  if (spec.safetyTier === 'UI_ONLY_SECRET') {
    return {
      ok: false,
      error: `${spec.title} must be configured directly in ${spec.uiHref} and cannot be edited via chat.`,
    };
  }

  switch (spec.valueType) {
    case 'boolean': {
      if (typeof raw === 'boolean') return { ok: true, value: raw };
      if (raw === 'true') return { ok: true, value: true };
      if (raw === 'false') return { ok: true, value: false };
      return { ok: false, error: `${spec.title} must be true or false.` };
    }
    case 'number': {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isFinite(n)) return { ok: false, error: `${spec.title} must be a valid number.` };
      if (spec.min !== undefined && n < spec.min) {
        return { ok: false, error: `${spec.title} must be at least ${spec.min}.` };
      }
      if (spec.max !== undefined && n > spec.max) {
        return { ok: false, error: `${spec.title} must be at most ${spec.max}.` };
      }
      return { ok: true, value: n };
    }
    case 'enum': {
      const s = String(raw ?? '').trim();
      if (!spec.enumValues?.includes(s)) {
        return {
          ok: false,
          error: `${spec.title} must be one of: ${spec.enumValues?.join(', ')}.`,
        };
      }
      return { ok: true, value: s };
    }
    case 'time': {
      const s = String(raw ?? '').trim();
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) {
        return { ok: false, error: `${spec.title} must use 24-hour HH:MM format (e.g. 21:00).` };
      }
      return { ok: true, value: s };
    }
    case 'color': {
      const s = String(raw ?? '').trim();
      if (!/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(s)) {
        return { ok: false, error: `${spec.title} must be a hex color like #1571FF.` };
      }
      return { ok: true, value: s.toUpperCase() };
    }
    case 'email': {
      const s = String(raw ?? '').trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) {
        return { ok: false, error: `${spec.title} must be a valid email address.` };
      }
      return { ok: true, value: s };
    }
    case 'url': {
      const s = String(raw ?? '').trim();
      try {
        const u = new URL(s);
        if (u.protocol !== 'http:' && u.protocol !== 'https:') {
          return { ok: false, error: `${spec.title} must start with http:// or https://.` };
        }
        return { ok: true, value: s };
      } catch {
        return { ok: false, error: `${spec.title} must be a valid URL.` };
      }
    }
    case 'string':
    default: {
      const s = String(raw ?? '').trim();
      if (s.length > 500) {
        return { ok: false, error: `${spec.title} must be 500 characters or fewer.` };
      }
      return { ok: true, value: s };
    }
  }
}

/** Read a dot-path from a nested object safely. */
export function getAtPath(obj: unknown, path: string): unknown {
  if (!obj || typeof obj !== 'object' || !path) return undefined;
  let cur: unknown = obj;
  for (const part of path.split('.')) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

/** Immutably set a dot-path on a shallow-cloned object. */
export function setAtPath(
  obj: Record<string, unknown> | null | undefined,
  path: string,
  value: unknown,
): Record<string, unknown> {
  const parts = path.split('.');
  const root: Record<string, unknown> = obj && typeof obj === 'object' ? { ...obj } : {};
  let cur: Record<string, unknown> = root;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    const next = cur[p];
    const cloned = next && typeof next === 'object' && !Array.isArray(next) ? { ...(next as Record<string, unknown>) } : {};
    cur[p] = cloned;
    cur = cloned;
  }
  cur[parts[parts.length - 1]] = value;
  return root;
}
