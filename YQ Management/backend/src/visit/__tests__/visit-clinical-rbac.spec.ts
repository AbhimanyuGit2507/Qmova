import 'reflect-metadata';
import { ROLES_KEY } from '../../auth/roles.decorator';
import { VisitController } from '../visit.controller';
import { Role } from '@prisma/client';

describe('VisitController clinical & desk RBAC', () => {
  it('allows MANAGER alongside STAFF, ADMIN, OWNER on clinical-note and prescription endpoints', () => {
    const methods = [
      'getClinicalNote',
      'createClinicalNote',
      'updateClinicalNote',
      'getPrescription',
      'createPrescription',
      'updatePrescription',
      'sendPrescription',
      'checkInAppointment',
    ] as const;

    for (const method of methods) {
      const roles: Role[] = Reflect.getMetadata(
        ROLES_KEY,
        (VisitController.prototype as any)[method],
      );
      expect(roles).toContain(Role.MANAGER);
      expect(roles).toContain(Role.STAFF);
      expect(roles).toContain(Role.ADMIN);
      expect(roles).toContain(Role.OWNER);
    }
  });
});
