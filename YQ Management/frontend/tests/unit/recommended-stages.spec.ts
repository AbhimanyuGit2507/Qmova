import { expect, test } from '@playwright/test';
import { BUSINESS_CATALOG } from '../../../backend/src/service-flow/business-catalog';
import { INDUSTRY_TEMPLATES } from '../../../backend/src/service-flow/industry-templates';
import { recommendStages } from '../../src/lib/recommended-stages';

const recommend = (businessType: string | null | undefined, serviceName = 'My service') =>
  recommendStages({ businessType, serviceName, catalog: BUSINESS_CATALOG, templates: INDUSTRY_TEMPLATES });

test('every business type on the list gets its own stages', () => {
  for (const type of BUSINESS_CATALOG.flatMap((i) => i.subTypes)) {
    const got = recommend(type.key);
    expect([type.key, got?.templateKey, got?.reason]).toEqual([
      type.key,
      type.flowTemplateKey,
      `Fits your business: ${type.name}`,
    ]);
  }
});

test('ticks only the stages that service goes through', () => {
  expect(recommend('auto_repair_shop', 'diagnostic check ')?.stages).toEqual([
    'Vehicle check-in',
    'Diagnosis and quote',
    'Work on the car',
    'Ready for collection',
  ]);
  // A name of the owner's own gets the usual stages of the trade.
  expect(recommend('auto_repair_shop', 'Gearbox')?.stages).toContain('Quality check');
  expect(recommend('hair_salon', 'Something new')?.stages).toBeUndefined();
});

test('"Other" at sign-up saves the industry, or what the owner typed', () => {
  for (const industry of BUSINESS_CATALOG) {
    expect([industry.key, recommend(industry.key)?.templateKey]).toEqual([
      industry.key,
      industry.subTypes[0].flowTemplateKey,
    ]);
  }
  const typed: [string, string | undefined][] = [
    ['Mobile car wash', 'automotive_and_mechanical'],
    ['Barber & Sons', 'beauty_and_wellness'],
    ['Smile Dental', 'healthcare'],
    ['Home affairs', 'government_and_civic'],
    ['Conference hotel', 'hospitality_and_accommodation'],
    ['Personal training', 'fitness_and_recreation'],
    ['Nursing home', undefined],
    ['Phone repairs', 'device_repair'],
    ['collaboration space', undefined],
  ];
  for (const [type, key] of typed) expect([type, recommend(type)?.templateKey]).toEqual([type, key]);
});

test('a business that has not said what it does is read from the service name, if that is clear', () => {
  for (const type of ['general', null, undefined, 'other', 'general_service']) {
    expect(recommend(type, 'Diagnostic Check')).toMatchObject({
      templateKey: 'automotive_and_mechanical',
      reason: 'Fits a service called Diagnostic Check',
    });
    expect(recommend(type, 'Teeth Cleaning')?.templateKey).toBe('healthcare');
    // Cars, patients and computers are all diagnosed.
    expect(recommend(type, 'Diagnostics')).toBeNull();
    expect(recommend(type, 'Consultation')).toBeNull();
    expect(recommend(type, '')).toBeNull();
  }
});

test('nothing is recommended when its template is not there', () => {
  expect(
    recommendStages({ businessType: 'dental_clinic', serviceName: 'X', catalog: BUSINESS_CATALOG, templates: [] }),
  ).toBeNull();
});
