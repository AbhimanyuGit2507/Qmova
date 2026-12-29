import {
  deskFor,
  isKnownBusinessType,
  resolveCanonicalIndustry,
} from '@yq/shared';
import { isHealthcareBusiness } from '../../common/privacy.util';
import { planFromTemplate } from '../../onboarding/setup/template-plan';
import { BUSINESS_CATALOG } from '../business-catalog';
import { getTemplate, INDUSTRY_TEMPLATES } from '../industry-templates';

const types = BUSINESS_CATALOG.flatMap((i) => i.subTypes);

/** The steps somebody gets who picks this ready-made service at sign-up. */
const stagesOf = (type: string, service: string) =>
  planFromTemplate(type)
    ?.services.find((s) => s.name === service)
    ?.stages.map((s) => s.name);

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
    expect(stagesOf('device_repair', 'Fault Finding & Repair')).toEqual([
      'Book in the device',
      'Check and quote',
      'Repair',
      'Ready to collect',
    ]);
    expect(stagesOf('optometrist', 'Eye Test & Glasses')).toEqual([
      'Eye test',
      'Choose frames',
      'Glasses ready',
    ]);
    expect(stagesOf('optometrist', 'Eye Test')).toEqual([]);
  });

  it('keeps ready-made stages under the South African names', () => {
    expect(
      stagesOf('licensing_center', 'Driving Licence Renewal'),
    ).toHaveLength(3);
  });

  it('has no two types with the same key or name', () => {
    for (const of of [types.map((t) => t.key), types.map((t) => t.name)])
      expect(new Set(of).size).toBe(of.length);
  });

  it('gives a haircut one stop and a car service its stages', () => {
    expect(stagesOf('barbershop', 'Haircut')).toEqual([]);
    expect(stagesOf('auto_repair_shop', 'Scheduled Maintenance')).toEqual([
      'Vehicle check-in',
      'Work on the car',
      'Quality check',
      'Ready for collection',
    ]);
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
