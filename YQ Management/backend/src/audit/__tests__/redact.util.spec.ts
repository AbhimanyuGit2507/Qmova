import { redactForAudit } from '../redact.util';

describe('redactForAudit', () => {
  it('redacts credentials at any depth', () => {
    const out = redactForAudit({
      id: 'a1',
      tenant: {
        name: 'Clinic',
        aiConfig: { apiKey: 'sk-live' },
        metaCloudToken: 'EAAB',
        nested: { deeper: { password: 'hunter2' } },
      },
    }) as any;
    expect(out.id).toBe('a1');
    expect(out.tenant.name).toBe('Clinic');
    expect(out.tenant.aiConfig.apiKey).toBe('[REDACTED]');
    expect(out.tenant.metaCloudToken).toBe('[REDACTED]');
    expect(out.tenant.nested.deeper.password).toBe('[REDACTED]');
  });

  it('redacts clinical content and payment details', () => {
    const out = redactForAudit({
      symptoms: 'cough',
      diagnosis: 'flu',
      medications: [{ name: 'x' }],
      cardNumber: '4242',
      note: 'fine',
    }) as any;
    expect(out.symptoms).toBe('[REDACTED]');
    expect(out.diagnosis).toBe('[REDACTED]');
    expect(out.medications).toBe('[REDACTED]');
    expect(out.cardNumber).toBe('[REDACTED]');
    // Free-text notes routinely hold patient details.
    expect(out.note).toBe('[REDACTED]');
  });

  it('caps long strings, wide arrays and total size', () => {
    const long = redactForAudit({ text: 'a'.repeat(2000) }) as any;
    expect(long.text.length).toBeLessThan(600);

    const arr = redactForAudit({
      rows: Array.from({ length: 100 }, (_, i) => i),
    }) as any;
    expect(arr.rows).toHaveLength(21);

    const big = redactForAudit(
      Object.fromEntries(
        Array.from({ length: 60 }, (_, i) => [`k${i}`, 'x'.repeat(400)]),
      ),
    ) as any;
    expect(big.truncated).toBe(true);
  });

  it('passes null, primitives and dates through', () => {
    expect(redactForAudit(null)).toBeNull();
    expect(redactForAudit(5)).toBe(5);
    expect(redactForAudit({ at: new Date('2026-01-01T00:00:00Z') })).toEqual({
      at: '2026-01-01T00:00:00.000Z',
    });
  });
});
