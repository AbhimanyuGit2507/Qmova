import { toast } from 'sonner';

export interface CalledResult {
  displayId?: string | null;
  customerName?: string | null;
  /** Room or person they were sent to. */
  calledTo?: string | null;
  whatsappSent?: boolean;
  hasCustomerPhone?: boolean;
}

/** Tells the desk that a customer was called, and when to call out loud as well. */
export function sayCalled(result?: CalledResult | null) {
  const who = [result?.customerName || 'The customer', result?.displayId && `(${result.displayId})`]
    .filter(Boolean)
    .join(' ');
  toast.success(`${who} is called${result?.calledTo ? ` to ${result.calledTo}` : ''}.`, {
    description: result?.whatsappSent
      ? 'They get a WhatsApp message too.'
      : result?.hasCustomerPhone === false
        ? 'No phone number saved, so say the name out loud too.'
        : undefined,
  });
}
