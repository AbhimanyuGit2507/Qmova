import { ConflictException, ForbiddenException } from '@nestjs/common';
import { VisitClinicalService } from '../visit-clinical.service';

const T = 'tenant-1';
const SAVED = new Date('2026-12-01T10:00:00.000Z');
const actor = { userId: 'doctor-1' };

function build(businessType = 'HEALTHCARE_CLINIC') {
  const model = () => ({
    findFirst: jest.fn().mockResolvedValue(null),
    findMany: jest.fn().mockResolvedValue([]),
    create: jest.fn(({ data }) => Promise.resolve({ id: 'new', ...data })),
    update: jest.fn(({ data }) =>
      Promise.resolve({ id: 'n1', tenantId: T, customerId: 'c1', ...data }),
    ),
    upsert: jest.fn(({ update }) =>
      Promise.resolve({ id: 'p1', tenantId: T, customerId: 'c1', ...update }),
    ),
  });
  const db = {
    clinicalNote: model(),
    prescription: model(),
    visitRecord: model(),
    patientMedicalProfile: model(),
    clinicalRecordVersion: model(),
    clinicalAccessLog: model(),
    customer: { findFirst: jest.fn().mockResolvedValue({ id: 'c1' }) },
    tenant: { findUnique: jest.fn().mockResolvedValue({ businessType }) },
    notificationLog: model(),
    $executeRaw: jest.fn(),
    $transaction: jest.fn(),
  };
  db.$transaction.mockImplementation((fn: (tx: typeof db) => unknown) =>
    fn(db),
  );
  const visits = {
    findOne: jest
      .fn()
      .mockResolvedValue({ id: 'v1', customerId: 'c1', customer: {} }),
  };
  const service = new VisitClinicalService(db as never, visits as never);
  return { db, service };
}

const storedNote = {
  id: 'n1',
  tenantId: T,
  customerId: 'c1',
  visitId: 'v1',
  symptoms: 'Cough',
  vitals: { bp: '120/80' },
  diagnosis: 'Cold',
  plan: 'Rest',
  updatedAt: SAVED,
};

describe('clinical notes', () => {
  it('refuses a save based on an outdated copy, and returns the current one', async () => {
    const { db, service } = build();
    db.clinicalNote.findFirst.mockResolvedValue(storedNote);
    const save = service.saveClinicalNote(
      'v1',
      T,
      { symptoms: '', expectedUpdatedAt: '2026-12-01T09:00:00.000Z' },
      actor,
    );
    await expect(save).rejects.toBeInstanceOf(ConflictException);
    await expect(save).rejects.toMatchObject({
      response: { code: 'RECORD_CHANGED', current: { symptoms: 'Cough' } },
    });
    expect(db.clinicalNote.update).not.toHaveBeenCalled();
  });

  it('refuses a save from a screen that believed there was no note', async () => {
    const { db, service } = build();
    db.clinicalNote.findFirst.mockResolvedValue(storedNote);
    await expect(
      service.saveClinicalNote(
        'v1',
        T,
        { symptoms: '', expectedUpdatedAt: null },
        actor,
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('keeps the earlier version and leaves fields that were not sent alone', async () => {
    const { db, service } = build();
    db.clinicalNote.findFirst.mockResolvedValue(storedNote);
    await service.saveClinicalNote(
      'v1',
      T,
      { plan: 'Antibiotics', expectedUpdatedAt: SAVED.toISOString() },
      actor,
    );
    expect(db.clinicalRecordVersion.create.mock.calls[0][0].data).toMatchObject(
      {
        recordId: 'n1',
        recordType: 'CLINICAL_NOTE',
        authorUserId: 'doctor-1',
        snapshot: { symptoms: 'Cough', plan: 'Rest', diagnosis: 'Cold' },
      },
    );
    const { data } = db.clinicalNote.update.mock.calls[0][0];
    expect(data.plan).toBe('Antibiotics');
    expect(data.symptoms).toBeUndefined();
  });

  it('records who opened it, without the content', async () => {
    const { db, service } = build();
    db.clinicalNote.findFirst.mockResolvedValue(storedNote);
    await service.getClinicalNote('v1', T, actor);
    const { data } = db.clinicalAccessLog.create.mock.calls[0][0];
    expect(data).toMatchObject({ action: 'VIEW', userId: 'doctor-1' });
    expect(JSON.stringify(data)).not.toContain('Cough');
  });

  it('does not serve a note when the view cannot be recorded', async () => {
    const { db, service } = build();
    db.clinicalNote.findFirst.mockResolvedValue(storedNote);
    db.clinicalAccessLog.create.mockRejectedValue(new Error('db down'));
    await expect(service.getClinicalNote('v1', T, actor)).rejects.toThrow();
  });
});

describe('structured records', () => {
  it('hides every record of a healthcare visit from non-clinical staff', async () => {
    const { db, service } = build();
    db.visitRecord.findMany.mockResolvedValue([
      { ...storedNote, templateKey: 'general_note', data: {} },
    ]);
    await expect(service.getVisitRecords('v1', T, false)).resolves.toEqual([]);
    await expect(
      service.upsertVisitRecord('v1', T, 'general_note', {}, false, actor),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('lets a repair shop use its own forms', async () => {
    const { db, service } = build('AUTO_REPAIR');
    await service.upsertVisitRecord(
      'v1',
      T,
      'inspection',
      { data: { tyres: 'ok' } },
      false,
      {},
    );
    expect(db.visitRecord.create).toHaveBeenCalled();
    expect(db.clinicalAccessLog.create).not.toHaveBeenCalled();
  });
});

describe('medical profile', () => {
  it('a save that only changes notes cannot drop an allergy', async () => {
    const { db, service } = build();
    db.patientMedicalProfile.findFirst.mockResolvedValue({
      id: 'p1',
      tenantId: T,
      customerId: 'c1',
      knownAllergies: ['Latex'],
      chronicConditions: [],
      details: { allergies: ['Penicillin'] },
      updatedAt: SAVED,
    });
    await service.saveMedicalProfile('c1', T, { notes: 'x' }, actor);
    const { details } = db.patientMedicalProfile.upsert.mock.calls[0][0].update;
    expect(details.allergies).toEqual(['Latex', 'Penicillin']);
  });
});

it('does not send a prescription without the patient having agreed', async () => {
  const { db, service } = build();
  await expect(service.sendPrescription('v1', T, false)).rejects.toThrow(
    /agreed/,
  );
  expect(db.prescription.findFirst).not.toHaveBeenCalled();
});
