import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Role } from '@prisma/client';
import { AppointmentController } from '../appointment.controller';
import { JwtAuthGuard } from '../../auth/jwt-auth.guard';
import { RolesGuard } from '../../auth/roles.guard';
import { PermissionsGuard } from '../../auth/permissions.guard';
import { ROLES_KEY } from '../../auth/roles.decorator';
import { BranchScopeGuard } from '../../membership/branch-scope.guard';
import { BRANCH_SCOPED_KEY } from '../../membership/branch-scope.decorator';

const proto = AppointmentController.prototype as any;

describe('AppointmentController authorization', () => {
  it('checks sign-in, branch, role and page ticks on every route', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, AppointmentController)).toEqual(
      [JwtAuthGuard, BranchScopeGuard, RolesGuard, PermissionsGuard],
    );
  });

  it('restricts delete to OWNER and SUPER_ADMIN', () => {
    expect(Reflect.getMetadata(ROLES_KEY, proto.remove)).toEqual([
      Role.OWNER,
      Role.SUPER_ADMIN,
    ]);
  });

  it.each(['create', 'getScheduleView', 'findAll', 'findOne', 'update'])(
    '%s stays open to every tenant role',
    (m) => {
      expect(Reflect.getMetadata(ROLES_KEY, proto[m])).toBeUndefined();
    },
  );

  it.each(['create', 'getScheduleView', 'findAll', 'update'])(
    '%s checks the requested branch',
    (m) => {
      expect(Reflect.getMetadata(BRANCH_SCOPED_KEY, proto[m])).toBeDefined();
    },
  );
});
