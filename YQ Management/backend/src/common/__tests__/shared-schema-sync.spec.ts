import { readFileSync } from 'fs';
import { join } from 'path';

function parsePrismaEnum(schema: string, name: string): string[] {
  const m = new RegExp(`enum\\s+${name}\\s*\\{([\\s\\S]*?)\\}`, 'm').exec(
    schema,
  );
  if (!m) throw new Error(`Missing Prisma enum ${name}`);
  return m[1]
    .split('\n')
    .map((line) => line.replace(/\/\/.*$/, '').trim())
    .filter(Boolean);
}

function parseTsUnion(sharedTypes: string, name: string): string[] {
  const m = new RegExp(`export type ${name}\\s*=([\\s\\S]*?);`, 'm').exec(
    sharedTypes,
  );
  if (!m) throw new Error(`Missing shared union ${name}`);
  return Array.from(m[1].matchAll(/'([A-Z0-9_]+)'/g)).map((x) => x[1]);
}

describe('schema.prisma <-> @yq/shared enum sync', () => {
  const root = join(__dirname, '..', '..', '..', '..');
  const schema = readFileSync(
    join(root, 'backend', 'prisma', 'schema.prisma'),
    'utf8',
  );
  const shared = readFileSync(join(root, 'shared', 'types.ts'), 'utf8');

  it.each([
    'Role',
    'QueueStatus',
    'SubscriptionStatus',
    'AppointmentStatus',
    'VisitSource',
    'VisitState',
  ])('%s in shared/types.ts matches schema.prisma', (enumName) => {
    const prismaVals = parsePrismaEnum(schema, enumName).sort();
    const sharedVals = parseTsUnion(shared, enumName).sort();
    expect(sharedVals).toEqual(prismaVals);
  });
});
