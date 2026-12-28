import {
  deskFor,
  isKnownBusinessType,
  resolveCanonicalIndustry,
} from '@yq/shared';
import { isHealthcareBusiness } from '../../common/privacy.util';
import { BUSINESS_CATALOG, startingStages } from '../business-catalog';
import { getTemplate, INDUSTRY_TEMPLATES } from '../industry-templates';

const types = BUSINESS_CATALOG.flatMap((i) => i.subTypes);

describe('business types', () => {
  it.each(types.map((t) => [t.key, t]))(
    '%s has its own desk, stages and a first service',
    (key, type) => {
      expect(isKnownBusinessType(key)).toBe(true);
      expect(
        INDUSTRY_TEMPLATES.some((t) => t.key === type.flowTemplateKey),
      ).toBe(true);
      expect(type.services.length).toBeGreaterThan(0);
    },
  );

  it('gives healthcare types, and only those, the medical desk', () => {
    for (const { key } of types) {
      expect([key, resolveCanonicalIndustry(key).id === 'healthcare']).toEqual([
        key,
        isHealthcareBusiness(key),
      ]);
    }
  });

  it.each([
    ['barbershop', 'salon'],
    ['Barber & Sons', 'salon'],
    ['student_services', 'general'],
    ['general_practice', 'healthcare'],
    ['mobile car wash', 'repair'],
    ['collaboration space', 'general'],
    [null, 'general'],
  ])('reads %s as %s', (raw, id) => {
    expect(resolveCanonicalIndustry(raw).id).toBe(id);
  });

  it('picks a desk by job title', () => {
    const clinic = resolveCanonicalIndustry('general_practice');
    expect(deskFor(clinic, 'Senior Nurse').id).toBe('nurse');
    expect(deskFor(clinic, 'Doctor').id).toBe('doctor');
    expect(deskFor(clinic, null).id).toBe('doctor');
  });

  it('only starts a service with stages its template has', () => {
    for (const { key, flowTemplateKey, services, stages } of types) {
      const names = getTemplate(flowTemplateKey)!.steps.map((s) => s.name);
      for (const used of [stages, ...services.map((s) => s.stages)]) {
        expect([
          key,
          (used ?? []).filter((name) => !names.includes(name)),
        ]).toEqual([key, []]);
      }
    }
  });

  /** Every kind of business our public industry pages say has a ready-made setup. */
  it.each([
    'optometrist',
    'veterinary_clinic',
    'device_repair',
    'phone_store',
    'festival_concert',
    'gala_staff_event',
    'credit_lender',
    'municipal_office',
    'skin_brow_studio',
    'food_truck',
    'guest_house',
  ])('offers %s at sign-up', (key) => {
    expect(types.map((t) => t.key)).toContain(key);
  });

  it('gives a phone repair and an eye test stages of their own', () => {
    expect(startingStages('device_repair', 'Screen')?.stages).toEqual([
      'Book in the device',
      'Check and quote',
      'Repair',
      'Ready to collect',
    ]);
    expect(startingStages('optometrist', 'Eye Test & Glasses')?.stages).toEqual(
      ['Eye test', 'Choose frames', 'Glasses ready'],
    );
    expect(startingStages('optometrist', 'Eye Test')).toBeNull();
  });

  it('has no two types with the same key or name', () => {
    for (const of of [types.map((t) => t.key), types.map((t) => t.name)])
      expect(new Set(of).size).toBe(of.length);
  });

  it('gives a haircut one stop and a car service its stages', () => {
    expect(startingStages('barbershop', 'Haircut')).toBeNull();
    expect(
      startingStages('auto_repair_shop', 'Scheduled Maintenance')?.stages,
    ).toEqual([
      'Vehicle check-in',
      'Work on the car',
      'Quality check',
      'Ready for collection',
    ]);
    // A name of the owner's own gets the usual stages of the trade.
    expect(startingStages('auto_repair_shop', 'Gearbox')?.stages).toContain(
      'Diagnosis and quote',
    );
    expect(startingStages('my own type', 'Anything')).toBeNull();
  });

  it('sends results only to stages of the same template', () => {
    for (const { key, steps } of INDUSTRY_TEMPLATES) {
      const names = steps.map((s) => s.name);
      for (const step of steps) {
        for (const [result, target] of Object.entries(step.goTo ?? {})) {
          expect([key, step.outcomeOptions]).toEqual([
            key,
            expect.arrayContaining([result]),
          ]);
          expect(names).toContain(target);
        }
      }
    }
  });
});
