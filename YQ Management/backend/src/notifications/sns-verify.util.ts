import * as crypto from 'crypto';

/**
 * Amazon SNS HTTP(S) message signature verification.
 * https://docs.aws.amazon.com/sns/latest/dg/sns-verify-signature-of-message.html
 *
 * Rejects anything that is not a genuine, signed SNS envelope from an
 * sns.<region>.amazonaws.com signing certificate.
 */

export interface SnsEnvelope {
  Type: 'Notification' | 'SubscriptionConfirmation' | 'UnsubscribeConfirmation';
  MessageId: string;
  TopicArn: string;
  Message: string;
  Timestamp: string;
  SignatureVersion: string;
  Signature: string;
  SigningCertURL: string;
  Subject?: string;
  Token?: string;
  SubscribeURL?: string;
}

const SNS_HOST = /^sns\.[a-z0-9-]+\.amazonaws\.com(\.cn)?$/;
const certCache = new Map<string, string>();

export function isTrustedSnsUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && SNS_HOST.test(u.hostname);
  } catch {
    return false;
  }
}

function stringToSign(msg: SnsEnvelope): string {
  const keys =
    msg.Type === 'Notification'
      ? ['Message', 'MessageId', 'Subject', 'Timestamp', 'TopicArn', 'Type']
      : [
          'Message',
          'MessageId',
          'SubscribeURL',
          'Timestamp',
          'Token',
          'TopicArn',
          'Type',
        ];
  let out = '';
  for (const k of keys) {
    const v = (msg as any)[k];
    if (v === undefined || v === null) continue; // Subject is optional
    out += `${k}\n${v}\n`;
  }
  return out;
}

async function getCert(url: string): Promise<string> {
  const cached = certCache.get(url);
  if (cached) return cached;
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`SNS cert fetch failed: ${res.status}`);
  const pem = await res.text();
  if (!pem.includes('BEGIN CERTIFICATE')) throw new Error('Invalid SNS cert');
  certCache.set(url, pem);
  return pem;
}

export async function verifySnsMessage(
  msg: any,
  allowedTopicArns: string[] = [],
): Promise<boolean> {
  if (!msg || typeof msg !== 'object') return false;
  if (
    ![
      'Notification',
      'SubscriptionConfirmation',
      'UnsubscribeConfirmation',
    ].includes(msg.Type)
  ) {
    return false;
  }
  if (!msg.Signature || !isTrustedSnsUrl(msg.SigningCertURL)) return false;
  if (allowedTopicArns.length > 0 && !allowedTopicArns.includes(msg.TopicArn)) {
    return false;
  }

  const algorithm =
    msg.SignatureVersion === '2'
      ? 'RSA-SHA256'
      : msg.SignatureVersion === '1'
        ? 'RSA-SHA1'
        : null;
  if (!algorithm) return false;

  const cert = await getCert(msg.SigningCertURL);
  const verifier = crypto.createVerify(algorithm);
  verifier.update(stringToSign(msg), 'utf8');
  return verifier.verify(cert, msg.Signature, 'base64');
}
