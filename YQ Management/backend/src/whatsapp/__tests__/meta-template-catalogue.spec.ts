import {
  META_TEMPLATE_CATALOGUE,
  buildCreatePayload,
  buildSendComponents,
  classifyText,
  templatesForEvent,
} from '../meta-template-catalogue';
import { explainMetaError, metaGraphUrl } from '../meta-graph';

describe('Meta template catalogue', () => {
  const utilities = META_TEMPLATE_CATALOGUE.filter(
    (t) => t.category === 'UTILITY',
  );

  it('meets Meta naming, length and variable placement rules', () => {
    const names = META_TEMPLATE_CATALOGUE.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const t of utilities) {
      expect(t.name).toMatch(/^[a-z0-9_]{1,512}$/);
      expect(t.body.length).toBeLessThanOrEqual(1024);
      expect(t.body).not.toMatch(/^\s*\{\{/);
      expect(t.body).not.toMatch(/\}\}[\s.,!?]*$/);
      expect(t.body).not.toMatch(/\}\}\s*\{\{/);
    }
  });

  it('never names the service, stage or reason, and fits any industry', () => {
    for (const t of utilities) {
      expect(t.body).not.toMatch(
        /patient|clinic|doctor|health|consultation|\{\{(service|stage|step|reason)/i,
      );
    }
  });

  it('submits an example for every variable', () => {
    for (const t of utilities) {
      const payload = JSON.parse(JSON.stringify(buildCreatePayload(t)));
      const body = payload.components[0];
      const examples = body.example.body_text_named_params;
      expect(payload.category).toBe('UTILITY');
      expect(examples.map((e: { param_name: string }) => e.param_name)).toEqual(
        t.params,
      );
      expect(examples.every((e: { example: string }) => e.example)).toBe(true);
    }
  });

  it('sends real values, cleaned of the characters Meta rejects', () => {
    const [called] = templatesForEvent('TICKET_CALLED');
    expect(
      buildSendComponents(called, {
        customer_name: 'Thabo\n Nkosi',
        business: 'Acme',
        ticket: 'A-1',
        room: 'Room 4',
      }),
    ).toEqual([
      {
        type: 'body',
        parameters: [
          {
            type: 'text',
            parameter_name: 'customer_name',
            text: 'Thabo Nkosi',
          },
          { type: 'text', parameter_name: 'business', text: 'Acme' },
          { type: 'text', parameter_name: 'ticket', text: 'A-1' },
          { type: 'text', parameter_name: 'room', text: 'Room 4' },
        ],
      },
    ]);
  });

  it('refuses a template when a detail is missing instead of inventing one', () => {
    const [called] = templatesForEvent('TICKET_CALLED');
    expect(
      buildSendComponents(called, { customer_name: 'A', business: 'B' }),
    ).toBeNull();
  });

  it.each([
    ['Your Acme verification code is 123456. It expires.', '123456'],
    ['Your Qmova ticket recovery code is 654321', '654321'],
  ])('recognises a verification code in "%s"', (text, code) => {
    expect(classifyText(text)).toEqual({
      eventType: 'VERIFICATION_CODE',
      params: { code },
    });
  });

  it('keeps the tracking link from plain text', () => {
    expect(
      classifyText('Track live: https://a.example/customer/status/t1.'),
    ).toEqual({ params: { link: 'https://a.example/customer/status/t1' } });
  });
});

describe('Meta Graph helpers', () => {
  const original = process.env.META_GRAPH_VERSION;
  afterEach(() => {
    if (original === undefined) delete process.env.META_GRAPH_VERSION;
    else process.env.META_GRAPH_VERSION = original;
  });

  it('uses one version constant that can be overridden', () => {
    delete process.env.META_GRAPH_VERSION;
    expect(metaGraphUrl('123/messages')).toBe(
      'https://graph.facebook.com/v26.0/123/messages',
    );
    process.env.META_GRAPH_VERSION = 'v27.0';
    expect(metaGraphUrl('/123')).toBe('https://graph.facebook.com/v27.0/123');
    process.env.META_GRAPH_VERSION = '../evil';
    expect(metaGraphUrl('123')).toContain('/v26.0/');
  });

  it('explains errors in plain words', () => {
    expect(explainMetaError({ code: 131042 })).toContain('payment problem');
    expect(explainMetaError({ code: 999999, message: '(#1) x' })).not.toContain(
      '#',
    );
  });
});
