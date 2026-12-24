/** Names a record gets when nobody gave one. */
const NO_NAME = new Set([
  'walk-in',
  'walk in',
  'walk-in / guest',
  'guest',
  'customer',
  'whatsapp user',
]);
const TITLES = new Set([
  'mr',
  'mrs',
  'ms',
  'miss',
  'dr',
  'prof',
  'mnr',
  'mev',
  'mej',
]);

export const isRealName = (name?: string | null): boolean =>
  Boolean(name?.trim()) && !NO_NAME.has(name!.trim().toLowerCase());

const words = (name: string): string[] =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !TITLES.has(w));

/**
 * Families share a phone. Two names on one number are the same person when
 * the first names match, or one name is part of the other ("B Khoza",
 * "Khoza Bongani"). A shared surname alone is not enough.
 */
export function sameName(a: string, b: string): boolean {
  const [x, y] = [words(a), words(b)];
  if (x.length === 0 || y.length === 0) return a.trim() === b.trim();
  if (x[0] === y[0]) return true;
  const inside = (small: string[], big: string[]) =>
    small.every((w) => big.includes(w));
  if (inside(x, y) || inside(y, x)) return true;
  const initial =
    (x[0].length === 1 || y[0].length === 1) && x[0][0] === y[0][0];
  return initial && x[x.length - 1] === y[y.length - 1];
}

/** Letters to change to turn one word into the other. */
function typos(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    row = next;
  }
  return row[b.length];
}

/** Looser than `sameName`: worth asking a person if these two are one. */
export function alikeName(a: string, b: string): boolean {
  if (!isRealName(a) || !isRealName(b) || sameName(a, b)) return true;
  const [x, y] = [words(a)[0] ?? '', words(b)[0] ?? ''];
  return typos(x, y) <= Math.floor(Math.max(x.length, y.length) / 4);
}
