/**
 * A whole set-up on one page: the services, what happens in each visit and what
 * customers read on their phone. Copilot writes one from the owner's own words,
 * a ready-made template gives one, and the owner changes it before anything is
 * created. Everything that comes in goes through `readSetupPlan`.
 */
import { FIND_BY, finderWords, type FindBy } from './finder-kinds';
import { WEEK_DAYS, clockMinutes, readWeek, type OpenBlock, type Week } from './opening-hours';

export const SETUP_LIMITS = {
  services: 10,
  stages: 10,
  questions: 8,
  options: 12,
  results: 6,
  items: 30,
  name: 60,
  text: 200,
  message: 2000,
} as const;

/** help: someone serves them. collect: they get something. wait: time passes. check: staff look or scan. */
export const STAGE_KINDS = ['help', 'collect', 'wait', 'check', 'form', 'order'] as const;
export type SetupStageKind = (typeof STAGE_KINDS)[number];
export const QUESTION_KINDS = ['text', 'choice', 'many', 'number', 'date'] as const;
export type SetupQuestionKind = (typeof QUESTION_KINDS)[number];

export interface SetupQuestion {
  ask: string;
  kind: SetupQuestionKind;
  options: string[];
  must: boolean;
}

export interface SetupItem {
  name: string;
  /** In whole money, 45.5. Null: no price shown. */
  price: number | null;
}

export interface SetupResult {
  name: string;
  /** Name of the step that comes after this result, 'end', or '' for simply the next one. */
  to: string;
}

export interface SetupStage {
  name: string;
  kind: SetupStageKind;
  /** What the customer reads on their phone. */
  customer: string;
  /** What the team reads. */
  staff: string;
  /** Job title of who does this, 'Nurse'. */
  who: string;
  /** Room, desk or place. */
  where: string;
  minutes: number;
  /** collect: how many each person gets, and of what. */
  count: number;
  unit: string;
  /** Staff scan the customer's code. */
  scan: boolean;
  /** Some visits skip it. */
  optional: boolean;
  /** What the team can choose when this is done, and where it leads. */
  results: SetupResult[];
  questions: SetupQuestion[];
  items: SetupItem[];
}

export interface SetupService {
  name: string;
  about: string;
  minutes: number;
  /** In whole money. Null: no set price. */
  price: number | null;
  book: boolean;
  walkIn: boolean;
  /** Customers say how many are coming. */
  party: boolean;
  /** How many customers can have the same time. */
  spots: number;
  questions: SetupQuestion[];
  stages: SetupStage[];
}

/** The kinds of finder a new business can start with. */
export const SETUP_FINDERS = ['wedding', 'conference', 'exam', 'travel'] as const;
export interface SetupFinder {
  title: string;
  date: string | null;
  kind: (typeof SETUP_FINDERS)[number];
  findBy: FindBy;
  /** Tables, rooms or buses. */
  tables: number;
  seats: number;
  /** Guests say whether they come. */
  replies: boolean;
  meals: string[];
}
const ARRIVAL: Record<SetupFinder['kind'], string> = { wedding: 'Guest arrival', conference: 'Guest arrival', exam: 'Exam arrival', travel: 'Boarding' };
/** "table finder", "bus finder". */
export const finderName = (f: Pick<SetupFinder, 'kind'>): string => `${finderWords(f.kind).spot.toLowerCase()} finder`;

export interface SetupPlan {
  /** A business type the product knows, or the owner's own words. */
  businessType: string;
  summary: string;
  services: SetupService[];
  pay: 'none' | 'arrival' | 'end';
  /** Guests look up their table. */
  /** The finder: people look up the table, room or bus they were given. */
  seating: SetupFinder | null;
  welcome: { title: string; message: string };
  hours: Week | null;
}

const text = (value: unknown, most: number): string => {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const clean = String(value)
    .replace(/[<>*`#_]+/g, ' ')
    .replace(/[\u2010-\u2012]/g, '-')
    .replace(/\s+[—–]\s+/g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
  if (clean.length <= most) return clean;
  // Stop at a whole word rather than in the middle of one.
  const cut = clean.slice(0, most + 1);
  return (cut.includes(' ') ? cut.slice(0, cut.lastIndexOf(' ')) : clean.slice(0, most)).replace(/[,;:\s]+$/, '');
};
const whole = (value: unknown, least: number, most: number, otherwise: number): number => {
  const n = Math.round(Number(value));
  return value !== null && value !== '' && Number.isFinite(n) ? Math.min(most, Math.max(least, n)) : otherwise;
};
const money = (value: unknown): number | null => {
  const n = typeof value === 'string' ? Number(value.replace(/[^\d.]/g, '') || NaN) : Number(value ?? NaN);
  return Number.isFinite(n) && n > 0 && n < 1_000_000 ? Math.round(n * 100) / 100 : null;
};
const list = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter((v): v is Record<string, unknown> => Boolean(v) && typeof v === 'object') : [];
const yes = (value: unknown, otherwise = false): boolean => (typeof value === 'boolean' ? value : otherwise);

/** Each name once: the second "Consultation" is dropped. */
function once<T>(rows: T[], nameOf: (row: T) => string, most: number): T[] {
  const seen = new Set<string>();
  return rows
    .filter((row) => {
      const key = nameOf(row).toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, most);
}

/** Name, phone and email are always asked. */
const ALWAYS_ASKED = /^(what( is|'s) )?(your |the |guest'?s? |customer'?s? |patient'?s? |contact )?(full |first |last )?(name|surname|name and surname|(cell |mobile )?phone|(cell|mobile|contact)( phone)?|(cell |mobile )?(phone |contact )?number|e-?mail( address)?)( and (phone|surname|email)( number)?)?\??$/i;

const readQuestions = (value: unknown): SetupQuestion[] =>
  once(
    list(value).map((q): SetupQuestion => {
      const options = Array.isArray(q.options)
        ? [...new Set(q.options.map((o) => text(o, 60)).filter(Boolean))].slice(0, SETUP_LIMITS.options)
        : [];
      const kind = QUESTION_KINDS.find((k) => k === q.kind) ?? 'text';
      const choose = kind === 'choice' || kind === 'many';
      return {
        ask: text(q.ask, 120),
        // Something to choose from needs at least two answers.
        kind: choose && options.length < 2 ? 'text' : kind,
        options: choose && options.length >= 2 ? options : [],
        must: yes(q.must),
      };
    }).filter((q) => !ALWAYS_ASKED.test(q.ask)),
    (q) => q.ask,
    SETUP_LIMITS.questions,
  );

const readResults = (value: unknown): SetupResult[] => {
  const rows = once(
    list(value).map((r): SetupResult => ({ name: text(r.name, 40), to: text(r.to, SETUP_LIMITS.name) })),
    (r) => r.name,
    SETUP_LIMITS.results,
  );
  // One possible result is no choice.
  return rows.length > 1 ? rows : [];
};

/** A result can only lead to another step of the same visit. */
const pointResults = (stages: SetupStage[]): SetupStage[] =>
  stages.map((stage) => ({
    ...stage,
    results: stage.results.map((r) => {
      const to = r.to.toLowerCase();
      if (to === 'end') return { ...r, to: 'end' };
      const target = stages.find((s) => s !== stage && s.name.toLowerCase() === to);
      return { ...r, to: target?.name ?? '' };
    }),
  }));

/** Every visit starts with arriving and ends with leaving; paying is a setting. None of them is a stage. */
const BUILT_IN = /^(check[ -]?in|check[ -]?out|sign[ -]?in|arriv(al|e)|pay(ment)?|pay (the )?bill|finish(ed)?|complet(e|ed|ion)|done|leave|exit|goodbye|thank you)$/i;

const readStage = (raw: Record<string, unknown>): SetupStage => {
  const questions = readQuestions(raw.questions);
  const items = once(
    list(raw.items).map((i): SetupItem => ({ name: text(i.name, SETUP_LIMITS.name), price: money(i.price) })),
    (i) => i.name,
    SETUP_LIMITS.items,
  );
  let kind = STAGE_KINDS.find((k) => k === raw.kind) ?? 'help';
  // A form without questions or a menu without items would be a dead end for the customer.
  if (kind === 'form' && !questions.length) kind = 'help';
  if (kind === 'order' && !items.length) kind = 'help';
  // Nothing to hand over: the customer gets help, not a parcel.
  if (kind === 'collect' && !text(raw.unit, 40)) kind = 'help';
  return {
    name: text(raw.name, SETUP_LIMITS.name),
    kind,
    customer: text(raw.customer, SETUP_LIMITS.text),
    staff: text(raw.staff, SETUP_LIMITS.text),
    who: text(raw.who, 40),
    where: text(raw.where, 80),
    minutes: whole(raw.minutes, 1, 1440, kind === 'collect' || kind === 'check' ? 5 : 10),
    count: kind === 'collect' ? whole(raw.count, 1, 99, 1) : 1,
    unit: kind === 'collect' ? text(raw.unit, 40) : '',
    scan: yes(raw.scan),
    optional: yes(raw.optional),
    // The customer finishes a form and the clock finishes a wait: nobody picks a result there.
    results: kind === 'form' || kind === 'wait' ? [] : readResults(raw.results),
    questions: kind === 'form' ? questions : [],
    items: kind === 'order' ? items : [],
  };
};

/** "How many people are coming?" is the party size, which has its own box. */
const PARTY_QUESTION =
  /^(how many (people|guests|persons)( (are|will) .*(com|join|attend|din|eat).*| in your (group|party))?|(number of (people|guests|persons)|party size|group size)|hoeveel (mense|gaste)( kom.*)?)\??$/i;
/** "Bring your old ID" is something to know, not something to answer. */
const TELLS = /^(please )?(bring|remember to|do not forget|don.t forget)\b/i;

const readService = (raw: Record<string, unknown>): SetupService => {
  const book = yes(raw.book, true);
  const asked = readQuestions(raw.questions);
  const told = asked.filter((q) => TELLS.test(q.ask)).map((q) => q.ask.replace(/[?.]*$/, '.'));
  const stages = once(
    list(raw.stages)
      .map(readStage)
      .filter((s) => s.kind === 'form' || s.kind === 'order' || !BUILT_IN.test(s.name)),
    (s) => s.name,
    SETUP_LIMITS.stages,
  );
  return {
    name: text(raw.name, SETUP_LIMITS.name),
    about: text([text(raw.about, SETUP_LIMITS.text), ...told].join(' '), SETUP_LIMITS.text),
    minutes: whole(raw.minutes, 1, 1440, 30),
    price: money(raw.price),
    book,
    // A service nobody can join would be of no use.
    walkIn: yes(raw.walkIn, true) || !book,
    party: yes(raw.party) || asked.some((q) => PARTY_QUESTION.test(q.ask)),
    spots: whole(raw.spots, 1, 500, 1),
    questions: asked.filter((q) => !PARTY_QUESTION.test(q.ask) && !TELLS.test(q.ask)),
    stages: pointResults(stages),
  };
};

/** "08:00-17:00", "08:00-12:00, 13:00-17:00" or "closed" per day, or hours as saved. */
function readHours(value: unknown): Week | null {
  if (!value || typeof value !== 'object') return null;
  const days = Object.entries(value).map(([day, hours]): [string, unknown] => [
    day,
    typeof hours === 'string'
      ? hours.split(',').flatMap((part): OpenBlock[] => {
          const [start, end] = part.split(/\s*(?:-|–|to)\s*/).map((t) => t.trim().padStart(5, '0'));
          return clockMinutes(start) !== null && clockMinutes(end) !== null && start !== end ? [{ start, end }] : [];
        })
      : hours,
  ]);
  const week = readWeek(Object.fromEntries(days));
  return week && WEEK_DAYS.some((d) => week[d].length) ? week : null;
}

/** Whatever came in, as a plan that can be shown and created, or null when there is no service in it. */
export function readSetupPlan(value: unknown): SetupPlan | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const services = once(list(raw.services).map(readService), (s) => s.name, SETUP_LIMITS.services);
  const seating = raw.seating && typeof raw.seating === 'object' ? (raw.seating as Record<string, unknown>) : null;
  const kind: SetupFinder['kind'] = SETUP_FINDERS.find((k) => k === seating?.kind) ?? 'wedding';
  const words = finderWords(kind);
  // An event where guests only look up their table still has a door.
  if (!services.length && seating) services.push(readService({ name: ARRIVAL[kind], minutes: 5, book: false, party: kind !== 'exam' }));
  if (!services.length) return null;
  const welcome = (raw.welcome && typeof raw.welcome === 'object' ? raw.welcome : {}) as Record<string, unknown>;
  const date = String(seating?.date ?? '').slice(0, 10);
  return {
    businessType:
      typeof raw.businessType === 'string' && /^[a-z]+(_[a-z]+)+$/.test(raw.businessType)
        ? raw.businessType.slice(0, 60)
        : text(raw.businessType, 60),
    summary: text(raw.summary, 300),
    services,
    pay: raw.pay === 'arrival' || raw.pay === 'end' ? raw.pay : 'none',
    seating: seating && {
      title: text(seating.title, 120),
      date: /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) ? date : null,
      kind,
      findBy: FIND_BY.includes(seating.findBy as FindBy) ? (seating.findBy as FindBy) : words.findBy,
      tables: whole(seating.tables, 0, 300, words.spotCount),
      seats: whole(seating.seatsPerTable ?? seating.seats, 1, 500, words.seats ?? 10),
      replies: words.replies && seating.replies === true,
      meals: words.replies && seating.replies === true ? once((Array.isArray(seating.meals) ? seating.meals : []).map((m) => text(m, 60)), (m) => m, 12) : [],
    },
    welcome: { title: text(welcome.title, 60), message: text(welcome.message, SETUP_LIMITS.text) },
    hours: readHours(raw.hours),
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** What is different, in words an owner can check at a glance. */
export function setupChanges(before: SetupPlan, after: SetupPlan): string[] {
  const out: string[] = [];
  const find = <T extends { name: string }>(rows: T[], name: string) => rows.find((r) => r.name.toLowerCase() === name.toLowerCase());
  for (const s of before.services) if (!find(after.services, s.name)) out.push(`Took out “${s.name}”`);
  for (const s of after.services) {
    const old = find(before.services, s.name);
    if (!old) {
      out.push(`Added “${s.name}”`);
      continue;
    }
    const on = after.services.length > 1 ? `${s.name}: ` : '';
    const facts: string[] = [];
    if (old.minutes !== s.minutes) facts.push(`${s.minutes} minutes`);
    if (old.price !== s.price) facts.push(s.price === null ? 'no set price' : `price ${s.price}`);
    if (old.book !== s.book) facts.push(s.book ? 'can be booked' : 'no bookings');
    if (old.walkIn !== s.walkIn) facts.push(s.walkIn ? 'walk-ins welcome' : 'no walk-ins');
    if (old.spots !== s.spots) facts.push(s.spots === 1 ? 'one at a time' : `${s.spots} people at the same time`);
    if (old.party !== s.party) facts.push(s.party ? 'asks how many are coming' : 'does not ask how many are coming');
    if (!same(old.questions, s.questions)) facts.push('questions before the visit');
    if (old.about !== s.about) facts.push('description');
    if (facts.length) out.push(`${on}${facts.join(', ')}`);
    for (const stage of old.stages) if (!find(s.stages, stage.name)) out.push(`${on}took out the step “${stage.name}”`);
    for (const stage of s.stages) {
      const was = find(old.stages, stage.name);
      if (!was) out.push(`${on}added the step “${stage.name}”`);
      else if (!same(was, stage)) out.push(`${on}changed the step “${stage.name}”`);
    }
    const kept = (rows: SetupStage[], other: SetupStage[]) => rows.filter((r) => find(other, r.name)).map((r) => r.name.toLowerCase());
    if (!same(kept(old.stages, s.stages), kept(s.stages, old.stages))) out.push(`${on}changed the order of the steps`);
  }
  if (before.pay !== after.pay)
    out.push({ none: 'Customers do not pay through Qmova', arrival: 'Customers pay when they arrive', end: 'Customers pay at the end' }[after.pay]);
  if (!same(before.seating, after.seating))
    out.push(!after.seating ? `Took out the ${finderName(before.seating!)}` : before.seating ? `Changed the ${finderName(after.seating)}` : `Added the ${finderName(after.seating)}`);
  if (!same(before.welcome, after.welcome)) out.push('Changed the welcome on the booking page');
  if (!same(before.hours, after.hours)) out.push('Changed the opening hours');
  if (before.businessType !== after.businessType) out.push('Changed the kind of business');
  return out.map((line) => line[0].toUpperCase() + line.slice(1));
}
