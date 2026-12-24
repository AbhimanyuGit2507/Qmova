import {
  CompiledEmailOutput,
  ScheduleDelayEmailData,
  TenantBrandConfig,
} from './template-types';
import { readableOnWhite } from '../tenant-look';
import {
  escapeHtml,
  renderAlertBox,
  renderBaseEmailLayout,
  renderDetailRow,
  renderEmailButton,
} from './email-base.template';

export function renderScheduleDelayAlertTemplate(
  data: ScheduleDelayEmailData,
  brand: TenantBrandConfig,
  overrides?: { subject?: string; customNote?: string },
): CompiledEmailOutput {
  const { brandColor } = brand;
  const linkColor = readableOnWhite(brandColor);

  const timeZone = data.timezone || 'Africa/Johannesburg';
  const origObj = new Date(data.originalTime);
  const revObj = new Date(data.revisedEstimatedTime);

  const origTimeFormatted = origObj.toLocaleTimeString('en-ZA', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });

  const revTimeFormatted = revObj.toLocaleTimeString('en-ZA', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });

  const subject =
    overrides?.subject ||
    `Schedule Update: ${data.delayMinutes}m Delay for Your Visit — ${brand.displayName}`;

  const preheader = `Important schedule update: Your appointment/ticket has shifted by approximately ${data.delayMinutes} minutes to ${revTimeFormatted}.`;

  const bodyHtml = `
    <!-- Urgent Delay Header -->
    <div style="text-align: center; margin-bottom: 24px;">
      <span style="display: inline-block; background-color: #fee2e2; color: #b91c1c; border: 1px solid #fecaca; border-radius: 9999px; padding: 6px 16px; font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">
        &bull; Schedule Update
      </span>
      <h1 class="hero-title" style="margin: 16px 0 8px 0; font-size: 24px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px;">
        We're running a bit late, ${escapeHtml(data.customerName.split(' ')[0])}
      </h1>
      <p style="margin: 0; color: #64748b; font-size: 15px;">
        Due to ${escapeHtml(data.reason || 'unanticipated clinical demand / patient procedure')}, there is an approximate <strong>${data.delayMinutes}-minute delay</strong>.
      </p>
    </div>

    <!-- Delay Comparison Card -->
    <table class="card-box" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #fff1f2; border: 1px solid #fecdd3; border-radius: 10px; margin: 20px 0; padding: 18px 22px;">
      ${renderDetailRow('Service', `<strong>${escapeHtml(data.serviceName)}</strong>`)}
      ${data.staffName ? renderDetailRow('Practitioner', escapeHtml(data.staffName)) : ''}
      ${renderDetailRow('Original Time', `<strike style="color: #94a3b8;">${escapeHtml(origTimeFormatted)}</strike>`)}
      ${renderDetailRow('New Estimated Time', `<span style="color: #b91c1c; font-weight: 800; font-size: 17px;">${escapeHtml(revTimeFormatted)}</span> <span style="font-size: 12px; color: #991b1b;">(+${data.delayMinutes} mins)</span>`)}
    </table>

    ${renderAlertBox(
      '<strong>No need to rush:</strong> Your position in queue is securely reserved. Please feel free to relax outside or in your car while monitoring live queue movement.',
      'warning',
    )}

    <!-- Live Tracker & Reschedule CTA -->
    <div style="text-align: center; margin: 28px 0 16px 0;">
      ${
        data.trackingUrl
          ? renderEmailButton({
              text: 'Monitor Live Queue Progress \u2192',
              url: data.trackingUrl,
              bgColor: brandColor,
            })
          : ''
      }
      ${
        data.rescheduleUrl
          ? `<p style="margin: 12px 0 0 0; font-size: 13px; color: #64748b;">
              Cannot wait? <a href="${escapeHtml(data.rescheduleUrl)}" target="_blank" style="color: ${linkColor}; font-weight: 600; text-decoration: underline;">Reschedule to another time</a>
            </p>`
          : ''
      }
    </div>
  `;

  const html = renderBaseEmailLayout({
    brand,
    preheader,
    title: subject,
    bodyHtml,
  });

  const text = `
SCHEDULE DELAY ALERT - ${brand.displayName.toUpperCase()}
=====================================================
Hello ${data.customerName},

We are contacting you regarding an unexpected delay with your appointment for ${data.serviceName}.

DELAY DETAILS:
- Service: ${data.serviceName}
- Practitioner: ${data.staffName || 'Designated Staff'}
- Original Time: ${origTimeFormatted}
- Revised Estimated Time: ${revTimeFormatted} (+${data.delayMinutes} minutes)
- Reason: ${data.reason || 'Clinical procedure delay'}

Your spot remains reserved.

${data.trackingUrl ? `Track live queue updates: ${data.trackingUrl}\n` : ''}${data.rescheduleUrl ? `Reschedule if needed: ${data.rescheduleUrl}\n` : ''}
We sincerely apologize for this inconvenience.

Warm regards,
The ${brand.displayName} Team
`.trim();

  return {
    subject,
    html,
    text,
  };
}
