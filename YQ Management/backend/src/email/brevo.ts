export interface BrevoMail {
  to: string[];
  subject: string;
  html: string;
  text?: string;
  fromName: string;
  fromEmail: string;
  bcc?: string[];
  replyTo?: string;
  attachments?: Array<{ filename: string; content: Buffer | string }>;
}

export const hasBrevo = () => Boolean(process.env.BREVO_API_KEY);

/** Sends one mail through Brevo; never throws. */
export async function sendWithBrevo(
  mail: BrevoMail,
): Promise<{ success: boolean; messageId?: string; error?: string }> {
  const apiKey = process.env.BREVO_API_KEY;
  if (!apiKey) return { success: false, error: 'BREVO_API_KEY not set' };
  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        sender: {
          name: mail.fromName,
          // Brevo only sends from an address it has verified.
          email: process.env.BREVO_SENDER_EMAIL || mail.fromEmail,
        },
        to: mail.to.map((email) => ({ email })),
        ...(mail.bcc?.length
          ? { bcc: mail.bcc.map((email) => ({ email })) }
          : {}),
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
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      return {
        success: false,
        error: `Brevo ${res.status}: ${body.slice(0, 300)}`,
      };
    }
    const data = (await res.json()) as { messageId?: string };
    return { success: true, messageId: data.messageId };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
