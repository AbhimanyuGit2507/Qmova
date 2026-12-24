import { fetchApi } from '../../lib/api';
import type { BillingInterval } from './plan-display';

export type CheckoutRegion = 'ZA' | 'GLOBAL';

export interface CheckoutRequest {
  planId: string;
  billingInterval: BillingInterval;
  region: CheckoutRegion;
  countryCode?: string;
}

/** Rand by Ozow, everything else in US dollars by card. */
export const REGION_CURRENCY: Record<CheckoutRegion, string> = {
  ZA: 'ZAR',
  GLOBAL: 'USD',
};

const OZOW_FORM_URL = 'https://pay.ozow.com/';
const OZOW_FIELDS = [
  'siteCode',
  'countryCode',
  'currencyCode',
  'amount',
  'transactionReference',
  'bankReference',
  'cancelUrl',
  'errorUrl',
  'successUrl',
  'notifyUrl',
  'isTest',
  'hashCheck',
];

/** Creates a checkout and sends the browser there. Nothing is active until paid. */
export async function startCheckout(req: CheckoutRequest): Promise<void> {
  const link = (await fetchApi('/payments/generate-link', {
    method: 'POST',
    body: JSON.stringify({
      planId: req.planId,
      billingInterval: req.billingInterval,
      provider: req.region === 'ZA' ? 'OZOW' : 'STRIPE',
      countryCode: req.region === 'ZA' ? 'ZA' : req.countryCode,
    }),
  })) as Record<string, unknown>;

  const url = typeof link?.url === 'string' ? link.url : '';
  if (!/^https?:\/\//.test(url)) {
    throw new Error('Checkout could not be opened. Please try again.');
  }
  // Without a hosted page from Ozow, its plain address needs the signed form.
  if (url === OZOW_FORM_URL && link.hashCheck) {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = url;
    for (const field of OZOW_FIELDS) {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = field.charAt(0).toUpperCase() + field.slice(1);
      input.value = String(link[field] ?? '');
      form.appendChild(input);
    }
    document.body.appendChild(form);
    form.submit();
    return;
  }
  window.location.href = url;
}
