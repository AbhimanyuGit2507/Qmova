/** Reads people out of a file from another program, or out of pasted text. */

export interface ListedPerson {
  email: string;
  name?: string;
}

const EMAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

/** The cells of a table with commas, semicolons or tabs, and "quoted" cells. */
export function tableCells(text: string): string[][] {
  const first = text.split(/\r?\n/, 1)[0] ?? '';
  const mark = ['\t', ';', ','].find((m) => first.includes(m)) ?? ',';
  const rows: string[][] = [[]];
  let cell = '';
  let quoted = false;
  const endCell = () => {
    rows[rows.length - 1].push(cell.trim());
    cell = '';
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && !cell.trim()) quoted = true;
    else if (c === mark) endCell();
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      endCell();
      rows.push([]);
    } else cell += c;
  }
  endCell();
  return rows.filter((r) => r.some(Boolean));
}

/** One person per line, wherever the address is. `lines` that hold no address are counted. */
export function readPeople(text: string): { people: ListedPerson[]; without: number } {
  const rows = tableCells(text.replace(/^\uFEFF/, ''));
  if (!rows.length) return { people: [], without: 0 };
  const head = rows[0].map((h) => h.toLowerCase());
  const titled = !rows[0].some((c) => EMAIL.test(c));
  const col = (test: RegExp) => (titled ? head.findIndex((h) => test.test(h)) : -1);
  const last = col(/^(last|sur|family)[ _-]?name$/);
  const firstCol = col(/^(first|given)[ _-]?name$/);
  const full = col(/^(full[ _-]?name|name|customer|client)$/);
  const people: ListedPerson[] = [];
  let without = 0;
  for (const row of titled ? rows.slice(1) : rows) {
    // "Thandi <thandi@example.com>", as mail programs copy it.
    const inside = row.length === 1 ? /^(.*?)<([^<>]+)>$/.exec(row[0]) : null;
    if (inside && EMAIL.test(inside[2].trim())) {
      people.push({ email: inside[2].trim(), name: inside[1].trim() || undefined });
      continue;
    }
    const at = row.findIndex((c) => EMAIL.test(c));
    if (at < 0) {
      without++;
      continue;
    }
    const name = titled
      ? [row[firstCol] ?? row[full], row[last]].filter(Boolean).join(' ')
      : row.find((c, i) => i !== at && /^[\p{L}][\p{L} .'-]*$/u.test(c));
    people.push({ email: row[at], name: name || undefined });
  }
  return { people, without };
}
