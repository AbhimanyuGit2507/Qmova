import { escapeHtml } from '../email/templates/email-base.template';

export interface InquiryDetails {
  id: string;
  name: string;
  email: string;
  companyName: string;
  phone?: string;
  message: string;
}

const siteUrl = () =>
  (process.env.FRONTEND_URL || 'https://qmova.yqbuddy.com').replace(/\/$/, '');

function layout(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${title}</title></head>
<body style="margin:0;padding:32px 16px;background:#f3f6f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0a1e2b;">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #d3dde4;border-radius:16px;padding:32px;font-size:16px;line-height:1.6;">
<p style="margin:0 0 20px;font-size:20px;font-weight:700;">Qmova</p>
${body}
</div></body></html>`;
}

/** To the team. Every value here was typed by a stranger, so every value is escaped. */
export function buildTeamAlert(inquiry: InquiryDetails) {
  const row = (label: string, value: string) =>
    `<tr><td style="padding:6px 16px 6px 0;color:#46596a;vertical-align:top;white-space:nowrap;">${label}</td><td style="padding:6px 0;">${escapeHtml(value)}</td></tr>`;
  const fields: Array<[string, string]> = [
    ['Name', inquiry.name],
    ['Business', inquiry.companyName],
    ['Email', inquiry.email],
    ['Phone', inquiry.phone || 'Not given'],
  ];
  return {
    subject: `New enquiry: ${inquiry.companyName}`.slice(0, 150),
    htmlContent: layout(
      'New enquiry',
      `<h1 style="margin:0 0 16px;font-size:22px;">New enquiry from the website</h1>
<table style="border-collapse:collapse;font-size:15px;">${fields.map(([l, v]) => row(l, v)).join('')}</table>
<p style="margin:20px 0 6px;color:#46596a;font-size:15px;">Message</p>
<div style="white-space:pre-wrap;background:#f3f6f8;border-radius:12px;padding:16px;font-size:15px;">${escapeHtml(inquiry.message)}</div>
<p style="margin:20px 0 0;font-size:14px;color:#46596a;">Reply to this email to answer them. Reference: ${escapeHtml(inquiry.id)}</p>`,
    ),
    textContent: [
      'New enquiry from the website',
      ...fields.map(([l, v]) => `${l}: ${v}`),
      '',
      inquiry.message,
      '',
      `Reference: ${inquiry.id}`,
    ].join('\n'),
  };
}

/**
 * To the enquirer. It repeats nothing they typed: anyone can enter someone
 * else's address, and an echo would let the form deliver their text for them.
 */
export function buildEnquirerConfirmation() {
  const demo = `${siteUrl()}/demo`;
  const lines = [
    'Thank you for contacting Qmova. We have your message and a person will reply to this address.',
    'While you wait, you can try the product yourself with sample patients. There is nothing to sign up for.',
  ];
  return {
    subject: 'We have your message',
    htmlContent: layout(
      'We have your message',
      `<h1 style="margin:0 0 16px;font-size:22px;">We have your message</h1>
<p style="margin:0 0 16px;">${lines[0]}</p>
<p style="margin:0 0 20px;">${lines[1]}</p>
<p style="margin:0 0 24px;"><a href="${escapeHtml(demo)}" style="display:inline-block;background:#f5a623;color:#06141d;text-decoration:none;font-weight:700;padding:13px 24px;border-radius:999px;">Try the live demo</a></p>
<p style="margin:0;font-size:14px;color:#46596a;">Did not contact us? Someone may have entered your address by mistake. You can ignore this email.</p>`,
    ),
    textContent: [
      ...lines,
      demo,
      'Did not contact us? You can ignore this email.',
    ].join('\n\n'),
  };
}
