import { test, expect } from '@playwright/test';
import {
  changeStageType,
  emptyDraft,
  stageToDraft,
  validateStageDraft,
} from '../../src/lib/journey-stage';
import type { JourneyStep, StageDraft } from '../../src/types/journey';

function valid(overrides: Partial<StageDraft> = {}): StageDraft {
  return { ...emptyDraft('SERVICE'), name: 'Consultation', ...overrides };
}

test.describe('validateStageDraft', () => {
  test('requires a name', () => {
    const r = validateStageDraft(valid({ name: '   ' }));
    expect(r.ok).toBe(false);
    expect(r.errors.name).toBeTruthy();
  });

  test('builds a dto and drops empty optional fields', () => {
    const r = validateStageDraft(valid({ expectedDuration: '15' }), 3);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.dto).toMatchObject({ name: 'Consultation', type: 'SERVICE', expectedDuration: 15, stepOrder: 3 });
    expect(r.dto.description).toBeNull();
    expect(r.dto).not.toHaveProperty('entitlementUnit');
  });

  test('rejects non-integer and out-of-range numbers', () => {
    const r = validateStageDraft(
      valid({ expectedDuration: '1.5', expiresAfterHours: '0' }),
    );
    expect(r.ok).toBe(false);
    expect(Object.keys(r.errors).sort()).toEqual(['expectedDuration', 'expiresAfterHours']);
  });

  test('flags duplicate outcomes', () => {
    const r = validateStageDraft(valid({ outcomeOptions: ['Pass', 'pass'] }));
    expect(r.errors.outcomeOptions).toBeTruthy();
  });

  test('needs a delivery channel when customer notification is on', () => {
    const base = valid({ notifyCustomerOnActivation: true });
    base.notificationRules = {
      channelsEnabled: { webPush: false, email: false, whatsapp: false },
    };
    expect(validateStageDraft(base).errors['notification.channels']).toBeTruthy();
  });
});

test.describe('typed config per stage type', () => {
  test('COLLECTION: form-question rule needs a field; fixed needs units >= 1', () => {
    const d = changeStageType(valid(), 'COLLECTION');
    if (d.config.type !== 'COLLECTION') throw new Error('type');
    const bad: StageDraft = {
      ...d,
      config: { ...d.config, rule: { mode: 'formField', field: ' ', fallback: '1' } },
    };
    expect(validateStageDraft(bad).errors['config.field']).toBeTruthy();
    const zero: StageDraft = { ...d, config: { ...d.config, rule: { mode: 'fixed', units: '0' } } };
    expect(validateStageDraft(zero).errors['config.units']).toBeTruthy();
  });

  test('COLLECTION: unlimited disables double-redemption guard', () => {
    const d = changeStageType(valid(), 'COLLECTION');
    if (d.config.type !== 'COLLECTION') throw new Error('type');
    const r = validateStageDraft({ ...d, config: { ...d.config, rule: { mode: 'unlimited' } } });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.dto).toMatchObject({ entitlementFormula: 'unlimited', preventDoubleRedemption: false });
      expect(r.dto).not.toHaveProperty('entitlementFixed');
    }
  });

  test('ORDER: validates every item and converts price to cents', () => {
    const d = changeStageType(valid(), 'ORDER');
    if (d.config.type !== 'ORDER') throw new Error('type');
    const item = { id: 'a', name: '', category: '', price: 'abc', currency: 'ZAR', maxQty: '0', isAvailable: true };
    const bad = validateStageDraft({ ...d, config: { ...d.config, items: [item] } });
    expect(bad.errors['config.items.0.name']).toBeTruthy();
    expect(bad.errors['config.items.0.price']).toBeTruthy();
    expect(bad.errors['config.items.0.maxQty']).toBeTruthy();
    const ok = validateStageDraft({
      ...d,
      config: { ...d.config, items: [{ ...item, name: 'Tea', price: '12.50', maxQty: '3' }] },
    });
    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.dto.orderItems).toEqual([
        { id: 'a', name: 'Tea', category: undefined, unitPrice: 1250, currency: 'ZAR', maxQty: 3, isAvailable: true },
      ]);
    }
  });

  test('type-specific settings are only sent for their own type', () => {
    const r = validateStageDraft(valid());
    expect(r.ok).toBe(true);
    if (r.ok) {
      for (const k of ['orderItems', 'orderMultiSelect', 'entitlementFormula', 'allowPartialRedemption', 'formConfig']) {
        expect(r.dto).not.toHaveProperty(k);
      }
    }
  });

  test('changing type resets the config of the old type', () => {
    const order = changeStageType(valid(), 'ORDER');
    expect(order.config.type).toBe('ORDER');
    expect(changeStageType(order, 'SERVICE').config).toEqual({ type: 'SERVICE' });
  });
});

test.describe('stageToDraft round trip', () => {
  const step: JourneyStep = {
    id: 's1',
    name: 'Pickup',
    type: 'COLLECTION',
    stepOrder: 2,
    entitlementUnit: 'Meal',
    entitlementFormula: 'formField:portions',
    entitlementFixed: 2,
    stepPrice: 1250,
    customerView: { title: 'Collect here' },
    locationDescription: 'Hall B',
  };

  test('keeps the saved values when nothing is edited', () => {
    const r = validateStageDraft(stageToDraft(step));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.dto).toMatchObject({
      entitlementUnit: 'Meal',
      entitlementFormula: 'formField:portions',
      entitlementFixed: 2,
      stepPrice: 1250,
      customerView: { title: 'Collect here', locationHint: 'Hall B' },
    });
  });

  test('an emptied field replaces the saved one', () => {
    const r = validateStageDraft({
      ...stageToDraft({ ...step, customerInstruction: 'Old text', roomNumber: '4', expectedDuration: 10 }),
      customerInstruction: '',
      roomNumber: '',
      expectedDuration: '',
      stepPrice: '',
    });
    expect(r.dto).toMatchObject({
      customerInstruction: null,
      roomNumber: null,
      expectedDuration: null,
      stepPrice: null,
    });
  });

  test('messages reach the customer on every channel once they are switched on', () => {
    const all = { webPush: true, email: true, whatsapp: true };
    const never = { channelsEnabled: { webPush: true, email: false, whatsapp: false } };
    expect(emptyDraft().notificationRules.channelsEnabled).toEqual(all);
    expect(stageToDraft({ ...step, notificationRules: never }).notificationRules.channelsEnabled).toEqual(all);
    const chosen = stageToDraft({ ...step, notifyCustomerOnActivation: true, notificationRules: never });
    expect(chosen.notificationRules.channelsEnabled).toMatchObject({ email: false, whatsapp: false });
    expect(emptyDraft('FORM').notifyCustomerOnActivation).toBe(true);
  });

  test('a ticket button needs a name and a web address', () => {
    const withButton = (ctaLabel: string, ctaUrl: string) =>
      validateStageDraft(valid({ customerView: { ctaLabel, ctaUrl } }));
    expect(withButton('Menu', 'example.com/menu').dto?.customerView).toMatchObject({ ctaUrl: 'https://example.com/menu' });
    expect(withButton('Menu', '').errors['customerView.ctaUrl']).toBeTruthy();
    expect(withButton('Menu', 'not a link').errors['customerView.ctaUrl']).toBeTruthy();
  });

  test('legacy metadata.* formulas are preserved', () => {
    const r = validateStageDraft(stageToDraft({ ...step, entitlementFormula: 'metadata.guests' }));
    expect(r.ok && r.dto.entitlementFormula).toBe('metadata.guests');
  });
});
