import {
  COPILOT_SETTINGS_REGISTRY,
  getAtPath,
  searchSettingsRegistry,
  setAtPath,
  validateSettingValue,
} from '@yq/shared';
import { isDraftUndoable } from '../drafts/drafts.service';

describe('COPILOT_SETTINGS_REGISTRY', () => {
  it('has unique keys and valid UI hrefs', () => {
    const keys = COPILOT_SETTINGS_REGISTRY.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const s of COPILOT_SETTINGS_REGISTRY) {
      expect(s.uiHref.startsWith('/dashboard/')).toBe(true);
    }
  });

  it('finds quiet hours semantically from natural phrasing', () => {
    const hits = searchSettingsRegistry('stop texting patients at night');
    expect(hits.some((h) => h.key.includes('quietHours'))).toBe(true);
  });

  it('finds TV privacy mode from natural phrasing', () => {
    const hits = searchSettingsRegistry('hide names on lobby tv');
    expect(hits[0]?.key).toBe('experience.tvPrivacyMode');
  });

  it('finds tax/GST rate semantically', () => {
    const hits = searchSettingsRegistry('change my gst rate');
    expect(hits.some((h) => h.key === 'tax.defaultTaxRate')).toBe(true);
  });

  it('blocks edits to UI_ONLY_SECRET settings', () => {
    const secret = COPILOT_SETTINGS_REGISTRY.find(
      (s) => s.key === 'secrets.whatsappMetaToken',
    )!;
    const res = validateSettingValue(secret, 'abc');
    expect(res.ok).toBe(false);
  });

  it('validates time, enum, color, and number bounds cleanly', () => {
    const start = COPILOT_SETTINGS_REGISTRY.find(
      (s) => s.key === 'branch.quietHours.start',
    )!;
    expect(validateSettingValue(start, '21:30')).toEqual({
      ok: true,
      value: '21:30',
    });
    expect(validateSettingValue(start, '25:00').ok).toBe(false);

    const tv = COPILOT_SETTINGS_REGISTRY.find(
      (s) => s.key === 'experience.tvPrivacyMode',
    )!;
    expect(validateSettingValue(tv, 'TICKET_ONLY')).toEqual({
      ok: true,
      value: 'TICKET_ONLY',
    });
    expect(validateSettingValue(tv, 'INVALID').ok).toBe(false);

    const color = COPILOT_SETTINGS_REGISTRY.find(
      (s) => s.key === 'experience.branding.primaryColor',
    )!;
    expect(validateSettingValue(color, '#ff00aa')).toEqual({
      ok: true,
      value: '#FF00AA',
    });
    expect(validateSettingValue(color, 'red').ok).toBe(false);

    const tax = COPILOT_SETTINGS_REGISTRY.find(
      (s) => s.key === 'tax.defaultTaxRate',
    )!;
    expect(validateSettingValue(tax, 18)).toEqual({ ok: true, value: 18 });
    expect(validateSettingValue(tax, 150).ok).toBe(false);
  });

  it('handles nested dot-path reads/writes immutably', () => {
    const orig = { communicationConfig: { quietHours: { enabled: false } } };
    const next = setAtPath(
      orig,
      'communicationConfig.quietHours.enabled',
      true,
    );
    expect(getAtPath(orig, 'communicationConfig.quietHours.enabled')).toBe(
      false,
    );
    expect(getAtPath(next, 'communicationConfig.quietHours.enabled')).toBe(
      true,
    );
  });

  it('reports undoable draft types accurately', () => {
    expect(isDraftUndoable('settings_batch')).toBe(true);
    expect(isDraftUndoable('whatsapp_template')).toBe(true);
    expect(isDraftUndoable('service')).toBe(true);
    expect(isDraftUndoable('location')).toBe(true);
    expect(isDraftUndoable('catalog')).toBe(false);
  });
});
