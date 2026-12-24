import {
  buildReviewAsk,
  googleReviewUrl,
  isLowCsat,
  longWaitAlertBody,
  lowScoreAlertBody,
  raiseRecoveryAlert,
  waitMinutes,
} from '../csat-recovery';

function fakeDb(existing: unknown = null) {
  return {
    customerConversation: {
      upsert: jest.fn().mockResolvedValue({ id: 'conv-1' }),
    },
    message: {
      findFirst: jest.fn().mockResolvedValue(existing),
      create: jest.fn().mockResolvedValue({ id: 'msg-1' }),
    },
  };
}

describe('buildReviewAsk', () => {
  it('uses the branch link first, then the link of the whole business', () => {
    const tenant = { emailSettings: { googleReviewUrl: 'https://g.page/r/x' } };
    expect(
      googleReviewUrl({ location: { googlePlaceId: 'ChIJ123' }, tenant }),
    ).toBe('https://search.google.com/local/writereview?placeid=ChIJ123');
    expect(googleReviewUrl({ location: null, tenant })).toBe(
      'https://g.page/r/x',
    );
    expect(googleReviewUrl({ location: null, tenant: null })).toBeNull();
  });

  it('asks for a 1 to 5 rating and adds the Google review link when there is one', () => {
    const ask = buildReviewAsk(
      googleReviewUrl({ location: { googlePlaceId: 'ChIJ123' }, tenant: null }),
    );
    expect(ask).toContain('1 to 5');
    expect(ask).toContain(
      'https://search.google.com/local/writereview?placeid=ChIJ123',
    );
  });

  it('asks for a rating without a link when there is none', () => {
    const ask = buildReviewAsk(null);
    expect(ask).toContain('1 to 5');
    expect(ask).not.toContain('writereview');
  });
});

describe('waitMinutes', () => {
  it('returns whole minutes between joining the queue and being served', () => {
    expect(
      waitMinutes('2026-12-20T10:00:00.000Z', '2026-12-20T10:32:40.000Z'),
    ).toBe(32);
  });

  it('returns null when either timestamp is missing', () => {
    expect(waitMinutes(null, '2026-12-20T10:32:00.000Z')).toBeNull();
    expect(waitMinutes('2026-12-20T10:00:00.000Z', undefined)).toBeNull();
  });
});

describe('isLowCsat', () => {
  it('treats 1 to 3 as low and 4 to 5 as not low', () => {
    expect([1, 2, 3].map(isLowCsat)).toEqual([true, true, true]);
    expect([4, 5].map(isLowCsat)).toEqual([false, false]);
  });
});

describe('raiseRecoveryAlert', () => {
  it('files an unread system message in the customer conversation and notifies the inbox', async () => {
    const db = fakeDb();
    const realtime = { broadcastTenantUpdate: jest.fn() };

    const raised = await raiseRecoveryAlert(
      db,
      {
        tenantId: 'ten-1',
        customerPhone: '082 123 4567',
        visitId: 'visit-1',
        body: lowScoreAlertBody(2),
      },
      realtime,
    );

    expect(raised).toBe(true);
    expect(db.customerConversation.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          tenantId_customerPhone: {
            tenantId: 'ten-1',
            customerPhone: '27821234567',
          },
        },
      }),
    );
    expect(db.message.create).toHaveBeenCalledWith({
      data: {
        tenantId: 'ten-1',
        customerPhone: '27821234567',
        conversationId: 'conv-1',
        visitId: 'visit-1',
        body: '🚨 Low Score Alert: Customer rated their experience 2/5.',
        sender: 'SYSTEM',
        isRead: false,
      },
    });
    expect(realtime.broadcastTenantUpdate).toHaveBeenCalledWith(
      'ten-1',
      'NEW_INBOX_MESSAGE',
      { phone: '27821234567', conversationId: 'conv-1' },
    );
  });

  it('does not file the same alert twice for one visit', async () => {
    const db = fakeDb({ id: 'msg-existing' });

    const raised = await raiseRecoveryAlert(db, {
      tenantId: 'ten-1',
      customerPhone: '27821234567',
      visitId: 'visit-1',
      body: longWaitAlertBody({
        customerName: 'Thabo',
        displayId: 'A-012',
        waitMins: 32,
        thresholdMins: 15,
      }),
    });

    expect(raised).toBe(false);
    expect(db.message.create).not.toHaveBeenCalled();
  });

  it('does nothing when the customer has no phone number', async () => {
    const db = fakeDb();

    const raised = await raiseRecoveryAlert(db, {
      tenantId: 'ten-1',
      customerPhone: null,
      visitId: 'visit-1',
      body: lowScoreAlertBody(1),
    });

    expect(raised).toBe(false);
    expect(db.customerConversation.upsert).not.toHaveBeenCalled();
    expect(db.message.create).not.toHaveBeenCalled();
  });
});

describe('longWaitAlertBody', () => {
  it('names the customer, ticket, wait and threshold', () => {
    const body = longWaitAlertBody({
      customerName: 'Thabo',
      displayId: 'A-012',
      waitMins: 32,
      thresholdMins: 15,
    });
    expect(body).toContain('Long Wait Alert');
    expect(body).toContain('Thabo');
    expect(body).toContain('A-012');
    expect(body).toContain('32 min');
    expect(body).toContain('15 min');
  });
});
