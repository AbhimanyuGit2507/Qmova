import {
  CompiledEmailOutput,
  TenantBrandConfig,
  TicketIntakeEmailData,
} from './template-types';
import { readableOnWhite } from '../tenant-look';
import {
  escapeHtml,
  renderAlertBox,
  renderBaseEmailLayout,
  renderDetailRow,
  renderEmailButton,
} from './email-base.template';

export function renderTicketIntakeTemplate(
  data: TicketIntakeEmailData,
  brand: TenantBrandConfig,
  overrides?: { subject?: string; customNote?: string },
): CompiledEmailOutput {
  const { brandColor } = brand;
  const linkColor = readableOnWhite(brandColor);

  const subject =
    overrides?.subject ||
    `Your Queue Ticket #${data.displayId} — ${brand.displayName}`;

  const preheader = `Ticket #${data.displayId} issued for ${data.serviceName}. You are position ${data.queuePosition} in line.`;

  // Journey Stages Visual Progress Tracker
  let stagesHtml = '';
  if (data.journeyStages && data.journeyStages.length > 0) {
    const stageItems = data.journeyStages
      .map((st, idx) => {
        const isCurrent = st.isCurrent;
        const isCompleted = st.isCompleted;

        const circleBg = isCompleted
          ? '#22c55e'
          : isCurrent
            ? brandColor
            : '#e2e8f0';
        const circleText = isCompleted ? '&check;' : String(idx + 1);
        const textColor = isCurrent
          ? '#0f172a'
          : isCompleted
            ? '#22c55e'
            : '#94a3b8';
        const fontWeight = isCurrent ? '700' : '500';

        return `
          <td align="center" style="vertical-align: top; padding: 0 4px;">
            <div style="width: 28px; height: 28px; border-radius: 50%; background-color: ${circleBg}; color: #ffffff; line-height: 28px; font-size: 13px; font-weight: 700; margin: 0 auto 6px auto;">
              ${circleText}
            </div>
            <div style="font-size: 11px; font-weight: ${fontWeight}; color: ${textColor}; line-height: 1.2;">
              ${escapeHtml(st.name)}
            </div>
          </td>
        `;
      })
      .join('');

    stagesHtml = `
      <div style="margin: 28px 0 20px 0;">
        <h4 style="margin: 0 0 14px 0; font-size: 13px; text-transform: uppercase; letter-spacing: 0.5px; color: #64748b; text-align: center;">
          Journey Stages
        </h4>
        <table width="100%" border="0" cellspacing="0" cellpadding="0">
          <tr>
            ${stageItems}
          </tr>
        </table>
      </div>
    `;
  }

  const qrCodeHtml = data.qrCodeDataUrl
    ? `
      <div style="text-align: center; margin: 20px 0;">
        <img src="${data.qrCodeDataUrl}" alt="Check-in QR Code" width="130" height="130" style="border: 4px solid #ffffff; box-shadow: 0 2px 8px rgba(0,0,0,0.08); border-radius: 8px; display: inline-block;" />
        <p style="margin: 6px 0 0 0; font-size: 12px; color: #64748b;">
          Scan at Clinic Kiosk or Service Desk
        </p>
      </div>
    `
    : '';

  const waitTimeNotice =
    data.estimatedWaitMinutes > 0
      ? `Approx. <strong>${data.estimatedWaitMinutes} minutes</strong>`
      : 'Immediate / Next Up';

  const bodyHtml = `
    <!-- Ticket Number Hero Box -->
    <div style="text-align: center; margin-bottom: 24px;">
      <span style="display: inline-block; background-color: #eff6ff; color: #1e40af; border: 1px solid #bfdbfe; border-radius: 9999px; padding: 4px 14px; font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">
        Live Queue Ticket
      </span>

      <!-- Ticket Hero Card -->
      <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 20px 0 16px 0;">
        <tr>
          <td align="center">
            <div class="ticket-box" style="background-color: #f8fafc; border: 2px dashed ${brandColor}; border-radius: 12px; padding: 24px 28px; display: inline-block; min-width: 240px; text-align: center;">
              <span style="font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: 1px; color: #64748b; display: block; margin-bottom: 4px;">
                Your Ticket Number
              </span>
              <span style="font-size: 44px; font-weight: 900; color: #0f172a; letter-spacing: 2px; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; display: block; line-height: 1.1;">
                ${escapeHtml(data.displayId)}
              </span>
              <span style="font-size: 14px; font-weight: 600; color: ${linkColor}; display: block; margin-top: 6px;">
                ${escapeHtml(data.serviceName)}
              </span>
            </div>
          </td>
        </tr>
      </table>

      <h2 style="margin: 12px 0 6px 0; font-size: 20px; font-weight: 700; color: #0f172a;">
        Hi ${escapeHtml(data.customerName.split(' ')[0])}, you're in line!
      </h2>
      <p style="margin: 0; color: #64748b; font-size: 15px;">
        Track your live queue position and stages in real-time on your mobile device.
      </p>
    </div>

    ${qrCodeHtml}

    <!-- Live Position & Wait Metric Grid -->
    <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin: 20px 0;">
      <tr>
        <td width="48%" style="background-color: #f1f5f9; border-radius: 8px; padding: 14px; text-align: center;">
          <span style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #64748b; display: block;">
            Queue Position
          </span>
          <span style="font-size: 24px; font-weight: 800; color: #0f172a; display: block; margin-top: 4px;">
            ${data.queuePosition <= 1 ? 'Next Up' : `#${data.queuePosition} in Line`}
          </span>
        </td>
        <td width="4%"></td>
        <td width="48%" style="background-color: #f1f5f9; border-radius: 8px; padding: 14px; text-align: center;">
          <span style="font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #64748b; display: block;">
            Estimated Wait
          </span>
          <span style="font-size: 24px; font-weight: 800; color: #0f172a; display: block; margin-top: 4px;">
            ${data.estimatedWaitMinutes > 0 ? `~${data.estimatedWaitMinutes}m` : '< 5m'}
          </span>
        </td>
      </tr>
    </table>

    ${stagesHtml}

    ${
      overrides?.customNote
        ? renderAlertBox(escapeHtml(overrides.customNote), 'info')
        : ''
    }

    <!-- Details Card -->
    <table class="card-box" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin: 20px 0; padding: 16px 20px;">
      ${renderDetailRow('Location', `<strong>${escapeHtml(data.locationName)}</strong>`)}
      ${data.serviceDeskName ? renderDetailRow('Station / Desk', escapeHtml(data.serviceDeskName)) : ''}
      ${renderDetailRow('Status', '<span style="color: #166534; font-weight: 700;">ACTIVE IN QUEUE</span>')}
      ${renderDetailRow('Estimated Wait', waitTimeNotice)}
    </table>

    <!-- CTA Button to Live Tracker -->
    <div style="text-align: center; margin: 28px 0 16px 0;">
      ${renderEmailButton({
        text: 'Open Live Queue Tracker \u2192',
        url: data.trackingUrl,
        bgColor: brandColor,
      })}
      <p style="margin: 10px 0 0 0; font-size: 13px; color: #64748b;">
        Keep your live tracker open to receive instant audio chime &amp; screen alerts when called.
      </p>
    </div>
  `;

  const html = renderBaseEmailLayout({
    brand,
    preheader,
    title: subject,
    bodyHtml,
  });

  const text = `
LIVE QUEUE TICKET #${data.displayId} - ${brand.displayName.toUpperCase()}
=====================================================
Hello ${data.customerName},

You have been checked in for ${data.serviceName}.

TICKET DETAILS:
- Ticket Number: ${data.displayId}
- Service: ${data.serviceName}
- Location: ${data.locationName}
- Queue Position: ${data.queuePosition <= 1 ? 'Next Up' : `#${data.queuePosition} in line`}
- Estimated Wait Time: ${data.estimatedWaitMinutes > 0 ? `~${data.estimatedWaitMinutes} minutes` : 'Immediate'}

TRACK LIVE QUEUE:
Open your live ticket tracker on your mobile device to view real-time queue movement:
${data.trackingUrl}

Warm regards,
The ${brand.displayName} Team
`.trim();

  return {
    subject,
    html,
    text,
  };
}
