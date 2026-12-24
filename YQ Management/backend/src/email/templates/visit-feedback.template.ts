import {
  CompiledEmailOutput,
  TenantBrandConfig,
  VisitFeedbackEmailData,
} from './template-types';
import { readableOnWhite } from '../tenant-look';
import {
  escapeHtml,
  renderAlertBox,
  renderBaseEmailLayout,
  renderEmailButton,
} from './email-base.template';

export function renderVisitFeedbackTemplate(
  data: VisitFeedbackEmailData,
  brand: TenantBrandConfig,
  overrides?: { subject?: string; customNote?: string },
): CompiledEmailOutput {
  const { brandColor } = brand;
  const linkColor = readableOnWhite(brandColor);
  const googleReviewUrl = data.googleReviewUrl || brand.googleReviewUrl;

  const subject =
    overrides?.subject || `How was your visit to ${brand.displayName}?`;

  const preheader = `Thank you for visiting us for ${data.serviceName}. Tell us about your experience in 1 click!`;

  // 1-Click Star Rating Widget
  const starButtons = [1, 2, 3, 4, 5]
    .map((rating) => {
      const url = `${data.ratingBaseUrl}?rating=${rating}${data.ticketId ? `&ticketId=${data.ticketId}` : ''}${data.appointmentId ? `&appointmentId=${data.appointmentId}` : ''}`;
      return `
        <td align="center" style="padding: 0 4px;">
          <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="display: block; width: 44px; height: 44px; line-height: 44px; border-radius: 8px; background-color: #f8fafc; border: 1px solid #e2e8f0; text-decoration: none; font-size: 20px; font-weight: bold; color: #f59e0b; text-align: center;">
            &#9733;
            <span style="display: block; font-size: 10px; color: #64748b; line-height: 1; margin-top: -8px;">${rating}</span>
          </a>
        </td>
      `;
    })
    .join('');

  const bodyHtml = `
    <!-- Thank You Header -->
    <div style="text-align: center; margin-bottom: 24px;">
      <span style="display: inline-block; background-color: #f0fdf4; color: #166534; border: 1px solid #bbf7d0; border-radius: 9999px; padding: 6px 16px; font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">
        Visit Completed
      </span>
      <h1 class="hero-title" style="margin: 16px 0 8px 0; font-size: 24px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px;">
        Thank you for visiting, ${escapeHtml(data.customerName.split(' ')[0])}!
      </h1>
      <p style="margin: 0; color: #64748b; font-size: 15px;">
        We hope your consultation for <strong>${escapeHtml(data.serviceName)}</strong> went smoothly.
      </p>
    </div>

    <!-- 1-Click Star Rating Section -->
    <div class="card-box" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; margin: 24px 0; text-align: center;">
      <p style="margin: 0 0 16px 0; font-size: 16px; font-weight: 700; color: #0f172a;">
        How would you rate your experience?
      </p>
      
      <table align="center" border="0" cellspacing="0" cellpadding="0" style="margin: 0 auto;">
        <tr>
          ${starButtons}
        </tr>
      </table>

      <div style="display: flex; justify-content: space-between; max-width: 260px; margin: 10px auto 0 auto; font-size: 11px; color: #94a3b8; font-weight: 600; text-transform: uppercase;">
        <span>Poor (1)</span>
        <span style="margin-left: 140px;">Excellent (5)</span>
      </div>
    </div>

    ${
      googleReviewUrl
        ? `
        <!-- Optional Google Review Callout -->
        <div style="text-align: center; margin: 28px 0 20px 0;">
          <p style="margin: 0 0 12px 0; font-size: 14px; color: #475569;">
            Had a great experience? We would love it if you shared a quick review on Google!
          </p>
          ${renderEmailButton({
            text: 'Leave a Review on Google \u2605',
            url: googleReviewUrl,
            bgColor: '#ea4335', // Google Red
          })}
        </div>
      `
        : ''
    }

    ${
      data.detailedFeedbackUrl
        ? `<p style="text-align: center; margin: 16px 0 0 0; font-size: 13px; color: #64748b;">
            Want to share suggestions or private feedback? <a href="${escapeHtml(data.detailedFeedbackUrl)}" target="_blank" style="color: ${linkColor}; font-weight: 600; text-decoration: underline;">Click here</a>.
          </p>`
        : ''
    }
  `;

  const html = renderBaseEmailLayout({
    brand,
    preheader,
    title: subject,
    bodyHtml,
  });

  const text = `
HOW WAS YOUR VISIT? - ${brand.displayName.toUpperCase()}
=====================================================
Hello ${data.customerName},

Thank you for visiting ${brand.displayName} for ${data.serviceName}.

We would love to know how your visit went:
Rate your visit 1 to 5 stars:
- 1 Star (Poor): ${data.ratingBaseUrl}?rating=1
- 3 Stars (Average): ${data.ratingBaseUrl}?rating=3
- 5 Stars (Excellent): ${data.ratingBaseUrl}?rating=5

${googleReviewUrl ? `Review us on Google: ${googleReviewUrl}\n` : ''}${data.detailedFeedbackUrl ? `Private feedback form: ${data.detailedFeedbackUrl}\n` : ''}
Your feedback helps us continuously improve our patient and customer care.

Warm regards,
The ${brand.displayName} Team
`.trim();

  return {
    subject,
    html,
    text,
  };
}
