import {
  AppointmentReminderEmailData,
  CompiledEmailOutput,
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

export function renderAppointmentReminderTemplate(
  data: AppointmentReminderEmailData,
  brand: TenantBrandConfig,
  overrides?: { subject?: string; customNote?: string },
): CompiledEmailOutput {
  const { brandColor } = brand;
  const linkColor = readableOnWhite(brandColor);

  const startObj = new Date(data.scheduledStart);
  const endObj = new Date(data.scheduledEnd);
  const timeZone = data.timezone || 'Africa/Johannesburg';

  const dateFormatted = startObj.toLocaleDateString('en-ZA', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone,
  });

  const startTimeFormatted = startObj.toLocaleTimeString('en-ZA', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });

  const endTimeFormatted = endObj.toLocaleTimeString('en-ZA', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone,
  });

  const subject =
    overrides?.subject ||
    `Reminder: Your Appointment Tomorrow at ${startTimeFormatted} — ${brand.displayName}`;

  const preheader = `Friendly reminder: Your appointment for ${data.serviceName} is scheduled for tomorrow at ${startTimeFormatted}.`;

  const bodyHtml = `
    <!-- Reminder Pill -->
    <div style="text-align: center; margin-bottom: 24px;">
      <span style="display: inline-block; background-color: #fef3c7; color: #92400e; border: 1px solid #fde68a; border-radius: 9999px; padding: 6px 16px; font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">
        &bull; 24-Hour Advance Reminder
      </span>
      <h1 class="hero-title" style="margin: 16px 0 8px 0; font-size: 24px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px;">
        See you tomorrow, ${escapeHtml(data.customerName.split(' ')[0])}!
      </h1>
      <p style="margin: 0; color: #64748b; font-size: 15px;">
        This is a friendly reminder for your upcoming booking with <strong>${escapeHtml(brand.displayName)}</strong>.
      </p>
    </div>

    ${
      overrides?.customNote || data.checkInInstructions
        ? renderAlertBox(
            `<strong>Check-In Instructions:</strong> ${escapeHtml(overrides?.customNote || data.checkInInstructions)}`,
            'info',
          )
        : ''
    }

    <!-- Appointment Summary Card -->
    <table class="card-box" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin: 24px 0; padding: 18px 22px;">
      ${renderDetailRow('Service', `<strong>${escapeHtml(data.serviceName)}</strong>`)}
      ${data.staffName ? renderDetailRow('Practitioner', escapeHtml(data.staffName)) : ''}
      ${renderDetailRow('Date', `<strong>${escapeHtml(dateFormatted)}</strong>`)}
      ${renderDetailRow('Time', `${escapeHtml(startTimeFormatted)} &ndash; ${escapeHtml(endTimeFormatted)}`)}
      ${renderDetailRow(
        'Location',
        `<strong>${escapeHtml(data.locationName)}</strong>${
          data.locationAddress
            ? `<br/><span style="color: #64748b; font-size: 13px;">${escapeHtml(data.locationAddress)}</span>`
            : ''
        }${
          data.googleMapsUrl
            ? `<br/><a href="${escapeHtml(data.googleMapsUrl)}" target="_blank" style="color: ${linkColor}; font-size: 13px; font-weight: 600; text-decoration: underline;">Open in Google Maps &rarr;</a>`
            : ''
        }`,
      )}
    </table>

    <!-- Quick Confirmation or Reschedule Actions -->
    <div style="text-align: center; margin: 28px 0 16px 0;">
      ${
        data.confirmUrl
          ? renderEmailButton({
              text: 'Confirm My Attendance',
              url: data.confirmUrl,
              bgColor: brandColor,
            })
          : ''
      }
      ${
        data.rescheduleUrl
          ? `<p style="margin: 12px 0 0 0; font-size: 13px; color: #64748b;">
              Can't make it? <a href="${escapeHtml(data.rescheduleUrl)}" target="_blank" style="color: ${linkColor}; font-weight: 600; text-decoration: underline;">Reschedule your slot</a> or <a href="${escapeHtml(data.cancelUrl || data.rescheduleUrl)}" target="_blank" style="color: #ef4444; text-decoration: underline;">Cancel</a>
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
APPOINTMENT REMINDER - ${brand.displayName.toUpperCase()}
=====================================================
Hello ${data.customerName},

This is a reminder for your upcoming appointment tomorrow:

- Service: ${data.serviceName}
- Practitioner: ${data.staffName || 'Designated Practitioner'}
- Date: ${dateFormatted}
- Time: ${startTimeFormatted} - ${endTimeFormatted}
- Location: ${data.locationName}
${data.locationAddress ? `  Address: ${data.locationAddress}` : ''}

${data.confirmUrl ? `Confirm your attendance: ${data.confirmUrl}\n` : ''}${data.rescheduleUrl ? `Reschedule appointment: ${data.rescheduleUrl}\n` : ''}
Please arrive 5 to 10 minutes before your scheduled start time.

Warm regards,
The ${brand.displayName} Team
`.trim();

  return {
    subject,
    html,
    text,
  };
}
