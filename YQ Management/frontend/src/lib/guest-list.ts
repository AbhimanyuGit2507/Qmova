import { tableCells } from './people-list';

/** The ticket hands over the name, so a guest who has one does not type it again. */
export const SEAT_NAME_KEY = 'seat:name';

/** One guest as read from a spreadsheet or pasted text. */
export interface ListedGuest {
  name: string;
  party?: string;
  table?: string;
  seat?: string;
  extra?: number;
  note?: string;
}

const HEADS: [keyof ListedGuest | 'first' | 'last' | 'people', RegExp][] = [
  ['first', /^(first|given)[ _-]?names?$/],
  ['last', /^(last|sur|family)[ _-]?name$/],
  ['table', /^(table|row|bus)([ _-]?(no|nr|number|name|#))?\.?$/],
  ['seat', /^(seat|chair)([ _-]?(no|nr|number|#))?\.?$/],
  ['party', /^(family|party|group|household|came with|with|company|side)([ _-]?name)?$/],
  ['extra', /^(plus|plus ?ones?|\+1s?|\+|extra|extras|extra (guests|people)|children)$/],
  ['people', /^(people|guests|pax|number( of (guests|people))?|count|heads|total)$/],
  ['note', /^(notes?|remarks?|comments?|diet(ary)?( needs)?|allerg(y|ies))$/],
  ['name', /^(full[ _-]?name|names?|guests?( ?name)?|invitee|attendee|person)$/],
];

const headOf = (cell: string) => HEADS.find(([, test]) => test.test(cell.toLowerCase().trim()))?.[0];
const NUMBERED = /^(?:table|row|bus)\s*#?\s*([\p{L}\d]{1,4})\s*[:.-]?\s*(.*)$/iu;
const short = (text: string | undefined, most: number) => text?.replace(/\s+/g, ' ').trim().slice(0, most) || undefined;

/** "Thabo Nkosi +2" and "Thabo Nkosi (+2)": two people come along. */
function withExtra(text: string): { name: string; extra?: number } {
  const m = /^(.*?)\s*\(?\s*(?:\+|plus)\s*(\d{1,2}|one)\s*\)?$/i.exec(text);
  if (!m?.[1]) return { name: text };
  return { name: m[1].trim(), extra: m[2].toLowerCase() === 'one' ? 1 : Number(m[2]) };
}

const surname = (name: string) => {
  const words = name.replace(/\(.*?\)/g, '').trim().split(/\s+/);
  return words.length > 1 ? words[words.length - 1] : '';
};

/**
 * Guests out of whatever a host has: a sheet with titles, a sheet without,
 * or names under "Table 1", "Table 2" as people type them in a message.
 */
export function readGuests(text: string): ListedGuest[] {
  const clean = text.replace(/^\uFEFF/, '');
  // A sheet has the same mark on most lines; plain text does not.
  const lines = clean.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const underTables = lines.some((l) => NUMBERED.test(l.trim()) && !/[\t;]/.test(l) && !headOf(l.split(',')[0]));
  if (underTables && NUMBERED.test(lines.find((l) => /^(table|row|bus)/i.test(l.trim()))?.trim() ?? '')) return readBlocks(lines);

  const rows = tableCells(clean);
  if (!rows.length) return [];
  const heads = rows[0].map(headOf);
  // A column called "Guests" holds names when no other one does.
  if (heads[0] === 'people' && !heads.some((h) => h === 'name' || h === 'first')) heads[0] = 'name';
  const titled = heads.some((h) => h === 'name' || h === 'first' || h === 'last') || heads.filter(Boolean).length >= 2;
  const body = titled ? rows.slice(1) : rows;
  const at = (key: string) => (titled ? heads.indexOf(key as never) : -1);
  let table = at('table');
  let party = at('party');
  if (!titled) {
    // The column that holds a table everywhere, then what is left is the family.
    const width = Math.max(...body.map((r) => r.length));
    for (let c = 1; c < width && table < 0; c++)
      if (body.every((r) => !r[c] || /^((table|row|bus)\s*)?#?\d{1,3}$/i.test(r[c])) && body.some((r) => r[c])) table = c;
    for (let c = 1; c < width && party < 0; c++) if (c !== table && body.some((r) => r[c])) party = c;
  }
  const guests: ListedGuest[] = [];
  for (const row of body) {
    const full =
      at('first') >= 0 || at('last') >= 0
        ? [row[at('first')], row[at('last')]].filter(Boolean).join(' ') || row[at('name')]
        : row[titled ? Math.max(0, at('name')) : 0];
    const { name, extra } = withExtra(full ?? '');
    if (!short(name, 120)) continue;
    const plus = Number.parseInt(row[at('extra')] ?? '', 10);
    const people = Number.parseInt(row[at('people')] ?? '', 10);
    guests.push({
      name: short(name, 120)!,
      party: short(row[party], 120),
      table: short(row[table]?.replace(/^#/, ''), 60),
      seat: short(row[at('seat')], 20),
      extra: Math.min(50, plus > 0 ? plus : people > 1 ? people - 1 : (extra ?? 0)) || undefined,
      note: short(row[at('note')], 300),
    });
  }
  return guests;
}

/** "Table 1: Priya, Ravi" or the names on the lines below it. */
function readBlocks(lines: string[]): ListedGuest[] {
  const guests: ListedGuest[] = [];
  let table: string | undefined;
  for (const line of lines) {
    const head = NUMBERED.exec(line.trim());
    if (head) table = head[1];
    for (const part of (head ? head[2] : line).split(/[,;]/)) {
      const { name, extra } = withExtra(part.replace(/^\s*(?:[-*•]|\d{1,3}[.)])\s*/, '').trim());
      if (name) guests.push({ name: name.slice(0, 120), table, extra });
    }
  }
  return guests;
}

/** Puts people with one surname in one family, where no family was given. */
export function groupBySurname(guests: ListedGuest[]): ListedGuest[] {
  const count = new Map<string, number>();
  for (const g of guests) {
    const key = surname(g.name).toLowerCase();
    if (key) count.set(key, (count.get(key) ?? 0) + 1);
  }
  return guests.map((g) => {
    const last = surname(g.name);
    return !g.party && last && count.get(last.toLowerCase())! > 1 ? { ...g, party: `${last} family` } : g;
  });
}
