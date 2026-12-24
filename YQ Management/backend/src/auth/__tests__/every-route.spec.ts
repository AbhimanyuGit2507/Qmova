import { globSync } from 'fs';
import { join } from 'path';
import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { PermissionsGuard } from '../permissions.guard';
import { REQUIRE_PAGE_PERMISSION_KEY } from '../permissions.decorator';
import { RolesGuard } from '../roles.guard';
import { ROLES_KEY } from '../roles.decorator';

// Only published as an ES module, which jest cannot load; nothing here runs it.
jest.mock('../../sso/oidc.client', () => ({ OidcClient: class {} }));

type Class = { prototype: Record<string, object>; name: string };

const src = join(__dirname, '..', '..');
const routes = globSync('**/*.controller.ts', { cwd: src }).flatMap((file) =>
  Object.values(
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require(join(src, file)) as Record<string, Class>,
  )
    .filter((c) => c.prototype && Reflect.hasMetadata(PATH_METADATA, c))
    .flatMap((c) =>
      Object.getOwnPropertyNames(c.prototype)
        .filter((m) => m !== 'constructor')
        .filter((m) => Reflect.hasMetadata(PATH_METADATA, c.prototype[m]))
        .map((m) => {
          const own = (key: string): unknown =>
            Reflect.getMetadata(key, c.prototype[m]) ??
            Reflect.getMetadata(key, c);
          return {
            name: `${c.name}.${m}`,
            guards: [c, c.prototype[m]].flatMap(
              (on) =>
                (Reflect.getMetadata(GUARDS_METADATA, on) as unknown[]) ?? [],
            ),
            ticks: own(REQUIRE_PAGE_PERMISSION_KEY),
            roles: own(ROLES_KEY),
          };
        }),
    ),
);

describe('every route', () => {
  it('is found', () => expect(routes.length).toBeGreaterThan(500));

  // A rule written on a route does nothing unless its guard runs there.
  it('checks the page ticks it asks for', () => {
    const open = routes.filter(
      (r) => r.ticks && !r.guards.includes(PermissionsGuard),
    );
    expect(open.map((r) => r.name)).toEqual([]);
  });

  it('checks the roles it asks for', () => {
    const open = routes.filter(
      (r) => r.roles && !r.guards.includes(RolesGuard),
    );
    expect(open.map((r) => r.name)).toEqual([]);
  });

  it('asks for sign-in before it looks at roles or ticks', () => {
    const late = routes.filter((r) => {
      const at = r.guards.findIndex(
        (g) => g === RolesGuard || g === PermissionsGuard,
      );
      return at === 0;
    });
    expect(late.map((r) => r.name)).toEqual([]);
  });
});
