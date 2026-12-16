import { test, expect } from '@playwright/test';
import { extraServices } from '../../src/components/onboarding/extra-offerings';

test('extra offerings skip blank rows, default the duration and stop at four', () => {
  const rows = [
    { name: ' Beard trim ', durationMins: '20' },
    { name: '', durationMins: '30' },
    { name: 'Colour', durationMins: 'abc' },
    ...['C', 'D', 'E'].map((name) => ({ name, durationMins: '15' })),
  ];
  expect(extraServices(rows)).toEqual([
    { name: 'Beard trim', expectedDuration: 20 },
    { name: 'Colour', expectedDuration: 30 },
    { name: 'C', expectedDuration: 15 },
    { name: 'D', expectedDuration: 15 },
  ]);
});
