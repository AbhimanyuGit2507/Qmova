import 'reflect-metadata';
import { GUARDS_METADATA, PARAMTYPES_METADATA } from '@nestjs/common/constants';
import { ValidationPipe } from '@nestjs/common';
import { Role } from '@prisma/client';
import { ServiceController } from '../../service/service.controller';
import { LocationController } from '../../location/location.controller';
import { SlaPolicyController } from '../../sla-policy/sla-policy.controller';
import { VisitController } from '../../visit/visit.controller';
import { QueueController } from '../../queue/queue.controller';
import { RolesGuard } from '../../auth/roles.guard';
import { ROLES_KEY } from '../../auth/roles.decorator';
import { PermissionsGuard } from '../../auth/permissions.guard';
import { REQUIRE_PAGE_PERMISSION_KEY } from '../../auth/permissions.decorator';
import { BRANCH_SCOPED_KEY } from '../../membership/branch-scope.decorator';
import {
  CreateServiceDto,
  UpdateServiceDto,
} from '../../service/dto/service.dto';
import { UpdateLocationDto } from '../../location/dto/location.dto';
import { StaffWalkInDto } from '../../visit/dto/staff-walkin.dto';

const guardsOf = (target: object) =>
  (Reflect.getMetadata(GUARDS_METADATA, target) ?? []) as unknown[];
const rolesOf = (fn: object) => Reflect.getMetadata(ROLES_KEY, fn) as Role[];
const pageOf = (fn: object) =>
  Reflect.getMetadata(REQUIRE_PAGE_PERMISSION_KEY, fn) as string[];

const pipe = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
});
const validate = (metatype: any, value: unknown) =>
  pipe.transform(value, { type: 'body', metatype });

describe('settings write routes are role-checked', () => {
  const svc = ServiceController.prototype as any;
  const loc = LocationController.prototype as any;
  const sla = SlaPolicyController.prototype as any;

  it.each(['create', 'update', 'remove'])(
    'ServiceController.%s runs RolesGuard and PermissionsGuard',
    (m) => {
      expect(guardsOf(svc[m])).toEqual(
        expect.arrayContaining([RolesGuard, PermissionsGuard]),
      );
      expect(rolesOf(svc[m])).not.toContain(Role.STAFF);
    },
  );

  it('only update is open to managers, behind settings-operations', () => {
    expect(rolesOf(svc.update)).toContain(Role.MANAGER);
    expect(pageOf(svc.update)).toEqual(['settings-operations']);
    expect(rolesOf(svc.create)).not.toContain(Role.MANAGER);
    expect(rolesOf(svc.remove)).not.toContain(Role.MANAGER);
  });

  it('LocationController runs RolesGuard on every route and scopes PATCH to the branch', () => {
    expect(guardsOf(LocationController)).toEqual(
      expect.arrayContaining([RolesGuard, PermissionsGuard]),
    );
    expect(rolesOf(loc.update)).toContain(Role.MANAGER);
    expect(rolesOf(loc.create)).not.toContain(Role.MANAGER);
    expect(Reflect.getMetadata(BRANCH_SCOPED_KEY, loc.update)).toEqual(
      expect.objectContaining({ fields: ['id'] }),
    );
  });

  it.each(['create', 'update', 'remove'])(
    'SlaPolicyController.%s excludes STAFF',
    (m) => {
      expect(guardsOf(SlaPolicyController)).toEqual(
        expect.arrayContaining([RolesGuard, PermissionsGuard]),
      );
      expect(rolesOf(sla[m])).not.toContain(Role.STAFF);
      expect(pageOf(sla[m])).toEqual(['settings-operations']);
    },
  );

  it('staff walk-in checks the requested branch', () => {
    const visit = VisitController.prototype as any;
    expect(
      Reflect.getMetadata(BRANCH_SCOPED_KEY, visit.staffWalkIn),
    ).toBeDefined();
    expect(
      Reflect.getMetadata(PARAMTYPES_METADATA, visit, 'staffWalkIn')[1],
    ).toBe(StaffWalkInDto);
  });

  it('managers may call the next customer', () => {
    const q = QueueController.prototype as any;
    expect(rolesOf(q.announceNextInQueue)).toContain(Role.MANAGER);
  });
});

describe('settings bodies reject unknown keys', () => {
  it('rejects tenantId on a service update', async () => {
    await expect(
      validate(UpdateServiceDto, { name: 'Cut', tenantId: 'other' }),
    ).rejects.toBeDefined();
  });

  it('rejects tenantId on a location update', async () => {
    await expect(
      validate(UpdateLocationDto, { name: 'Main', tenantId: 'other' }),
    ).rejects.toBeDefined();
  });

  it('accepts the offering editor payload', async () => {
    await expect(
      validate(CreateServiceDto, {
        name: 'Haircut',
        slug: '',
        locationId: 'loc',
        expectedDuration: 30,
        basePrice: null,
        paymentTiming: 'NONE',
        businessHoursOverride: null,
        communicationConfig: { walkInEnabled: true },
        escalationPhones: [],
      }),
    ).resolves.toBeDefined();
  });

  it('needs only name, branch and service for a walk-in', async () => {
    await expect(
      validate(StaffWalkInDto, {
        customerName: 'A',
        locationId: 'l',
        serviceId: 's',
      }),
    ).resolves.toBeDefined();
    await expect(
      validate(StaffWalkInDto, { customerName: 'A', locationId: 'l' }),
    ).rejects.toBeDefined();
  });
});
