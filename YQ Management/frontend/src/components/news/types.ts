import type { NewsAudience, NewsBlock } from '@yq/shared';

export interface CampaignStats {
  waiting: number;
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  stopped: number;
  bounced: number;
  complained: number;
  notSent: number;
}

export interface CampaignRow {
  id: string;
  name: string;
  subject: string;
  status: string;
  statusReason: string | null;
  scheduledAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  recipients: number;
  createdAt: string;
  stats: CampaignStats | null;
}

export interface Campaign extends CampaignRow {
  preheader: string | null;
  blocks: NewsBlock[];
  audience: NewsAudience & { to?: string };
  problems: string[];
  tips: string[];
  notSent: { why: string | null; people: number }[];
}

export interface NewsOverview {
  settings: {
    collect: boolean;
    optInText: string | null;
    confirmFirst: boolean;
    maxPerWeek: number;
    status: string;
    statusReason: string | null;
  };
  allowance: { perMonth: number; used: number; left: number; trial: boolean; inPlan: boolean };
  record: { sent: number; bounced: number; complained: number };
  offerText: string;
  sender: { name: string; address: string | null; fromEmail: string | null; replyTo: string | null; shared: string };
  open: boolean;
  bookingLink: string;
  people: Record<string, number>;
}

export interface Person {
  id: string;
  email: string;
  name: string | null;
  status: string;
  source: string;
  consentText: string | null;
  consentAt: string | null;
}

type Tone = 'success' | 'neutral' | 'danger' | 'info' | 'warning';

export const CAMPAIGN_STATUS: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: 'Draft', tone: 'neutral' },
  REVIEW: { label: 'We are checking it', tone: 'warning' },
  SCHEDULED: { label: 'Planned', tone: 'info' },
  SENDING: { label: 'Going out', tone: 'info' },
  PAUSED: { label: 'On hold', tone: 'warning' },
  SENT: { label: 'Sent', tone: 'success' },
  CANCELLED: { label: 'Stopped', tone: 'neutral' },
  REJECTED: { label: 'Needs a change', tone: 'danger' },
};

export const PERSON_STATUS: Record<string, { label: string; tone: Tone }> = {
  SUBSCRIBED: { label: 'Gets your news', tone: 'success' },
  PENDING: { label: 'Has not confirmed yet', tone: 'info' },
  UNSUBSCRIBED: { label: 'Stopped', tone: 'neutral' },
  BOUNCED: { label: 'Address does not work', tone: 'warning' },
  COMPLAINED: { label: 'Marked as spam', tone: 'danger' },
};

export const PERSON_SOURCE: Record<string, string> = {
  BOOKING: 'Ticked the box when booking',
  KIOSK: 'Ticked the box at the kiosk',
  STATUS_PAGE: 'Ticked the box on the ticket page',
  TEAM: 'Added by your team',
  IMPORT: 'From a list',
  EMAIL_LINK: 'With the link in an email',
  AMAZON: 'Reported by the mail program',
};

export const EDITABLE = ['DRAFT', 'REJECTED'];

export const when = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

/** "12%" of the emails that went out, and nothing when there are none. */
export const share = (part: number, whole: number): string =>
  whole > 0 ? `${part && part / whole < 0.01 ? '<1' : Math.round((part / whole) * 100)}%` : '';
