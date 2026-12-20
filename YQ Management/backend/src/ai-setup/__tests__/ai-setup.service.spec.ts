import { AiSetupService } from '../ai-setup.service';

describe('AiSetupService flow sanitization', () => {
  const service = new AiSetupService({} as any);

  it('strips PAYMENT, CHECK_IN, and CHECK_OUT steps and infers payment timing', () => {
    const raw = JSON.stringify({
      name: 'Dental Check-up Journey',
      steps: [
        { stepOrder: 1, name: 'Door Check-in', type: 'CHECK_IN' },
        { stepOrder: 2, name: 'Initial Booking', type: 'FORM' },
        { stepOrder: 3, name: 'Payment Processing', type: 'PAYMENT' },
        { stepOrder: 4, name: 'Dental Consultation', type: 'SERVICE' },
        { stepOrder: 5, name: 'Completed', type: 'CHECK_OUT' },
      ],
    });

    const result = (service as any).parseJSON(raw);
    expect(result.suggestedPaymentTiming).toBe('CHECK_OUT');
    expect(result.steps).toHaveLength(2);
    expect(result.steps.map((s: any) => [s.stepOrder, s.name, s.type])).toEqual(
      [
        [1, 'Initial Booking', 'FORM'],
        [2, 'Dental Consultation', 'SERVICE'],
      ],
    );
  });

  it('preserves valid stages and defaults unknown types to SERVICE', () => {
    const raw = JSON.stringify({
      name: 'Clinic Flow',
      suggestedPaymentTiming: 'CHECK_IN',
      steps: [
        { stepOrder: 1, name: 'Intake', type: 'FORM' },
        { stepOrder: 2, name: 'Custom Stage', type: 'BOGUS' },
      ],
    });

    const result = (service as any).parseJSON(raw);
    expect(result.suggestedPaymentTiming).toBe('CHECK_IN');
    expect(result.steps[1].type).toBe('SERVICE');
  });
});
