/**
 * Finds a guest from what someone typed on their phone at the door: in a
 * hurry, with one thumb, without accents and perhaps not the way the host
 * spelled it. Pure, so every rule is unit-tested.
 */

export interface Findable {
  name: string;
  party?: string | null;
}

/** Left out on both sides: "The Smith family" and "Mr John Smith". */
const SMALL_WORDS = new Set(
  'mr mrs ms miss mx dr prof rev sir and en the family fam familie party guest guests'.split(
    ' ',
  ),
);

/** Lower case, without accents or punctuation. Works for any script. */
export const plainName = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/['’`´]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ')
    .trim();

export const nameWords = (text: string): string[] =>
  plainName(text)
    .split(' ')
    .filter((w) => w && !SMALL_WORDS.has(w));

/** True when one slip of the thumb (two in a long word) turns `a` into `b`. */
export function nearly(a: string, b: string): boolean {
  const short = Math.min(a.length, b.length);
  const allowed = short >= 8 ? 2 : 1;
  if (short < 4 || Math.abs(a.length - b.length) > allowed) return false;
  // What both begin and end with cannot be the slip.
  let from = 0;
  while (from < short && a[from] === b[from]) from++;
  let end = 0;
  while (end < short - from && a[a.length - 1 - end] === b[b.length - 1 - end])
    end++;
  return slips(
    a.slice(from, a.length - end),
    b.slice(from, b.length - end),
    allowed,
  );
}

/** Whether `a` becomes `b` with this many letters changed, added, lost or swapped. */
function slips(a: string, b: string, left: number): boolean {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const [x, y] = [a.slice(i), b.slice(i)];
  if (!x || !y) return x.length + y.length <= left;
  if (!left) return false;
  return (
    slips(x.slice(1), y.slice(1), left - 1) ||
    slips(x.slice(1), y, left - 1) ||
    slips(x, y.slice(1), left - 1) ||
    (x[0] === y[1] && x[1] === y[0] && slips(x.slice(2), y.slice(2), left - 1))
  );
}

const EXACT = 4;
const START = 3;
const NEAR = 2;
const INITIAL = 1;

const wordScore = (
  typed: string,
  word: string,
  only: boolean,
  slip: boolean,
): number => {
  if (typed === word) return EXACT;
  if (typed.length >= 2 && word.startsWith(typed)) return START;
  if (slip && nearly(typed, word)) return NEAR;
  // "J Smith" for John Smith and the other way round, never on its own.
  if (!only && (typed.length === 1 || word.length === 1))
    return typed[0] === word[0] ? INITIAL : 0;
  return 0;
};

/** How well the words fit (the worst of them, then all), 0 when one fits nowhere. */
function fits(typed: string[], words: string[], slip = false): number {
  const left = [...words];
  let total = 0;
  let worst = EXACT;
  for (const t of typed) {
    let best = 0;
    let at = -1;
    left.forEach((w, i) => {
      const s = wordScore(t, w, typed.length === 1, slip);
      if (s > best) [best, at] = [s, i];
    });
    if (at < 0) return 0;
    left.splice(at, 1);
    total += best;
    worst = Math.min(worst, best);
  }
  return worst + total / typed.length / 10;
}

/** A guest list ready to be searched, so names are only taken apart once. */
export interface Indexed<T> {
  guest: T;
  words: string[];
  joined: string;
  party: string[];
}

export const indexGuests = <T extends Findable>(
  guests: readonly T[],
): Indexed<T>[] =>
  guests.map((guest) => {
    const words = nameWords(guest.name);
    return {
      guest,
      words,
      joined: words.join(''),
      party: nameWords(guest.party ?? ''),
    };
  });

/** Letters someone has to type before we look: enough not to be browsing. */
export const LEAST_LETTERS = 2;

export interface Found<T> {
  guests: T[];
  /** False when the name was only close: ask "Is this you?" first. */
  sure: boolean;
}

/**
 * The guests this could be, best first. Only the best kind of match is
 * returned: once somebody is called exactly that, near misses are left out.
 */
export function findGuests<T>(
  index: readonly Indexed<T>[],
  typed: string,
): Found<T> {
  const words = nameWords(typed).slice(0, 8);
  const joined = words.join('');
  const look = (slip: boolean) => {
    const found: { row: Indexed<T>; score: number }[] = [];
    for (const row of index) {
      const score = scoreOf(row, words, joined, slip);
      if (score) found.push({ row, score });
    }
    return found;
  };
  if (joined.length < LEAST_LETTERS) return { guests: [], sure: false };
  let found = look(false);
  // Slips only count when nobody is called what was typed.
  if (!found.some((f) => f.score >= WORDS_RIGHT)) found = look(true);
  if (!found.length) return { guests: [], sure: false };
  found.sort(
    (a, b) => b.score - a.score || (a.row.joined < b.row.joined ? -1 : 1),
  );
  const top = found[0].score;
  const floor = BANDS.find((b) => top >= b)!;
  return {
    guests: found.filter((m) => m.score >= floor).map((m) => m.row.guest),
    sure: floor >= WORDS_RIGHT,
  };
}

/** The whole name, every word right, words nearly right, some words, the family. */
const WORDS_RIGHT = 4 + START;
const BANDS = [10, WORDS_RIGHT, 4, 2, 1];

function scoreOf(
  row: Indexed<unknown>,
  words: string[],
  joined: string,
  slip: boolean,
): number {
  if (joined === row.joined) return 10;
  const all = fits(words, row.words, slip);
  if (all) return 4 + all;
  // "Johan van der Merwe" when the list says "Johan Merwe".
  if (row.words.length > 1 && fits(row.words, words) >= START) return 2;
  // "Vandermerwe" and "Van der Merwe".
  if (slip && row.joined.length > 5 && nearly(joined, row.joined)) return 3;
  return row.party.length && fits(words, row.party) >= START ? 1 : 0;
}
