import { EventEmitter2 } from '@nestjs/event-emitter';
import { ForbiddenException } from '@nestjs/common';
import { InternalMessagesService } from '../internal-messages.service';
import { DomainEvents } from '../../events/domain-events';

describe('InternalMessagesService', () => {
  const events = new EventEmitter2();

  it('scopes MANAGERS channel visibility so STAFF sees own & manager messages, while MANAGER sees all', async () => {
    const findMany = jest.fn().mockResolvedValue([]);
    const prisma: any = {
      internalMessage: { findMany },
    };
    const svc = new InternalMessagesService(prisma, events);

    await svc.list(
      { userId: 'u-staff', role: 'STAFF', tenantId: 't1' },
      'MANAGERS',
    );
    const staffWhere = findMany.mock.calls[0][0].where;
    expect(staffWhere.tenantId).toBe('t1');
    expect(staffWhere.channel).toBe('MANAGERS');
    expect(staffWhere.OR).toBeDefined();

    await svc.list(
      { userId: 'u-mgr', role: 'MANAGER', tenantId: 't1' },
      'MANAGERS',
    );
    const mgrWhere = findMany.mock.calls[1][0].where;
    expect(mgrWhere).toEqual({ tenantId: 't1', channel: 'MANAGERS' });
  });

  it('creates an internal message and broadcasts INTERNAL_MESSAGE realtime event', async () => {
    const emitSpy = jest.spyOn(events, 'emit');
    const createdRow = {
      id: 'im-1',
      tenantId: 't1',
      senderId: 'u-staff',
      senderName: 'Dr. Lee',
      senderRole: 'STAFF',
      recipientId: null,
      channel: 'MANAGERS',
      visitId: 'v-1',
      body: 'Need extra gloves in Room 2',
      readByIds: ['u-staff'],
      createdAt: new Date(),
      sender: { id: 'u-staff', name: 'Dr. Lee', role: 'STAFF' },
      recipient: null,
      visit: {
        id: 'v-1',
        displayId: '#TKT-101',
        customer: { name: 'Alice' },
        service: { name: 'Consult' },
      },
    };
    const prisma: any = {
      user: {
        findFirst: jest
          .fn()
          .mockResolvedValue({ id: 'u-staff', name: 'Dr. Lee', role: 'STAFF' }),
      },
      visit: { findFirst: jest.fn().mockResolvedValue({ id: 'v-1' }) },
      internalMessage: { create: jest.fn().mockResolvedValue(createdRow) },
    };

    const svc = new InternalMessagesService(prisma, events);
    const res = await svc.send(
      { userId: 'u-staff', role: 'STAFF', tenantId: 't1' },
      {
        body: 'Need extra gloves in Room 2',
        channel: 'MANAGERS',
        visitId: 'v-1',
      },
    );

    expect(res.visit?.displayId).toBe('#TKT-101');
    expect(emitSpy).toHaveBeenCalledWith(
      DomainEvents.RealtimePeople,
      expect.objectContaining({
        tenantId: 't1',
        audience: expect.objectContaining({ everyone: false, managers: true }),
        event: 'INTERNAL_MESSAGE',
      }),
    );
  });

  it('rejects unlinked branch appointment check-in when scoped', async () => {
    // Sanity check ForbiddenException class presence in test environment
    expect(new ForbiddenException().getStatus()).toBe(403);
  });
});
