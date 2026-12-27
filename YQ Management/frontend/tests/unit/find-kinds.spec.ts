import { test, expect } from '@playwright/test';
import { INDUSTRY_PACKS } from '../../src/content/industries';
import { findKinds, type Trade } from '../../src/content/industries/find';

const trades: Trade[] = INDUSTRY_PACKS.map((p) => ({ slug: p.slug, name: p.navName, photo: p.card, kinds: p.kinds.items }));

test('a visitor finds their business by its name, its trade or a step', () => {
  const names = (q: string) => findKinds(trades, q).flatMap((t) => t.kinds.map((k) => k.name));
  expect(names('barber')).toContain('Barbershop');
  expect(names('X-RAY')).toContain('Dental practice');
  expect(findKinds(trades, 'pharmacy').map((t) => t.slug)).toEqual(['hospitals', 'retail']);
  expect(findKinds(trades, '  ')).toHaveLength(8);
  expect(names('submarine dealer')).toEqual([]);
});
