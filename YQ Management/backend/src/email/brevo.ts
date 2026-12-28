export interface BrevoMail {
  to: string[];
  subject: string;
  html: string;
  text?: string;
  fromName: string;
  fromEmail: string;
  /** An address on a business's own confirmed domain. */
  ownFrom?: string;
  replyTo?: string;
  /** Extra mail headers, such as List-Unsubscribe. */
  headers?: Record<string, string>;
  attachments?: Array<{ filename: string; content: Buffer | string }>;
}

export const hasBrevo = () => Boolean(process.env.BREVO_API_KEY);

interface BrevoAnswer<T> {
  ok: boolean;
  /** 0: no answer at all. */
  status: number;
  data?: T;
  error?: string;
}

/** One call to Brevo; never throws. */
export async function brevoApi<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<BrevoAnswer<T>> {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) return { ok: false, status: 0, error: 'BREVO_API_KEY not set' };
  try {
    const res = await fetch(`https://api.brevo.com/v3${path}`, {
      method,
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      const text = await res.text();
      return { ok: false, status: res.status, error: text.slice(0, 300) };
    }
    const data = (await res.json().catch(() => undefined)) as T | undefined;
    return { ok: true, status: res.status, data };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/** Sends one mail through Brevo; never throws. */
export async function sendWithBrevo(
  mail: BrevoMail,
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const res = await brevoApi<{ messageId?: string }>('POST', '/smtp/email', {
    sender: {
      name: mail.fromName,
      // Brevo only sends from an address or a domain it has confirmed.
      email: mail.ownFrom || process.env.BREVO_SENDER_EMAIL || mail.fromEmail,
    },
    to: mail.to.map((email) => ({ email })),
    ...(mail.headers ? { headers: mail.headers } : {}),
    ...(mail.replyTo ? { replyTo: { email: mail.replyTo } } : {}),
    subject: mail.subject,
    htmlContent: mail.html,
    ...(mail.text ? { textContent: mail.text } : {}),
    ...(mail.attachments?.length
      ? {
          attachment: mail.attachments.map((a) => ({
            name: a.filename,
            content: Buffer.from(a.content).toString('base64'),
          })),
        }
      : {}),
  });
  if (!res.ok) {
    return {
      success: false,
      error: res.status ? `Brevo ${res.status}: ${res.error}` : res.error,
    };
  }
  return { success: true, messageId: res.data?.messageId };
}
