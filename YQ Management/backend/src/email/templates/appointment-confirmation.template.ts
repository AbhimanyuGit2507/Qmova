import {
  AppointmentEmailData,
  CompiledEmailOutput,
  TenantBrandConfig,
} from './template-types';
import {
  escapeHtml,
  renderAlertBox,
  renderBaseEmailLayout,
  renderDetailRow,
  renderEmailButton,
} from './email-base.template';
import ical, { ICalCalendarMethod } from 'ical-generator';

export function renderAppointmentConfirmationTemplate(
  data: AppointmentEmailData,
  brand: TenantBrandConfig,
  overrides?: { subject?: string; customNote?: string },
): CompiledEmailOutput {
  const brandColor = brand.brandColor || '#4E8C3E';
  const accentColor = brand.accentColor || '#D16838';

  // Date and Time Formatting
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

  const durationMin = Math.round(
    (endObj.getTime() - startObj.getTime()) / 60000,
  );

  const subject =
    overrides?.subject ||
    `Appointment Confirmed: ${data.serviceName} at ${brand.displayName}`;

  const preheader = `Your appointment for ${data.serviceName} is scheduled for ${dateFormatted} at ${startTimeFormatted}.`;

  // Preparation Checklist
  const prepItems =
    data.prepInstructions && data.prepInstructions.length > 0
      ? data.prepInstructions
      : [
          'Please arrive 10 minutes prior to your scheduled time.',
          'Bring a valid South African ID or Passport.',
          'Bring your Medical Aid card or payment card if applicable.',
        ];

  const prepListHtml = prepItems
    .map(
      (item) => `
      <li style="margin-bottom: 8px; color: #334155; font-size: 14px; line-height: 1.5;">
        ${escapeHtml(item)}
      </li>
    `,
    )
    .join('');

  const bodyHtml = `
    <!-- Hero Status Badge -->
    <div style="text-align: center; margin-bottom: 24px;">
      <span style="display: inline-block; background-color: #f0fdf4; color: #166534; border: 1px solid #bbf7d0; border-radius: 9999px; padding: 6px 16px; font-size: 13px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px;">
        &check; Appointment Confirmed
      </span>
      <h1 class="hero-title" style="margin: 16px 0 8px 0; font-size: 26px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px;">
        You're all set, ${escapeHtml(data.customerName.split(' ')[0])}!
      </h1>
      <p style="margin: 0; color: #64748b; font-size: 15px;">
        We have reserved your appointment for <strong>${escapeHtml(data.serviceName)}</strong>.
      </p>
    </div>

    ${
      overrides?.customNote || data.customNotes
        ? renderAlertBox(
            `<strong>Important Note:</strong> ${escapeHtml(overrides?.customNote || data.customNotes)}`,
            'info',
          )
        : ''
    }

    <!-- Booking Details Card -->
    <table class="card-box" width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; margin: 24px 0; padding: 18px 22px;">
      ${renderDetailRow('Service', `<strong>${escapeHtml(data.serviceName)}</strong>`)}
      ${data.staffName ? renderDetailRow('Practitioner', escapeHtml(data.staffName)) : ''}
      ${renderDetailRow('Date', `<strong>${escapeHtml(dateFormatted)}</strong>`)}
      ${renderDetailRow('Time', `${escapeHtml(startTimeFormatted)} &ndash; ${escapeHtml(endTimeFormatted)} <span style="color: #64748b; font-size: 13px;">(${durationMin} mins)</span>`)}
      ${renderDetailRow(
        'Location',
        `<strong>${escapeHtml(data.locationName)}</strong>${
          data.locationAddress
            ? `<br/><span style="color: #64748b; font-size: 13px;">${escapeHtml(data.locationAddress)}</span>`
            : ''
        }${
          data.googleMapsUrl
            ? `<br/><a href="${escapeHtml(data.googleMapsUrl)}" target="_blank" style="color: ${brandColor}; font-size: 13px; font-weight: 600; text-decoration: underline;">View on Google Maps &rarr;</a>`
            : ''
        }`,
      )}
      ${data.priceFormatted ? renderDetailRow('Estimated Fee', `<strong>${escapeHtml(data.priceFormatted)}</strong>`) : ''}
      ${data.bookingRef ? renderDetailRow('Booking Ref', `<code style="background-color: #e2e8f0; padding: 2px 6px; border-radius: 4px; font-size: 14px;">${escapeHtml(data.bookingRef)}</code>`) : ''}
    </table>

    <!-- Preparation Checklist -->
    <div style="margin: 28px 0;">
      <h3 style="margin: 0 0 12px 0; font-size: 16px; font-weight: 700; color: #0f172a;">
        Before Your Visit
      </h3>
      <ul style="margin: 0; padding-left: 20px;">
        ${prepListHtml}
      </ul>
    </div>

    <!-- Call to Actions -->
    <div style="text-align: center; margin: 32px 0 20px 0;">
      ${
        data.manageBookingUrl
          ? renderEmailButton({
              text: 'Manage or View Booking',
              url: data.manageBookingUrl,
              bgColor: brandColor,
            })
          : ''
      }
      ${
        data.rescheduleUrl
          ? `<p style="margin: 12px 0 0 0; font-size: 13px; color: #64748b;">
              Need to change your time? <a href="${escapeHtml(data.rescheduleUrl)}" target="_blank" style="color: ${accentColor}; font-weight: 600; text-decoration: underline;">Reschedule Appointment</a>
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

  // Generate .ics calendar attachment with REQUEST method
  const calendar = ical({ name: `${brand.displayName} Appointment` });
  calendar.method(ICalCalendarMethod.REQUEST);
  calendar.createEvent({
    id: data.appointmentId,
    start: startObj,
    end: endObj,
    timezone: timeZone,
    summary: `${data.serviceName} - ${brand.displayName}`,
    description: `Appointment for ${data.customerName}\nService: ${data.serviceName}\nPractitioner: ${data.staffName || 'General Staff'}\nLocation: ${data.locationName} (${data.locationAddress || ''})\nBooking Ref: ${data.bookingRef || data.appointmentId}`,
    location: `${data.locationName}${data.locationAddress ? ', ' + data.locationAddress : ''}`,
    organizer: {
      name: brand.displayName,
      email:
        brand.replyToEmail ||
        (brand.whiteLabel ? 'no-reply@example.com' : 'notifications@qmova.com'),
    },
  });

  const icsContent = calendar.toString();

  // Plain Text Version
  const text = `
APPOINTMENT CONFIRMED - ${brand.displayName.toUpperCase()}
=====================================================
Hello ${data.customerName},

Your appointment for ${data.serviceName} has been confirmed.

APPOINTMENT DETAILS:
- Service: ${data.serviceName}
- Practitioner: ${data.staffName || 'Designated Staff'}
- Date: ${dateFormatted}
- Time: ${startTimeFormatted} - ${endTimeFormatted} (${durationMin} min)
- Location: ${data.locationName}
${data.locationAddress ? `  Address: ${data.locationAddress}` : ''}
${data.bookingRef ? `- Booking Reference: ${data.bookingRef}` : ''}

BEFORE YOUR VISIT:
${prepItems.map((item) => `* ${item}`).join('\n')}

${data.manageBookingUrl ? `Manage your booking: ${data.manageBookingUrl}\n` : ''}${data.rescheduleUrl ? `Reschedule appointment: ${data.rescheduleUrl}\n` : ''}
Warm regards,
The ${brand.displayName} Team
`.trim();

  return {
    subject,
    html,
    text,
    calendarEvent: {
      summary: `${data.serviceName} - ${brand.displayName}`,
      description: `Appointment for ${data.customerName}\nService: ${data.serviceName}\nLocation: ${data.locationName}`,
      location: `${data.locationName}${data.locationAddress ? ', ' + data.locationAddress : ''}`,
      startTime: startObj,
      endTime: endObj,
      organizerName: brand.displayName,
      organizerEmail:
        brand.replyToEmail ||
        (brand.whiteLabel ? 'no-reply@example.com' : 'notifications@qmova.com'),
    },
    icsContent,
  };
}
