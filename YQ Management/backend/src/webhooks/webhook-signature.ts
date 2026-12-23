import { createHmac, randomBytes } from 'crypto';

export const newWebhookSecret = () =>
  `whsec_${randomBytes(32).toString('base64url')}`;

/**
 * Value of the X-Qmova-Signature header. The time is part of what is signed, so
 * a captured call cannot be replayed later with a new time. Receivers compute
 * HMAC-SHA256(secret, `${timestamp}.${raw body}`), compare, and refuse old times.
 */
export const signWebhook = (secret: string, timestamp: number, body: string) =>
  `v1=${createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')}`;
