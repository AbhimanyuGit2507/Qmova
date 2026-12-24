import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { words as af } from '../../src/lib/i18n/af';
import { words as hi } from '../../src/lib/i18n/hi';
import { words as zu } from '../../src/lib/i18n/zu';
import { asLanguage, getLanguage, getLocale, savedLanguage, setLanguage, tr, trn } from '../../src/lib/i18n';
import { memoryStorage } from './helpers/memory-storage';

const SRC = path.resolve(__dirname, '../../src');

/** Every sentence passed to tr(), msg() or trn() in the app. */
function sentencesInCode() {
  const found = new Set<string>();
  const visitFile = (file: string) => {
    const text = fs.readFileSync(file, 'utf8');
    if (!/lib\/i18n'/.test(text)) return;
    const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const visit = (node: ts.Node) => {
      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        const count = { tr: 1, msg: 1, trn: 2 }[node.expression.text] ?? 0;
        for (const arg of node.arguments.slice(0, count)) {
          if (ts.isStringLiteralLike(arg)) found.add(arg.text);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  };
  for (const entry of fs.readdirSync(SRC, { recursive: true, withFileTypes: true })) {
    if (entry.isFile() && /\.tsx?$/.test(entry.name)) visitFile(path.join(entry.parentPath, entry.name));
  }
  return [...found].sort();
}

const blanks = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const sentences = sentencesInCode();

for (const [name, words] of Object.entries({ af, zu, hi })) {
  test(`${name}: every sentence is translated`, () => {
    expect(sentences.length).toBeGreaterThan(500);
    expect(sentences.filter((s) => !words[s]?.trim())).toEqual([]);
  });

  test(`${name}: nothing is left over`, () => {
    const used = new Set(sentences);
    expect(Object.keys(words).filter((s) => !used.has(s))).toEqual([]);
  });

  test(`${name}: names and numbers keep their place`, () => {
    const wrong = Object.entries(words).filter(([en, own]) => String(blanks(en)) !== String(blanks(own)));
    expect(wrong).toEqual([]);
  });
}

test.describe('choosing a language', () => {
  test.beforeEach(async () => {
    Object.assign(globalThis, { window: { localStorage: memoryStorage() } });
    await setLanguage('en', { remember: false });
  });

  test('translates, fills in values and remembers the choice', async () => {
    expect(await setLanguage('af', { remember: true })).toBe(true);
    expect(tr('Ticket {displayId}', { displayId: 'A12' })).toBe('Kaartjie A12');
    expect(trn('1 person', '{count} people', 3)).toBe('3 mense');
    expect(getLocale()).toContain('af');
    expect(savedLanguage()).toBe('af');
  });

  test('a shared kiosk does not remember', async () => {
    await setLanguage('hi', { remember: false });
    expect(getLanguage()).toBe('hi');
    expect(savedLanguage()).toBeNull();
  });

  test.afterAll(() => {
    Reflect.deleteProperty(globalThis, 'window');
  });

  test('ignores a language it does not have', () => {
    expect(asLanguage('fr')).toBeNull();
    expect(asLanguage(undefined)).toBeNull();
  });
});
