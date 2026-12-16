import { isPaymentMandatory, templatePaymentTiming } from './payment-gate';

describe('isPaymentMandatory', () => {
  it('lets a flow that says "free" win over a priced service', () => {
    expect(isPaymentMandatory(true, 'NONE')).toBe(false);
  });
  it('lets the service decide when there is no flow', () => {
    expect(isPaymentMandatory(true, null)).toBe(true);
    expect(isPaymentMandatory(false, undefined)).toBe(false);
  });
  it('requires payment when the flow collects it', () => {
    expect(isPaymentMandatory(false, 'CHECKOUT')).toBe(true);
  });
});

describe('templatePaymentTiming', () => {
  it('collects after the service when the template has no payment stage', () => {
    expect(templatePaymentTiming([{ type: 'SERVICE' }])).toBe('CHECKOUT');
  });
  it('keeps check-in when payment comes before the work', () => {
    expect(
      templatePaymentTiming([{ type: 'PAYMENT' }, { type: 'SERVICE' }]),
    ).toBe('CHECKIN');
  });
  it('collects at check-out when payment comes after the work', () => {
    expect(
      templatePaymentTiming([{ type: 'SERVICE' }, { type: 'PAYMENT' }]),
    ).toBe('CHECKOUT');
  });
});
