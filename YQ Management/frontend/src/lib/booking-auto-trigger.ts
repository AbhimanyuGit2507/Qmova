/**
 * The booking wizard starts the join/OTP sequence once when the customer
 * reaches step 5. It must never restart by itself: after an error the effect
 * would otherwise fire again every time `loading` flips back to false.
 */
export function shouldAutoTriggerJoin(s: {
  step: number;
  armed: boolean;
  otpSent: boolean;
  loading: boolean;
}): boolean {
  return s.step === 5 && s.armed && !s.otpSent && !s.loading;
}
