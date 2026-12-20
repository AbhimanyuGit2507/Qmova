/**
 * Branch (Location) form state, shared by the create dialog and the Branch
 * settings page. Pure functions so the save payload can be unit-tested.
 */

export type DaySlot = { start: string; end: string };
export type WeeklyHours = Record<string, DaySlot[]>;

export interface LocationDraft {
  name: string;
  slug: string;
  address: string;
  city: string;
  latitude: string;
  longitude: string;
  checkinRadiusMeters: string;
  totalFloors: string;
  timezone: string;
  businessHours: WeeklyHours;
  exceptionDates: string[];
  commWebPush: boolean;
  commEmail: boolean;
  commWhatsApp: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  allowUrgentDuringQuiet: boolean;
  branchSenderName: string;
  /** Smart Rules (Location.smartRules); all off by default. */
  ruleAutoQueue: boolean;
  ruleStopWalkIns: boolean;
  ruleCompleteOnCallNext: boolean;
}

type LocationRecord = Record<string, unknown> & {
  communicationConfig?: Record<string, unknown> | null;
  smartRules?: Record<string, unknown> | null;
  businessHours?: Record<string, unknown> | null;
};

export const DEFAULT_HOURS: WeeklyHours = {
  monday: [{ start: '09:00', end: '17:00' }],
  tuesday: [{ start: '09:00', end: '17:00' }],
  wednesday: [{ start: '09:00', end: '17:00' }],
  thursday: [{ start: '09:00', end: '17:00' }],
  friday: [{ start: '09:00', end: '17:00' }],
  saturday: [],
  sunday: [],
};

function browserTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

const str = (v: unknown) => (v == null ? '' : String(v));
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' ? (v as Record<string, unknown>) : {};

/** Older rows store `{ start, end, closed }` per day instead of a slot list. */
function normaliseHours(raw: LocationRecord['businessHours']): WeeklyHours {
  if (!raw) return DEFAULT_HOURS;
  const hours: WeeklyHours = { ...DEFAULT_HOURS };
  for (const [day, val] of Object.entries(raw)) {
    const key = day.toLowerCase();
    if (Array.isArray(val)) hours[key] = val as DaySlot[];
    else if (val) {
      const v = val as { start: string; end: string; closed?: boolean };
      hours[key] = v.closed ? [] : [{ start: v.start, end: v.end }];
    }
  }
  return hours;
}

export function draftFromLocation(location?: LocationRecord | null, newTimezone?: string | null): LocationDraft {
  const comm = obj(location?.communicationConfig);
  const channels = obj(comm.channelsEnabled);
  const quiet = obj(comm.quietHours);
  const sender = obj(comm.customSender);
  const rules = obj(location?.smartRules);
  return {
    name: str(location?.name),
    slug: str(location?.slug),
    address: str(location?.address),
    city: str(location?.city),
    latitude: str(location?.latitude),
    longitude: str(location?.longitude),
    checkinRadiusMeters: str(location?.checkinRadiusMeters),
    totalFloors: location?.totalFloors ? String(location.totalFloors) : '',
    timezone: str(location?.timezone) || newTimezone || browserTimezone(),
    businessHours: normaliseHours(location?.businessHours),
    exceptionDates: Array.isArray(location?.exceptionDates) ? (location.exceptionDates as string[]) : [],
    commWebPush: channels.webPush !== false,
    commEmail: channels.email !== false,
    commWhatsApp: channels.whatsapp !== false,
    quietHoursEnabled: quiet.enabled === true,
    quietHoursStart: str(quiet.startLocalTime) || '20:00',
    quietHoursEnd: str(quiet.endLocalTime) || '07:30',
    allowUrgentDuringQuiet: quiet.allowUrgentTurnCallsDuringQuietHours !== false,
    branchSenderName: str(sender.emailFromName),
    ruleAutoQueue: rules.autoQueueBeforeStart === true,
    ruleStopWalkIns: rules.stopWalkInsPastClosing === true,
    ruleCompleteOnCallNext: rules.completeOnCallNext === true,
  };
}

const num = (v: string) => (v.trim() !== '' ? Number(v) : null);

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '');
}

/**
 * PATCH/POST body. `communicationConfig` is merged into what the branch
 * already stores, so keys this form does not show are kept.
 */
export function draftToPayload(draft: LocationDraft, existing?: LocationRecord | null) {
  const comm = obj(existing?.communicationConfig);
  return {
    name: draft.name.trim(),
    slug: draft.slug.trim() || slugify(draft.name) || undefined,
    address: draft.address,
    city: draft.city,
    latitude: num(draft.latitude),
    longitude: num(draft.longitude),
    checkinRadiusMeters: num(draft.checkinRadiusMeters),
    totalFloors: num(draft.totalFloors),
    timezone: draft.timezone || 'UTC',
    businessHours: draft.businessHours,
    exceptionDates: draft.exceptionDates,
    smartRules: {
      autoQueueBeforeStart: draft.ruleAutoQueue,
      stopWalkInsPastClosing: draft.ruleStopWalkIns,
      completeOnCallNext: draft.ruleCompleteOnCallNext,
    },
    communicationConfig: {
      ...comm,
      channelsEnabled: {
        liveSocket: true,
        sms: false,
        ...obj(comm.channelsEnabled),
        webPush: draft.commWebPush,
        email: draft.commEmail,
        whatsapp: draft.commWhatsApp,
      },
      quietHours:
        draft.quietHoursEnabled || Object.keys(obj(comm.quietHours)).length > 0
          ? {
              ...obj(comm.quietHours),
              enabled: draft.quietHoursEnabled,
              startLocalTime: draft.quietHoursStart,
              endLocalTime: draft.quietHoursEnd,
              allowUrgentTurnCallsDuringQuietHours: draft.allowUrgentDuringQuiet,
            }
          : undefined,
      customSender: {
        ...obj(comm.customSender),
        emailFromName: draft.branchSenderName.trim() || undefined,
      },
    },
  };
}
