import { MessageWordingService } from '../message-wording.service';

/** One business, kept in memory. */
function build(config: object = {}, emails: object | null = null) {
  const rows = new Map<string, string>();
  let settings = emails ? { templateOverrides: emails } : null;
  let communicationConfig = config;
  const db: any = {
    whatsAppTemplate: {
      findMany: async () =>
        [...rows].map(([key, content]) => ({ key, content })),
      deleteMany: async ({ where }: any) =>
        where.key.in.forEach((k: string) => rows.delete(k)),
      create: async ({ data }: any) => rows.set(data.key, data.content),
    },
    tenantEmailSettings: {
      findUnique: async () => settings,
      update: async ({ data }: any) => (settings = data),
      create: async ({ data }: any) => (settings = data),
    },
    tenant: {
      findUnique: async () => ({ communicationConfig }),
      findUniqueOrThrow: async () => ({ communicationConfig }),
      update: async ({ data }: any) =>
        (communicationConfig = data.communicationConfig),
    },
    $transaction: (work: any) => work(db),
  };
  return {
    service: new MessageWordingService(db),
    rows,
    settings: () => settings,
    config: () => communicationConfig as Record<string, any>,
  };
}

describe('own wording of a message', () => {
  it('comes back as it was saved, and only for that message', async () => {
    const t = build();
    await t.service.save('t1', 'APPOINTMENT_BOOKED', {
      whatsapp: 'See you {{dateTime}}!',
      emailSubject: 'See you soon',
      emailBody: 'See you {{dateTime}}!',
      alertTitle: 'See you soon',
      alertBody: 'See you {{dateTime}}!',
    });
    const all = await t.service.all('t1');
    expect(all.APPOINTMENT_BOOKED).toEqual({
      whatsapp: 'See you {{dateTime}}!',
      emailSubject: 'See you soon',
      emailBody: 'See you {{dateTime}}!',
      alertTitle: 'See you soon',
      alertBody: 'See you {{dateTime}}!',
    });
    expect(Object.values(all.TICKET_CALLED).some(Boolean)).toBe(false);
  });

  it('goes back to the standard, words saved under an old name included', async () => {
    const t = build(
      {
        quietHours: { enabled: true },
        unifiedTemplateOverrides: { TICKET_INTAKE: { unifiedBody: 'Old' } },
        pushTemplateOverrides: {
          TICKET_INTAKE: { title: 'Old' },
          TICKET_CALLED: { title: 'Mine' },
        },
      },
      { queue_joined: { subject: 'Old' }, TICKET_CALLED: { subject: 'Mine' } },
    );
    t.rows.set('queue_joined', 'Old');
    expect((await t.service.all('t1')).WALK_IN_CHECKIN.whatsapp).toBe('Old');

    await t.service.save('t1', 'WALK_IN_CHECKIN', {});

    const all = await t.service.all('t1');
    expect(Object.values(all.WALK_IN_CHECKIN).some(Boolean)).toBe(false);
    expect(all.TICKET_CALLED).toMatchObject({
      emailSubject: 'Mine',
      alertTitle: 'Mine',
    });
    // The rest of the settings is not touched.
    expect(t.config().quietHours).toEqual({ enabled: true });
  });

  it('does not take a message it does not know', async () => {
    await expect(
      build().service.save('t1', 'SOMETHING', { whatsapp: 'x' }),
    ).rejects.toThrow('Unknown message');
  });
});
