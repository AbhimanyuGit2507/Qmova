import {
  delayNotificationMarker,
  interpolateNotificationVars,
  resolveStageNotificationText,
} from '../stage-notification.helper';

describe('stage-notification.helper', () => {
  it('interpolates standard stage variables cleanly', () => {
    const out = interpolateNotificationVars(
      'Hi {{name}}, ticket {{token}} at {{stage}} ({{service}} - {{location}}) waited {{elapsedMins}}m.',
      {
        name: 'Asha',
        token: 'A12',
        stage: 'Triage',
        service: 'Consultation',
        location: 'Main Clinic',
        elapsedMins: 15,
      },
    );
    expect(out).toBe(
      'Hi Asha, ticket A12 at Triage (Consultation - Main Clinic) waited 15m.',
    );
  });

  it('resolves an active WhatsAppTemplate from DB by id or key', async () => {
    const prisma = {
      whatsAppTemplate: {
        findFirst: jest.fn().mockResolvedValue({
          content: 'Hello {{name}}, please head to {{stage}}.',
        }),
      },
    };
    const text = await resolveStageNotificationText(
      prisma as any,
      'tenant-1',
      { trigger: 'ON_START', templateId: 'tpl_triage' },
      { name: 'Liam', stage: 'Room 2' },
    );
    expect(prisma.whatsAppTemplate.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: 'tenant-1',
          isActive: true,
        }),
      }),
    );
    expect(text).toBe('Hello Liam, please head to Room 2.');
  });

  it('falls back to a clean human message without exposing raw templateId when missing', async () => {
    const prisma = {
      whatsAppTemplate: {
        findFirst: jest.fn().mockResolvedValue(null),
      },
    };
    const text = await resolveStageNotificationText(
      prisma as any,
      'tenant-1',
      { trigger: 'DELAY', templateId: 'secret_internal_id', delayMinutes: 10 },
      { stage: 'Pharmacy Pickup', elapsedMins: 12 },
    );
    expect(text).not.toContain('secret_internal_id');
    expect(text).toContain('Pharmacy Pickup');
    expect(text).toContain('12 minutes');
  });

  it('builds deterministic delay markers', () => {
    expect(
      delayNotificationMarker({ templateId: 'delay_10m', delayMinutes: 10 }, 0),
    ).toBe('DELAY_NOTIFICATION:delay_10m');
    expect(delayNotificationMarker({ delayMinutes: 20 }, 1)).toBe(
      'DELAY_NOTIFICATION:20m',
    );
  });
});
