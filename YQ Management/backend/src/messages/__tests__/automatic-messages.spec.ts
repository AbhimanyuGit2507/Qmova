import { mergeAutomatic } from '../automatic-messages';

const at = (minute: number) =>
  new Date(`2026-12-24T10:${String(minute).padStart(2, '0')}:00Z`);
const message = (over: object) =>
  ({
    id: 'm',
    body: 'Hi',
    sender: 'CUSTOMER',
    createdAt: at(5),
    ...over,
  }) as any;
const sent = (over: object) =>
  ({
    id: 'o',
    eventType: 'TICKET_CALLED',
    body: 'Please come in',
    status: 'SENT',
    sentAt: null,
    createdAt: at(10),
    providerMessageId: 'wa-1',
    ...over,
  }) as any;

describe('the whole WhatsApp conversation', () => {
  it('puts what Qmova sent in between what people wrote', () => {
    const all = mergeAutomatic(
      [message({}), message({ id: 'm2', createdAt: at(20) })],
      [sent({})],
      [],
    );
    expect(all.map((m) => m.id)).toEqual(['m', 'sent-o', 'm2']);
    expect(all[1]).toMatchObject({
      sender: 'SYSTEM',
      automatedType: 'TICKET_CALLED',
      status: 'SENT',
    });
  });

  it('shows a message once when WhatsApp gave it back to us', () => {
    const back = message({ id: 'back', sender: 'MANAGER', whatsappId: 'wa-1' });
    const copy = message({
      id: 'copy',
      sender: 'SYSTEM',
      body: 'Please come in',
      createdAt: at(11),
    });
    for (const m of [back, copy]) {
      const all = mergeAutomatic([m], [sent({})], []);
      expect(all).toHaveLength(1);
      expect(all[0].automatedType).toBe('TICKET_CALLED');
    }
  });

  it('leaves out answers and private codes', () => {
    const none = ['REPLY', 'VERIFICATION_CODE'].map((eventType) =>
      sent({ eventType }),
    );
    expect(mergeAutomatic([], none, [])).toEqual([]);
  });

  it('says when a message did not arrive', () => {
    const [m] = mergeAutomatic([], [sent({ status: 'FAILED' })], []);
    expect(m.status).toBe('FAILED');
  });
});
