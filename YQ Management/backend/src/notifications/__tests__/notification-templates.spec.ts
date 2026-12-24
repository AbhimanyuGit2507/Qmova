import {
  interpolateChannelTemplate,
  templateLookupKeys,
} from '../notification-templates.catalog';

describe('Notification Templates Catalog & Policy Mapping', () => {
  it('resolves canonical keys alongside legacy aliases', () => {
    expect(templateLookupKeys('APPOINTMENT_BOOKED')).toEqual([
      'APPOINTMENT_BOOKED',
      'APPOINTMENT_CONFIRMED',
      'appointment_created',
    ]);
    expect(templateLookupKeys('TICKET_CALLED')).toEqual([
      'TICKET_CALLED',
      'TICKET_CALLED_URGENT',
      'visit_called',
      'now_serving',
    ]);
    expect(templateLookupKeys('APPOINTMENT_LATE_NUDGE')).toEqual([
      'APPOINTMENT_LATE_NUDGE',
    ]);
  });

  it('interpolates both camelCase studio placeholders and legacy snake_case tags', () => {
    const output = interpolateChannelTemplate(
      'Hi {{patientName}}, your {{serviceName}} at {{venueName}} ({{dateTime}}) in {{roomName}} with {{staffName}} has paid {{amountPaid}} (Invoice {{invoiceNumber}}). Old vars: {{customer_name}} / {{ticket_number}} / {{location_name}} -> {{trackingUrl}}',
      {
        patientName: 'Sarah Jenkins',
        ticketNumber: 'TKT-402',
        serviceName: 'Dental Checkup',
        venueName: 'Downtown Clinic',
        dateTime: '10:30 AM',
        roomName: 'Room 2',
        staffName: 'Dr. Patel',
        amountPaid: 'ZAR 250.00',
        invoiceNumber: 'INV-2026-0142',
        trackingUrl: 'https://app.qmova.com/t/TKT-402',
      },
    );

    expect(output).toContain(
      'Hi Sarah Jenkins, your Dental Checkup at Downtown Clinic (10:30 AM) in Room 2 with Dr. Patel has paid ZAR 250.00 (Invoice INV-2026-0142).',
    );
    expect(output).toContain(
      'Old vars: Sarah Jenkins / TKT-402 / Downtown Clinic -> https://app.qmova.com/t/TKT-402',
    );
  });
});
