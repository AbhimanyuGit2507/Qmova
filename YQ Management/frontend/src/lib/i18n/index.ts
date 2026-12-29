import { useSyncExternalStore } from 'react';

/**
 * Translations for customer screens (booking, check-in, ticket, lookup, kiosk).
 *
 * The English sentence is the key, so the English screens are always complete
 * and a missing translation falls back to English. The dictionaries hold the
 * other languages and are only downloaded when chosen.
 * See frontend/docs/translations.md: they are machine drafts.
 */
export const LANGUAGES = [
  { code: 'en', name: 'English', locale: undefined },
  { code: 'af', name: 'Afrikaans', locale: 'af-ZA' },
  { code: 'zu', name: 'isiZulu', locale: 'zu-ZA' },
  { code: 'hi', name: 'हिन्दी', locale: 'hi-IN' },
] as const;
export type Language = (typeof LANGUAGES)[number]['code'];
export type Dictionary = Record<string, string>;
type Vars = Record<string, string | number | null | undefined>;

const STORAGE_KEY = 'qmova.language';
const loaders: Record<Exclude<Language, 'en'>, () => Promise<{ words: Dictionary }>> = {
  af: () => import('./af'),
  zu: () => import('./zu'),
  hi: () => import('./hi'),
};

let language: Language = 'en';
let dictionary: Dictionary = {};
let request = 0;
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

export const asLanguage = (code: unknown): Language | null =>
  LANGUAGES.find((l) => l.code === String(code ?? '').toLowerCase().split('-')[0])?.code ?? null;

export const getLanguage = () => language;
/** Many browsers do not know the Zulu months and write "M02 6" instead. */
const knowsMonths = (locale: string) => !/M\d/.test(new Date(0).toLocaleDateString(locale, { month: 'long', timeZone: 'UTC' }));

/** For dates and numbers. Undefined in English, which keeps the device's own format. */
export const getLocale = () => {
  const locale = LANGUAGES.find((l) => l.code === language)?.locale;
  return locale && !knowsMonths(locale) ? 'en-ZA' : locale;
};

/** Re-draws the calling page, and everything below it, when the language changes. */
export const useLanguage = () => useSyncExternalStore(subscribe, getLanguage, () => 'en' as Language);

export function savedLanguage(): Language | null {
  try {
    return asLanguage(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

export async function setLanguage(next: Language, { remember = true } = {}): Promise<boolean> {
  const mine = ++request;
  if (remember) {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* storage blocked: the choice lasts until the page closes */
    }
  }
  try {
    const words = next === 'en' ? {} : (await loaders[next]()).words;
    if (mine !== request) return false; // another choice was made meanwhile
    language = next;
    dictionary = words;
    listeners.forEach((fn) => fn());
    return true;
  } catch {
    return false; // no connection to fetch the words: stay in the language that works
  }
}

const fill = (text: string, vars?: Vars) =>
  vars ? text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name] ?? '') : whole)) : text;

/** Marks a text for translation where it is only defined. Show it with `tr(text)`. */
export const msg = (text: string) => text;

export const tr = (text: string, vars?: Vars) => fill(dictionary[text] ?? text, vars);
/** `one` for a single thing, `many` otherwise; both may use {count}. */
export const trn = (one: string, many: string, count: number, vars?: Vars) =>
  tr(count === 1 ? one : many, { count, ...vars });
/** For tests. */
export const translateWith = (words: Dictionary, text: string, vars?: Vars) => fill(words[text] ?? text, vars);
