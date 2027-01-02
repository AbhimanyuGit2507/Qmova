import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((f) =>
    f.isDirectory()
      ? files(join(dir, f.name))
      : f.name.endsWith('.controller.ts')
        ? [join(dir, f.name)]
        : [],
  );

/**
 * A body described only by a TypeScript type reaches the service unchecked:
 * the type is gone once the server runs. New routes need a class with rules
 * (see customer/dto/customer.dto.ts). Lower this number when one is replaced.
 */
const UNCHECKED_BODIES = 109;

it('no new route takes an unchecked body', () => {
  const unchecked = files(join(__dirname, '../..')).flatMap((file) => {
    const text = readFileSync(file, 'utf8');
    return [
      ...text.matchAll(
        /@Body\([^)]*\)\s*\w+\??:\s*(any|unknown|Record<|Partial<|\{)/g,
      ),
    ].map((m) => `${file}:${text.slice(0, m.index).split('\n').length}`);
  });
  expect(unchecked.length).toBeLessThanOrEqual(UNCHECKED_BODIES);
});
