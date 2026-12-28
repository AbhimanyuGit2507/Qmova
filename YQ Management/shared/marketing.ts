/** Email news from a business to its customers: the parts of an email, who gets it, and the limits. */

export type NewsBlock =
  | { type: 'heading'; text: string }
  | { type: 'text'; text: string }
  | { type: 'image'; url: string; alt: string }
  | { type: 'button'; text: string; url: string }
  | { type: 'divider' };

export const NEWS_LIMITS = {
  blocks: 30,
  subject: 150,
  preheader: 200,
  heading: 200,
  text: 5000,
  button: 60,
  alt: 200,
  url: 2000,
} as const;

/** Who gets a campaign. Nothing chosen: everyone who agreed. */
export interface NewsAudience {
  locationIds?: string[];
  serviceIds?: string[];
  /** Came in the last so many days. */
  seenWithinDays?: number;
  /** Not seen for at least so many days. */
  notSeenForDays?: number;
  /** Came at least so many times. */
  minVisits?: number;
  vipOnly?: boolean;
}

/** Words the sender fills in for each person. */
export const NEWS_WORDS = [
  { id: 'first_name', label: 'First name', sample: 'Thandi' },
  { id: 'business', label: 'Your business name', sample: '' },
] as const;

/** Fills in {{first_name}} and {{business}}. Without a name: "there". */
export function fillNewsWords(text: string, who: { name?: string | null; business: string }): string {
  const first = (who.name ?? '').trim().split(/\s+/)[0] || 'there';
  return text
    .replace(/\{\{\s*first_name\s*\}\}/gi, () => first)
    .replace(/\{\{\s*business\s*\}\}/gi, () => who.business);
}

/** The words next to the box customers tick. */
export const defaultOptInText = (business: string): string =>
  `Email me news and offers from ${business}. I can stop at any time.`;

const isWebLink = (url: string) => /^https?:\/\/[^\s"'<>]+\.[^\s"'<>]+$/i.test(url.trim());

export interface NewsDraft {
  subject: string;
  preheader?: string | null;
  blocks: NewsBlock[];
}

/** Text in our examples that only says what to write there. */
const EXAMPLE_TEXT = [
  'Write here what you offer, what it costs and until when.',
  'Write here what is new and who it is for.',
  'closed on ...',
  'again on ...',
];

/** What still has to be fixed before an email can go out, in plain words. */
export function newsProblems(draft: NewsDraft): string[] {
  const problems: string[] = [];
  const say = (p: string) => {
    if (!problems.includes(p)) problems.push(p);
  };
  if (!draft.subject.trim()) say('Write a subject.');
  if (draft.subject.length > NEWS_LIMITS.subject) say(`Make the subject shorter than ${NEWS_LIMITS.subject} letters.`);
  const words = draft.blocks.filter((b) => b.type === 'text' || b.type === 'heading') as { text: string }[];
  if (!words.some((b) => b.text.trim())) say('Write something in the email.');
  if (words.some((b) => EXAMPLE_TEXT.some((t) => b.text.includes(t)))) say('Write your own words where the example text is.');
  for (const b of draft.blocks) {
    if (b.type === 'button') {
      if (!b.text.trim()) say('A button has no words on it.');
      if (!isWebLink(b.url)) say('A button needs a full web address, starting with https://.');
    }
    if (b.type === 'image') {
      if (!isWebLink(b.url)) say('A picture is missing.');
      else if (!b.alt.trim()) say('Say in a few words what each picture shows, for people who cannot see it.');
    }
  }
  const all = [draft.subject, draft.preheader ?? '', ...draft.blocks.flatMap((b) => ('text' in b ? [b.text] : []))].join(' ');
  const unknown = [...all.matchAll(/\{\{\s*([^}]*?)\s*\}\}/g)]
    .map((m) => m[1])
    .filter((w) => !NEWS_WORDS.some((k) => k.id === w.toLowerCase()));
  if (unknown.length) say(`We cannot fill in {{${unknown[0]}}}. Use {{first_name}} or {{business}}.`);
  return problems;
}

/** Things that make people or their mail program distrust an email. They do not stop it. */
export function newsTips(draft: NewsDraft): string[] {
  const tips: string[] = [];
  const letters = draft.subject.replace(/[^a-z]/gi, '');
  if (draft.subject.length > 60) tips.push('Phones cut off subjects after about 40 letters. Put the main point first.');
  if (letters.length > 8 && letters === letters.toUpperCase()) tips.push('A subject in capitals looks like spam.');
  if (/!{2,}|\${2,}/.test(draft.subject)) tips.push('More than one ! in a subject looks like spam.');
  if (!draft.blocks.some((b) => b.type === 'button')) tips.push('Add a button, so people know what to do next.');
  const images = draft.blocks.filter((b) => b.type === 'image').length;
  const length = draft.blocks.reduce((n, b) => n + (b.type === 'text' ? b.text.length : 0), 0);
  if (images && length < 80) tips.push('An email that is mostly pictures often lands in spam. Add a few sentences.');
  return tips;
}

export interface NewsTemplate {
  id: string;
  label: string;
  hint: string;
  subject: string;
  preheader: string;
  blocks: NewsBlock[];
  audience?: NewsAudience;
}

/** Starting points. `link` is the business's own booking page. */
export const newsTemplates = (link: string): NewsTemplate[] => [
  {
    id: 'offer',
    label: 'Special offer',
    hint: 'A price or extra for a short time',
    subject: '{{first_name}}, something for you from {{business}}',
    preheader: 'Only for a short time.',
    blocks: [
      { type: 'heading', text: 'Our offer this week' },
      { type: 'text', text: 'Hi {{first_name}},\n\nWrite here what you offer, what it costs and until when.' },
      { type: 'button', text: 'Book your spot', url: link },
    ],
  },
  {
    id: 'miss-you',
    label: 'We miss you',
    hint: 'For people who have not come for a while',
    subject: 'It has been a while, {{first_name}}',
    preheader: 'We would like to see you again.',
    blocks: [
      { type: 'heading', text: 'We would like to see you again' },
      { type: 'text', text: 'Hi {{first_name}},\n\nIt has been some time since your last visit to {{business}}. Pick a time that suits you, there is no need to call.' },
      { type: 'button', text: 'Pick a time', url: link },
    ],
    audience: { notSeenForDays: 90 },
  },
  {
    id: 'new-service',
    label: 'Something new',
    hint: 'A new service, person or branch',
    subject: 'New at {{business}}',
    preheader: 'See what we have added.',
    blocks: [
      { type: 'heading', text: 'New at {{business}}' },
      { type: 'text', text: 'Hi {{first_name}},\n\nWrite here what is new and who it is for.' },
      { type: 'button', text: 'See it and book', url: link },
    ],
  },
  {
    id: 'hours',
    label: 'Holiday hours',
    hint: 'When you are open or closed',
    subject: 'Our opening hours over the holidays',
    preheader: 'So you do not stand before a closed door.',
    blocks: [
      { type: 'heading', text: 'Our holiday hours' },
      { type: 'text', text: 'Hi {{first_name}},\n\nWe are closed on ... and open again on ...\n\nBook early, the days before are busy.' },
      { type: 'button', text: 'Book a time', url: link },
    ],
  },
  {
    id: 'blank',
    label: 'Start empty',
    hint: 'Write everything yourself',
    subject: '',
    preheader: '',
    blocks: [{ type: 'text', text: '' }],
  },
];

/** Emails a month when a plan does not say. */
export const NEWS_PER_MONTH: Record<string, number> = {
  trial: 100,
  basic: 0,
  growth: 2000,
  plus: 10000,
  enterprise: 50000,
};
