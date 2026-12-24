import { GUARDS_METADATA } from '@nestjs/common/constants';
import { ForbiddenException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { TenantPaymentsController } from '../tenant-payments.controller';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { RolesGuard } from '../../auth/roles.guard';
import { PermissionsGuard } from '../../auth/permissions.guard';
import { ROLES_KEY } from '../../auth/roles.decorator';

const proto = TenantPaymentsController.prototype as any;
const guardsOf = (m: string) => Reflect.getMetadata(GUARDS_METADATA, proto[m]);
const rolesOf = (m: string) => Reflect.getMetadata(ROLES_KEY, proto[m]);

const ADMIN_ONLY = [
  'createConnectAccount',
  'resetConnectAccount',
  'toggleOnlinePayments',
  'setActiveProvider',
  'verifyBankAccount',
  'connectPaystackBank',
  'resetPaystackAccount',
];
const ALL_TENANT_ROLES = [
  'listPayments',
  'getAccountStatus',
  'listSouthAfricanBanks',
  'createPaymentIntent',
  'completePaymentAsStaff',
  'recordManualPayment',
];

/** Shows or moves money, so staff also need the "Take payments" permission. */
const TAKES_MONEY = [
  'completePaymentAsStaff',
  'recordManualPayment',
  'listPayments',
  'refundPayment',
];

describe('TenantPaymentsController authorization', () => {
  it.each([
    ...ADMIN_ONLY,
    ...ALL_TENANT_ROLES.filter((m) => !TAKES_MONEY.includes(m)),
  ])('%s runs JwtAuthGuard then RolesGuard', (m) => {
    expect(guardsOf(m)).toEqual([JwtAuthGuard, RolesGuard]);
  });

  it.each(TAKES_MONEY)('%s also checks the page permission', (m) => {
    expect(guardsOf(m)).toEqual([JwtAuthGuard, RolesGuard, PermissionsGuard]);
  });

  it.each(ADMIN_ONLY)('%s is OWNER/ADMIN only', (m) => {
    expect(rolesOf(m)).toEqual([Role.OWNER, Role.ADMIN]);
  });

  it('refund excludes STAFF', () => {
    expect(rolesOf('refundPayment')).toEqual([
      Role.OWNER,
      Role.ADMIN,
      Role.MANAGER,
    ]);
  });

  it.each(ALL_TENANT_ROLES)('%s declares every tenant role', (m) => {
    expect(rolesOf(m)).toEqual([
      Role.OWNER,
      Role.ADMIN,
      Role.MANAGER,
      Role.STAFF,
    ]);
  });

  it('the public verify route stays unguarded', () => {
    expect(guardsOf('verifyPublicPaystackPayment')).toBeUndefined();
  });

  describe('records ledger page grant for STAFF', () => {
    const service = { listPayments: jest.fn().mockResolvedValue([]) };
    const controller = new TenantPaymentsController(service as any);
    const req = (user: any) => ({ user: { tenantId: 't1', ...user } });

    it('rejects STAFF without a payments/people/customers grant', () => {
      expect(() =>
        controller.listPayments(
          req({ role: 'STAFF', allowedPages: ['my-desk'] }),
        ),
      ).toThrow(ForbiddenException);
    });

    it('allows STAFF with the people grant and MANAGER without grants', () => {
      controller.listPayments(req({ role: 'STAFF', allowedPages: ['people'] }));
      controller.listPayments(req({ role: 'MANAGER' }));
      expect(service.listPayments).toHaveBeenCalledTimes(2);
    });
  });
});
