import test from 'node:test';
import assert from 'node:assert/strict';
import { CUSTOMER_MESSAGES, MESSAGE_GROUPS, messageChannels, ownMessageWords, standardWording } from '@yq/shared';

const events = CUSTOMER_MESSAGES.map((m) => m.event);

test('every message has its place on the page and is on for every channel until switched off', () => {
  assert.equal(new Set(events).size, events.length);
  for (const m of CUSTOMER_MESSAGES) {
    assert.ok(MESSAGE_GROUPS.some((g) => g.id === m.group), m.event);
    assert.deepEqual(messageChannels({}, m.event), { webPush: true, email: true, whatsapp: true, sms: false }, m.event);
  }
});

test('one switch changes one message', () => {
  // "Cancelled" had no switch of its own before and follows "Missed" until it is used.
  for (const off of events) {
    const config = {
      eventOverrides: { VISIT_CANCELLED: { channels: {} }, [off]: { channels: { whatsapp: false } } },
    };
    for (const event of events)
      assert.equal(messageChannels(config, event).whatsapp, event !== off, `${off} -> ${event}`);
  }
  const old = { eventOverrides: { VISIT_MISSED: { channels: { whatsapp: false } } } };
  assert.equal(messageChannels(old, 'VISIT_CANCELLED').whatsapp, false);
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

test('only what the owner changed is saved', () => {
  for (const m of CUSTOMER_MESSAGES) assert.deepEqual(ownMessageWords(m, standardWording(m)), {}, m.event);
  const [booked] = CUSTOMER_MESSAGES;
  assert.deepEqual(ownMessageWords(booked, { ...standardWording(booked), whatsapp: ' See you!\r\nBye ', alertTitle: '' }), {
    whatsapp: 'See you!\nBye',
  });
});
