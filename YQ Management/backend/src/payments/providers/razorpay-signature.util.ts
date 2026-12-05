import * as crypto from 'crypto';

function safeEqualHex(expectedHex: string, receivedHex: string): boolean {
  const a = Buffer.from(expectedHex, 'utf8');
  const b = Buffer.from(String(receivedHex ?? ''), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Webhook: HMAC-SHA256 (hex) of the exact raw request body. */
export function verifyRazorpayWebhookSignature(
  rawBody: Buffer | string,
  signature: string | undefined,
  secret: string,
): boolean {
  if (!secret || !signature) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(rawBody)
    .digest('hex');
  return safeEqualHex(expected, signature);
}

/** Checkout return: HMAC-SHA256 of "<order_id>|<payment_id>" with the key secret. */
export function verifyRazorpayCheckoutSignature(
  orderId: string,
  paymentId: string,
  signature: string | undefined,
  keySecret: string,
): boolean {
  if (!keySecret || !signature) return false;
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');
  return safeEqualHex(expected, signature);
}
