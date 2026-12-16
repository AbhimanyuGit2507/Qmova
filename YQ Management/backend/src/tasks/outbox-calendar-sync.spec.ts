import { OutboxProcessorService } from './outbox-processor.service';
import { DomainEvents } from '../events/domain-events';

describe('outbox: booking calendar sync', () => {
  const make = (appointmentId: string | null) => {
    const events = { emit: jest.fn() };
    const prisma = {
      visit: {
        findUnique: jest.fn().mockResolvedValue({
          tenantId: 't1',
          appointmentId,
          locationId: 'l1',
        }),
      },
    };
    const service = new OutboxProcessorService(
      prisma as any,
      { publishVisitUpdate: jest.fn() } as any,
      {} as any,
      {
        broadcastVisitUpdate: jest.fn(),
        broadcastQueueUpdate: jest.fn(),
        broadcastTenantUpdate: jest.fn(),
      } as any,
      {} as any,
      { add: jest.fn() } as any,
      { add: jest.fn() } as any,
      events as any,
    );
    return { service, events };
  };

  it('refreshes the calendar entry of the visit appointment', async () => {
    const { service, events } = make('a1');
    await (service as any).handleEvent('VISIT_CREATED', { visitId: 'v1' });
    expect(events.emit).toHaveBeenCalledWith(
      DomainEvents.AppointmentUpdated,
      expect.objectContaining({ appointmentId: 'a1', tenantId: 't1' }),
    );
  });

  it('does nothing for a walk-in', async () => {
    const { service, events } = make(null);
    await (service as any).handleEvent('VISIT_CREATED', { visitId: 'v1' });
    expect(events.emit).not.toHaveBeenCalled();
  });
});
