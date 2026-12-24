import test from 'node:test';
import assert from 'node:assert/strict';
import { messageChannels } from '@yq/shared';
import { LIFECYCLE_MESSAGE_DEFS, MESSAGE_DETAILS } from '../../src/lib/customer-messages.ts';

test('every message is on for WhatsApp, email and phone alerts until switched off', () => {
  for (const def of LIFECYCLE_MESSAGE_DEFS) {
    const ch = messageChannels({}, def.templateKey);
    assert.deepEqual(ch, { webPush: true, email: true, whatsapp: true, sms: false }, def.templateKey);
  }
});

test('one switch changes one message', () => {
  for (const off of LIFECYCLE_MESSAGE_DEFS) {
    const config = { eventOverrides: { [off.templateKey]: { channels: { whatsapp: false } } } };
    for (const def of LIFECYCLE_MESSAGE_DEFS) {
      assert.equal(messageChannels(config, def.templateKey).whatsapp, def !== off, `${off.id} -> ${def.id}`);
    }
  }
});

test('a choice made when messages were switched in groups still counts', () => {
  const config = { eventOverrides: { OP_15: { channels: { whatsapp: false } } } };
  assert.equal(messageChannels(config, 'INVOICE_RECEIPT').whatsapp, false);
  assert.equal(messageChannels(config, 'VISIT_COMPLETED_REVIEW').whatsapp, false);
  const changed = { eventOverrides: { ...config.eventOverrides, INVOICE_RECEIPT: { channels: { whatsapp: true } } } };
  assert.equal(messageChannels(changed, 'INVOICE_RECEIPT').whatsapp, true);
  assert.equal(messageChannels(changed, 'VISIT_COMPLETED_REVIEW').whatsapp, false);
});

test('messages without their own row follow the row they belong to', () => {
  const config = { eventOverrides: { STAGE_TRANSITION: { channels: { whatsapp: false } } } };
  assert.equal(messageChannels(config, 'VISIT_STARTED').whatsapp, false);
});

test('every detail offered in the editor has a plain name', () => {
  for (const def of LIFECYCLE_MESSAGE_DEFS)
    for (const token of def.recommendedVars) assert.ok(MESSAGE_DETAILS[token], token);
});
