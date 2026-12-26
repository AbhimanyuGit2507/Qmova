import test from 'node:test';
import assert from 'node:assert/strict';
import { draftFromLocation, draftToPayload } from '../../src/lib/location-draft.ts';
import { getSettingsStatus } from '../../src/lib/settings-status.ts';

test('branch save keeps communication keys the form does not show', () => {
  const loc = {
    id: 'l1',
    name: 'Sandton',
    timezone: 'Africa/Johannesburg',
    communicationConfig: {
      eventOverrides: { OP_01: { whatsapp: false } },
      channelsEnabled: { sms: true, liveSocket: true, whatsapp: true },
      quietHours: { enabled: false, extra: 1 },
    },
  };
  const draft = { ...draftFromLocation(loc), commWhatsApp: false, quietHoursEnabled: true };
  const body = draftToPayload(draft, loc);
  assert.deepEqual(body.communicationConfig.eventOverrides, { OP_01: { whatsapp: false } });
  assert.equal(body.communicationConfig.channelsEnabled.sms, true);
  assert.equal(body.communicationConfig.channelsEnabled.whatsapp, false);
  assert.equal(body.communicationConfig.quietHours.enabled, true);
  assert.equal((body.communicationConfig.quietHours as Record<string, unknown>).extra, 1);
  assert.equal(body.slug, 'sandton');
});

test('old per-day hours convert to slots', () => {
  const d = draftFromLocation({ businessHours: { Monday: { start: '08:00', end: '12:00' }, sunday: { closed: true } } });
  assert.deepEqual(d.businessHours.monday, [{ start: '08:00', end: '12:00' }]);
  assert.deepEqual(d.businessHours.sunday, []);
});

test('hub status pills', () => {
  const href = '/dashboard/settings/branch?tab=checkin';
  assert.equal(getSettingsStatus(href, {}), null);
  assert.equal(getSettingsStatus(href, { tenant: { customerExperience: { geolocation: { enforceCheckinRadius: true } } } }), 'Active');
  assert.equal(getSettingsStatus('/dashboard/settings/branch?tab=messages', { location: { communicationConfig: null } }), 'Off');
  assert.equal(getSettingsStatus('/dashboard/settings/billing', { tenant: {} }), null);
});

test('smart rules: only stopping walk-ins starts on, round-trip through the payload, status pill', () => {
  const draft = draftFromLocation({ name: 'A' });
  assert.equal(draft.ruleAutoQueue, false);
  assert.equal(draft.ruleStopWalkIns, true);
  assert.equal(draft.ruleCompleteOnCallNext, false);
  const payload = draftToPayload({ ...draft, ruleStopWalkIns: false });
  assert.deepEqual(payload.smartRules, {
    autoQueueBeforeStart: false,
    stopWalkInsPastClosing: false,
    completeOnCallNext: false,
  });
  assert.equal(draftFromLocation({ smartRules: payload.smartRules }).ruleStopWalkIns, false);
  assert.equal(getSettingsStatus('/dashboard/settings/branch?tab=rules', { location: { smartRules: null } }), 'Active');
  assert.equal(
    getSettingsStatus('/dashboard/settings/branch?tab=rules', { location: { smartRules: payload.smartRules } }),
    'Off',
  );
});
