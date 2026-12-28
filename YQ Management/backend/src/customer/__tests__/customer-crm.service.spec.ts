import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { CustomerCrmService, ERASED_NAME } from '../customer-crm.service';

const T = 'tenant-1';
const ok = { count: 1 };

function model(extra: Record<string, jest.Mock> = {}) {
  return {
    findMany: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    findFirst: jest.fn().mockResolvedValue(null),
    updateMany: jest.fn().mockResolvedValue(ok),
    deleteMany: jest.fn().mockResolvedValue(ok),
    update: jest.fn().mockResolvedValue({}),
    delete: jest.fn().mockResolvedValue({}),
    ...extra,
  };
}

function build() {
  const prisma: any = {
    extendedClient: { customer: model(), visit: model() },
    customer: model(),
    visit: model(),
    appointment: model(),
    visitInvoice: model(),
    bookingPayment: model(),
    bookingCharge: model(),
    reviewRequest: model(),
    clinicalNote: model(),
    prescription: model(),
    waitlistEntry: model(),
    appointmentSeries: model(),
    auditLog: model(),
    patientMedicalProfile: model(),
    customerConversation: model(),
    message: model(),
    communicationLog: model(),
    outboundMessage: model(),
    chatSession: model(),
    pushSubscription: model(),
    visitRecord: model(),
    visitAttachment: model(),
    clinicalRecordVersion: model(),
    clinicalAccessLog: model(),
    marketingContact: model(),
    marketingDelivery: model(),
    teamAlert: model(),
    tenant: { findUnique: jest.fn().mockResolvedValue(null) },
  };
  prisma.$transaction = jest.fn((fn: any) => fn(prisma));
  const audit: any = { log: jest.fn().mockResolvedValue(undefined) };
  const storage: any = { remove: jest.fn().mockResolvedValue(undefined) };
  return {
    prisma,
    audit,
    storage,
    service: new CustomerCrmService(prisma, audit, storage),
  };
}

const cust = (over: Record<string, unknown> = {}) => ({
  id: 'c1',
  tenantId: T,
  name: 'Test Person',
  phone: '+27820000001',
  email: 'a@example.test',
  notes: null,
  isVip: false,
  isBlocked: false,
  erasedAt: null,
  ...over,
});

describe('CustomerCrmService.merge', () => {
  it('refuses self merges and unknown / cross-tenant customers', async () => {
    const { service, prisma } = build();
    await expect(service.merge('a', 'a', T, 'u')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    prisma.extendedClient.customer.findFirst.mockResolvedValue(null);
    await expect(service.merge('a', 'b', T, 'u')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.extendedClient.customer.findFirst).toHaveBeenCalledWith({
      where: { id: 'a', tenantId: T },
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('refuses erased customers', async () => {
    const { service, prisma } = build();
    prisma.extendedClient.customer.findFirst
      .mockResolvedValueOnce(cust({ id: 'a', erasedAt: new Date() }))
      .mockResolvedValueOnce(cust({ id: 'b' }));
    await expect(service.merge('a', 'b', T, 'u')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('repoints everything, merges fields, deletes source first and audits', async () => {
    const { service, prisma, audit } = build();
    const from = cust({
      id: 'a',
      phone: '+27820000009',
      email: 'from@example.test',
      notes: 'from note',
      isVip: true,
      isBlocked: true,
    });
    const into = cust({ id: 'b', phone: null, email: 'keep@example.test' });
    prisma.extendedClient.customer.findFirst
      .mockResolvedValueOnce(from)
      .mockResolvedValueOnce(into);
    prisma.customer.findFirst
      .mockResolvedValueOnce(from)
      .mockResolvedValueOnce(into);

    const res = await service.merge('a', 'b', T, 'user-1');

    for (const m of [
      'visit',
      'appointment',
      'visitInvoice',
      'bookingPayment',
      'bookingCharge',
      'reviewRequest',
      'clinicalNote',
      'prescription',
      'waitlistEntry',
      'appointmentSeries',
      'auditLog',
    ]) {
      expect(prisma[m].updateMany).toHaveBeenCalledWith({
        where: { customerId: 'a', tenantId: T },
        data: { customerId: 'b' },
      });
    }
    expect(prisma.customer.delete).toHaveBeenCalledWith({ where: { id: 'a' } });
    expect(prisma.customer.delete.mock.invocationCallOrder[0]).toBeLessThan(
      prisma.customer.update.mock.invocationCallOrder[0],
    );
    expect(prisma.customer.update).toHaveBeenCalledWith({
      where: { id: 'b' },
      data: {
        phone: '+27820000009',
        email: 'keep@example.test',
        notes: 'from note',
        isVip: true,
        isBlocked: true,
      },
    });
    expect(audit.log).toHaveBeenCalledWith(
      'user-1',
      T,
      'b',
      'CUSTOMER_MERGE',
      'Customer',
      'b',
      null,
      null,
      200,
      null,
      expect.objectContaining({ mergedFromId: 'a' }),
    );
    expect(res.moved.visits).toBe(1);
  });

  it('unions medical profiles and merges phone-keyed conversations', async () => {
    const { service, prisma } = build();
    const from = cust({ id: 'a', phone: '+27820000009' });
    const into = cust({ id: 'b', phone: '+27820000001' });
    prisma.extendedClient.customer.findFirst
      .mockResolvedValueOnce(from)
      .mockResolvedValueOnce(into);
    prisma.customer.findFirst
      .mockResolvedValueOnce(from)
      .mockResolvedValueOnce(into);
    prisma.patientMedicalProfile.findFirst
      .mockResolvedValueOnce({
        id: 'pa',
        knownAllergies: ['x'],
        chronicConditions: [],
        pastSurgeries: [],
        familyHistory: null,
      })
      .mockResolvedValueOnce({
        id: 'pb',
        knownAllergies: ['y'],
        chronicConditions: [],
        pastSurgeries: [],
        familyHistory: 'kept',
      });
    prisma.customerConversation.findFirst
      .mockResolvedValueOnce({
        id: 'ca',
        unreadCount: 2,
        lastMessageAt: new Date(2026, 1, 1),
      })
      .mockResolvedValueOnce({
        id: 'cb',
        unreadCount: 1,
        lastMessageAt: new Date(2026, 0, 1),
      });

    await service.merge('a', 'b', T, 'u');

    expect(prisma.patientMedicalProfile.update).toHaveBeenCalledWith({
      where: { id: 'pb' },
      data: expect.objectContaining({
        details: expect.objectContaining({ allergies: ['y', 'x'] }),
        knownAllergies: [],
        familyHistory: 'kept',
      }),
    });
    expect(prisma.patientMedicalProfile.delete).toHaveBeenCalledWith({
      where: { id: 'pa' },
    });
    expect(prisma.message.updateMany).toHaveBeenCalledWith({
      where: { conversationId: 'ca' },
      data: { conversationId: 'cb' },
    });
    expect(prisma.customerConversation.delete).toHaveBeenCalledWith({
      where: { id: 'ca' },
    });
    expect(prisma.customerConversation.update).toHaveBeenCalledWith({
      where: { id: 'cb' },
      data: expect.objectContaining({ unreadCount: 3 }),
    });
  });

  it('does not audit when the transaction fails', async () => {
    const { service, prisma, audit } = build();
    prisma.extendedClient.customer.findFirst
      .mockResolvedValueOnce(cust({ id: 'a' }))
      .mockResolvedValueOnce(cust({ id: 'b' }));
    prisma.customer.findFirst
      .mockResolvedValueOnce(cust({ id: 'a' }))
      .mockResolvedValueOnce(cust({ id: 'b' }));
    prisma.visit.updateMany.mockRejectedValue(new Error('boom'));
    await expect(service.merge('a', 'b', T, 'u')).rejects.toThrow('boom');
    expect(audit.log).not.toHaveBeenCalled();
    expect(prisma.customer.delete).not.toHaveBeenCalled();
  });
});

describe('CustomerCrmService.findDuplicates', () => {
  it('groups by phone key and lower-cased email, transitively', async () => {
    const { service, prisma } = build();
    const names: Record<string, string> = {
      '1': 'Rita Naidoo',
      '2': 'Rita Naidoo',
      '3': 'R Naidoo',
      '4': 'Rita Naidoo',
      '5': 'Arjun Naidoo',
    };
    const row = (id: string, phone: string | null, email: string | null) => ({
      id,
      name: names[id],
      phone,
      email,
      isVip: false,
      isBlocked: false,
      createdAt: new Date(),
      _count: { visits: 1, appointments: 0 },
    });
    prisma.extendedClient.customer.findMany.mockResolvedValue([
      row('1', '+27 82 000 0001', null),
      row('2', '0820000001', 'Shared@Example.test'),
      row('3', null, 'shared@example.test'),
      row('4', '+27820009999', 'other@example.test'),
      // Someone else in the family, on the same phone.
      row('5', '0820000001', null),
    ]);
    const { groups } = await service.findDuplicates(T);
    expect(groups).toHaveLength(1);
    expect(groups[0].customers.map((c) => c.id).sort()).toEqual([
      '1',
      '2',
      '3',
    ]);
    expect(groups[0].reasons.sort()).toEqual(['email', 'phone']);
    expect(
      prisma.extendedClient.customer.findMany.mock.calls[0][0].where,
    ).toEqual({ tenantId: T, erasedAt: null });
  });
});

describe('CustomerCrmService.merge, medical profile', () => {
  it('keeps the allergies of both people, encrypted or from the old columns', async () => {
    const { service, prisma } = build();
    prisma.extendedClient.customer.findFirst
      .mockResolvedValueOnce(cust({ id: 'a' }))
      .mockResolvedValueOnce(cust({ id: 'b' }));
    prisma.customer.findFirst
      .mockResolvedValueOnce(cust({ id: 'a' }))
      .mockResolvedValueOnce(cust({ id: 'b' }));
    const row = { chronicConditions: [], pastSurgeries: [] };
    prisma.patientMedicalProfile.findFirst
      .mockResolvedValueOnce({
        ...row,
        id: 'p1',
        knownAllergies: [],
        details: { allergies: ['Penicillin'], notes: 'from' },
      })
      .mockResolvedValueOnce({
        ...row,
        id: 'p2',
        knownAllergies: ['Latex'],
        details: { allergies: ['Nuts'], notes: 'into' },
      });
    await service.merge('a', 'b', T, 'u');
    const { data } = prisma.patientMedicalProfile.update.mock.calls[0][0];
    expect(data.details.allergies.sort()).toEqual([
      'Latex',
      'Nuts',
      'Penicillin',
    ]);
    expect(data.details.notes).toContain('from');
    expect(data.details.notes).toContain('into');
  });
});

describe('CustomerCrmService.erase', () => {
  const setup = (over: Record<string, unknown> = {}) => {
    const ctx = build();
    ctx.prisma.extendedClient.customer.findFirst.mockResolvedValue(
      cust({ id: 'abcdef1234', ...over }),
    );
    return ctx;
  };

  it('rejects a wrong confirmation without touching data', async () => {
    const { service, prisma } = setup();
    await expect(
      service.erase('abcdef1234', T, 'u', 'nope'),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.erase('abcdef1234', T, 'u', ''),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects an already erased customer', async () => {
    const { service } = setup({ erasedAt: new Date() });
    await expect(
      service.erase('abcdef1234', T, 'u', 'Test Person'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('anonymises rows, redacts messages, keeps money, audits without PII', async () => {
    const { service, prisma, audit } = setup();
    const res = await service.erase('abcdef1234', T, 'user-1', 'test person');

    expect(res.erased).toBe(true);
    const upd = prisma.customer.update.mock.calls[0][0];
    expect(upd.where).toEqual({ id: 'abcdef1234' });
    expect(upd.data).toMatchObject({
      name: ERASED_NAME,
      phone: 'erased-abcdef12',
      email: null,
      notes: null,
    });
    expect(upd.data.erasedAt).toBeInstanceOf(Date);
    expect(prisma.visit.updateMany.mock.calls[0][0].data).toMatchObject({
      notes: null,
      feedbackText: null,
      tags: [],
    });
    expect(prisma.appointment.updateMany.mock.calls[0][0].data).toHaveProperty(
      'customerNotes',
      null,
    );
    expect(prisma.message.updateMany.mock.calls[0][0].data).toEqual({
      body: '[redacted]',
      customerPhone: 'erased-abcdef12',
    });
    expect(
      prisma.communicationLog.updateMany.mock.calls[0][0].data,
    ).toMatchObject({ body: null, subject: null });
    expect(prisma.chatSession.deleteMany).toHaveBeenCalled();
    // monetary records are never deleted
    expect(
      prisma.bookingPayment.updateMany.mock.calls[0][0].data,
    ).not.toHaveProperty('amount');
    expect(prisma.customer.delete).not.toHaveBeenCalled();

    const [, , , action, , , , , , , details] = audit.log.mock.calls[0];
    expect(action).toBe('CUSTOMER_ERASE');
    const blob = JSON.stringify(details);
    expect(blob).not.toContain('Test Person');
    expect(blob).not.toContain('27820000001');
    expect(blob).not.toContain('example.test');
  });

  it('keeps health records in a healthcare business and says so', async () => {
    const { service, prisma } = setup();
    prisma.tenant.findUnique.mockResolvedValue({
      businessType: 'HEALTHCARE_CLINIC',
    });
    prisma.clinicalNote.count.mockResolvedValue(2);
    const res = await service.erase('abcdef1234', T, 'u', 'test person');
    expect(res.redacted.medicalRecordsKept).toBe(2);
    expect(prisma.visitRecord.deleteMany).not.toHaveBeenCalled();
    expect(prisma.visitAttachment.deleteMany).not.toHaveBeenCalled();
  });

  it('elsewhere deletes service records and only files of this business', async () => {
    const { service, prisma, storage } = setup();
    prisma.visitAttachment.findMany.mockResolvedValue([
      { url: `/uploads/proofs/${T}/one.jpg` },
      { url: '/uploads/proofs/other-tenant/two.jpg' },
      { url: 'https://elsewhere.test/three.jpg' },
    ]);
    await service.erase('abcdef1234', T, 'u', 'test person');
    expect(prisma.visitRecord.deleteMany).toHaveBeenCalled();
    expect(storage.remove.mock.calls).toEqual([[`proofs/${T}/one.jpg`]]);
  });

  it('accepts the phone number as confirmation', async () => {
    const { service } = setup();
    await expect(
      service.erase('abcdef1234', T, 'u', '082 000 0001'),
    ).resolves.toMatchObject({ erased: true });
  });
});

describe('CustomerCrmService.timeline', () => {
  it('merges sources newest first and paginates with a cursor', async () => {
    const { service, prisma } = build();
    prisma.extendedClient.customer.findFirst.mockResolvedValue(cust());
    prisma.visit.findMany.mockResolvedValue([
      {
        id: 'v1',
        createdAt: new Date('2026-03-03T10:00:00Z'),
        currentState: 'COMPLETED',
        source: 'WALK_IN',
        completedAt: null,
        notes: 'secret',
        service: { name: 'Consult' },
        location: { name: 'Main' },
      },
    ]);
    prisma.bookingPayment.findMany.mockResolvedValue([
      {
        id: 'p1',
        createdAt: new Date('2026-03-02T10:00:00Z'),
        amount: 500,
        currency: 'ZAR',
        status: 'SUCCEEDED',
        method: 'CARD',
        refundedAmount: 0,
      },
    ]);
    prisma.clinicalNote.findMany.mockResolvedValue([
      { id: 'n1', createdAt: new Date('2026-03-01T10:00:00Z'), visitId: 'v1' },
    ]);

    const first = await service.timeline('c1', T, { limit: 2 });
    expect(first.items.map((i) => i.key)).toEqual(['visit:v1', 'payment:p1']);
    expect(first.nextCursor).toBeTruthy();
    expect(JSON.stringify(first)).not.toContain('secret');

    const second = await service.timeline('c1', T, {
      limit: 2,
      cursor: first.nextCursor!,
    });
    expect(second.items.map((i) => i.key)).toEqual(['note:n1']);
    expect(second.nextCursor).toBeNull();
    expect(prisma.visit.findMany.mock.calls[0][0].where.tenantId).toBe(T);
  });

  it('honours the type filter and rejects bad cursors', async () => {
    const { service, prisma } = build();
    prisma.extendedClient.customer.findFirst.mockResolvedValue(cust());
    await service.timeline('c1', T, { types: ['payment'] });
    expect(prisma.visit.findMany).not.toHaveBeenCalled();
    expect(prisma.bookingPayment.findMany).toHaveBeenCalled();
    await expect(
      service.timeline('c1', T, { cursor: '###' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('CustomerCrmService.exportData', () => {
  it('returns held data and audits the access', async () => {
    const { service, prisma, audit } = build();
    prisma.extendedClient.customer.findFirst.mockResolvedValue(cust());
    prisma.patientMedicalProfile.findFirst.mockResolvedValue(null);
    const out = await service.exportData('c1', T, 'u');
    expect(out.customer.name).toBe('Test Person');
    expect(out.visits).toEqual([]);
    expect(audit.log.mock.calls[0][3]).toBe('CUSTOMER_EXPORT');
  });
});
