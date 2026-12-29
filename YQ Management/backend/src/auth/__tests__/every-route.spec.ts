import { globSync } from 'fs';
import { join } from 'path';
import { GUARDS_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { PermissionsGuard } from '../permissions.guard';
import { REQUIRE_PAGE_PERMISSION_KEY } from '../permissions.decorator';
import { RolesGuard } from '../roles.guard';
import { ROLES_KEY } from '../roles.decorator';
import { BRANCH_FIELDS } from '../../membership/branch-records';
import { BRANCH_RECORD_KEY } from '../../membership/branch-scope.decorator';
import { FULL_ACCESS_ROLES } from '../../membership/branch-scope.util';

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
            roles: own(ROLES_KEY) as string[] | undefined,
            address: String(Reflect.getMetadata(PATH_METADATA, c.prototype[m])),
            records: (own(BRANCH_RECORD_KEY) ?? {}) as Record<string, unknown>,
          };
        }),
    ),
);

/** Ids that need no branch of their own, and why. */
const NO_BRANCH: Record<string, string> = {
  templateKey: 'a name, not a record',
  file: 'a random file name; the business is checked',
  itemId: 'part of the catalog in the same address',
  attachmentId: 'part of the visit in the same address',
  phone: 'a customer; MessagesController.mine checks where they have been',
};
const NO_BRANCH_IN: Record<string, string> = {
  SuperAdminController: 'platform team only',
  PlansController: 'platform team only',
  SlaPolicyController: 'policies are shared by every branch',
  PublicApiController: 'signs in with a key of the whole business',
  CustomerController:
    'customers belong to no branch; see assertCustomerInScope',
  EmailNewsController:
    'the list is of the whole business; see WholeBusinessGuard',
  TeamAlertsController: "someone's own alerts, or people of the same business",
  CopilotController: "someone's own chats; drafts check their own change",
  HostController:
    'the private link opens one list, see HostLinkGuard; the rest is part of it',
  SeatingController:
    'SeatingService.find checks the branch of the list; the rest is part of it',
  'ClinicalController.getProfile': 'see authorizeCustomer',
  'ClinicalController.saveProfile': 'see authorizeCustomer',
  'UsersController.resendInvite': 'see mayPassOnInvite',
  'UsersController.deleteUser': 'the service compares both reaches',
  'UploadController.getProof': 'the business; the file name is random',
  'ServiceFlowController.updateStep': 'see assertStepInScope',
  'ServiceFlowController.deleteStep': 'see assertStepInScope',
  'MessagesController.deleteMessage': 'checked by the phone of the message',
  'AuthController.revokeSession': "someone's own sessions",
};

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

  // Someone limited to some branches must never reach another one's records.
  it('says what the ids in its address are', () => {
    const unsaid = routes
      .filter((r) => r.guards.length > 0)
      .filter(
        (r) =>
          !(r.name.split('.')[0] in NO_BRANCH_IN || r.name in NO_BRANCH_IN),
      )
      .filter(
        (r) => !r.roles?.every((role) => FULL_ACCESS_ROLES.includes(role)),
      )
      .flatMap((r) =>
        [...r.address.matchAll(/:(\w+)/g)]
          .map(([, param]) => param)
          .filter(
            (param) =>
              !(param in BRANCH_FIELDS) &&
              !(param in NO_BRANCH) &&
              !(param in r.records),
          )
          .map((param) => `${r.name} ${r.address} ${param}`),
      );
    expect(unsaid).toEqual([]);
  });
});
