import test from 'node:test';
import assert from 'node:assert/strict';
import { CUSTOMER_MESSAGES, MATRIX_EVENTS, isMessageOn, setMessage } from '../../src/lib/customer-messages.ts';

const reminder = CUSTOMER_MESSAGES.find((m) => m.id === 'reminder')!;

test('every simple message maps to known matrix events', () => {
  const ids = new Set(MATRIX_EVENTS.map((e) => e.id));
  for (const m of CUSTOMER_MESSAGES) for (const op of m.ops) assert.ok(ids.has(op), op);
});

test('switching off clears outbound channels of every mapped event, keeps the rest', () => {
  const saved = { OP_11: { channels: { whatsapp: false } } };
  assert.equal(isMessageOn(saved, reminder), true);
  const off = setMessage(saved, reminder, false);
  assert.equal(Object.keys(off).length, 16, 'whole map is sent');
  for (const op of ['OP_03', 'OP_04']) {
    assert.deepEqual(
      [off[op].channels.webPush, off[op].channels.email, off[op].channels.whatsapp, off[op].channels.sms],
      [false, false, false, false],
    );
  }
  assert.equal(off.OP_11.channels.whatsapp, false, 'other saved choices survive');
  assert.equal(isMessageOn(off, reminder), false);
  const on = setMessage(off, reminder, true);
  assert.equal(on.OP_03.channels.email, true);
  assert.equal(isMessageOn(on, reminder), true);
});
