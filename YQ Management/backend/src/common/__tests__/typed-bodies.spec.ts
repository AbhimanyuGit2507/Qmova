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
 * the type is gone once the server runs. Every route takes a class with rules
 * (see customer/dto/customer.dto.ts), or a provider's signed message.
 */
it('every route checks what it is sent', () => {
  const unchecked = files(join(__dirname, '../..')).flatMap((file) => {
    const text = readFileSync(file, 'utf8');
    return [...text.matchAll(/@Body\(\)\s*\w+\??:\s*([^,;=)]+)|@Body\(['"]/g)]
      .filter((m) => !/^(\w+Dto|ProviderPayload)$/.test(m[1]?.trim() ?? ''))
      .map((m) => `${file}:${text.slice(0, m.index).split('\n').length}`);
  });
  expect(unchecked).toEqual([]);
});
