import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const PATTERN = /\bAnyFixMe\b|@ts-ignore|@ts-nocheck/g;

function scanDir(dir: string): { files: number; matches: number } {
  let files = 0;
  let matches = 0;
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === '.next') {
      continue;
    }
    const full = join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      const sub = scanDir(full);
      files += sub.files;
      matches += sub.matches;
    } else if (
      /\.(ts|tsx)$/.test(entry) &&
      !/\.(spec|test)\.(ts|tsx)$/.test(entry)
    ) {
      const text = readFileSync(full, 'utf8');
      const found = text.match(PATTERN);
      if (found && found.length > 0) {
        files += 1;
        matches += found.length;
      }
    }
  }
  return { files, matches };
}

describe('type-escape ratchet (AnyFixMe / @ts-ignore / @ts-nocheck)', () => {
  const root = join(__dirname, '..', '..', '..', '..');

  it('keeps backend/src completely free of type-escape suppressions', () => {
    const res = scanDir(join(root, 'backend', 'src'));
    expect(res).toEqual({ files: 0, matches: 0 });
  });

  it('prevents frontend/src from introducing any new AnyFixMe or @ts-ignore/@ts-nocheck', () => {
    const res = scanDir(join(root, 'frontend', 'src'));
    // Baseline locked at 144 files / 947 occurrences; lower these numbers as files are cleaned.
    expect(res.files).toBeLessThanOrEqual(144);
    expect(res.matches).toBeLessThanOrEqual(947);
  });
});
