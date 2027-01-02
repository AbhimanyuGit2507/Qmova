import { PipeTransform, Type, ValidationPipe } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { PublicCheckinController } from '../../public-checkin/public-checkin.controller';
import { TenantPaymentsController } from '../../tenant-payments/tenant-payments.controller';
import { VisitStepController } from '../../visit-step/visit-step.controller';
import { StaffWalkInDto } from '../dto/staff-walkin.dto';
import { PublicVisitController } from '../public-visit.controller';
import { TokenController } from '../token.controller';
import { VisitController } from '../visit.controller';

/** What the handler of a route gets when a page sends this. */
function handlerGets(controller: Type, method: string, sent: object) {
  const args = Object.values(
    Reflect.getMetadata(ROUTE_ARGS_METADATA, controller, method) as Record<
      string,
      { pipes?: PipeTransform[] }
    >,
  );
  const pipe = args.flatMap((a) => a.pipes ?? [])[0];
  return pipe.transform(JSON.parse(JSON.stringify(sent)), {
    type: 'custom',
  }) as Promise<unknown>;
}

const asJson = (sent: object) => JSON.parse(JSON.stringify(sent)) as object;

const extra = {
  id: 'item-1',
  itemId: 'item-1',
  name: 'Tea',
  category: 'Drinks',
  unitPrice: 2500,
  price: 2500,
  qty: 2,
  lineTotal: 5000,
};
const booking = {
  serviceId: 'svc-1',
  queueId: 'queue-1',
  providerId: 'staff-1',
  scheduledFor: '2027-02-01T08:00:00.000Z',
  formResponses: {
    q_1: '1990-01-01',
    'Date of birth': '1990-01-01',
    date_of_birth: '1990-01-01',
    consent: true,
    allergies: ['nuts', 'milk'],
    guests: 3,
    nothing: null,
    nested: { a: [{ b: 1 }] },
  },
  accompanyingGuests: 2,
  selectedItems: [extra],
};
const person = {
  customerName: 'Thandi',
  phone: '+27821234567',
  email: 'thandi@example.com',
};
const pending = {
  visitIds: ['visit-1', 'visit-2'],
  tokens: ['token-1', 'token-2'],
  idempotencyKey: 'key-1',
};
const intent = {
  amount: 12000,
  visitId: 'visit-1',
  visitStepId: 'step-1',
  customerEmail: 'thandi@example.com',
  customerName: 'Thandi',
  customerPhone: '+27821234567',
  returnOrigin: 'https://shop.example.com',
};

/** As the pages send them (see the callers in frontend/src). */
const SENT: [string, Type, string, object][] = [
  [
    'asking for a booking code',
    TokenController,
    'requestOtp',
    {
      phone: person.phone,
      email: undefined,
      serviceId: 'svc-1',
      payAtCounter: false,
      menuTotal: 0,
      accompanyingGuests: 0,
    },
  ],
  [
    'a booking',
    PublicVisitController,
    'joinMultiple',
    {
      ...person,
      otp: '123456',
      language: 'en',
      payAtCounter: false,
      bookings: [booking, { serviceId: 'svc-2', selectedItems: [] }],
    },
  ],
  [
    'a booking without a code or contact',
    PublicVisitController,
    'joinMultiple',
    { customerName: 'Thandi', bookings: [{ serviceId: 'svc-1' }] },
  ],
  [
    'a kiosk ticket',
    PublicVisitController,
    'joinQueue',
    {
      source: 'KIOSK',
      name: 'Walk-in Guest',
      serviceId: 'svc-1',
      accompanyingGuests: 2,
      phone: '0821234567',
    },
  ],
  [
    'leaving the payment page',
    PublicVisitController,
    'abandonPendingPayment',
    pending,
  ],
  [
    'paying at the desk instead',
    PublicVisitController,
    'confirmCounterPayment',
    pending,
  ],
  [
    'paying at the desk with a code',
    PublicVisitController,
    'confirmCounterPayment',
    {
      visitIds: ['visit-1'],
      token: 'token-1',
      otp: '123456',
      phone: person.phone,
      email: person.email,
    },
  ],
  [
    'following tickets',
    PublicVisitController,
    'statusMultiplePost',
    { tokens: ['token-1'] },
  ],
  [
    'finding tickets back',
    PublicVisitController,
    'recoverTickets',
    { phone: person.phone, tenantId: 'tenant-1', otp: '123456' },
  ],
  [
    'cancelling from the ticket',
    PublicVisitController,
    'cancelPublicVisit',
    { cancelReason: 'Cancelled by customer' },
  ],
  [
    'cancelling from the list of tickets',
    PublicVisitController,
    'cancelPublicVisit',
    { reason: 'Cancelled by customer from status portal' },
  ],
  [
    'checking in from the ticket',
    PublicVisitController,
    'confirmVisit',
    { latitude: -33.92487, longitude: 18.424055 },
  ],
  ['checking in without a location', PublicVisitController, 'confirmVisit', {}],
  [
    'rating a visit',
    PublicVisitController,
    'ratePublicVisit',
    {
      rating: 5,
      feedbackText: 'Good',
      feedbackAnswers: { q1: 4, q2: 'Yes', q3: true },
    },
  ],
  [
    'what a page reports',
    PublicVisitController,
    'recordPortalEvent',
    {
      tenantId: 'tenant-1',
      locationId: 'loc-1',
      serviceId: 'svc-1',
      sessionId: 'session-1',
      eventType: 'OTP_REQUESTED',
      path: '/booking',
      source: 'booking_portal',
      deviceType: 'mobile',
      hasGeolocation: false,
      metadata: { step: 3 },
    },
  ],
  [
    "a customer's form",
    PublicVisitController,
    'submitFormPublic',
    { formData: booking.formResponses },
  ],
  [
    "a customer's order",
    PublicVisitController,
    'submitOrderPublic',
    { selectedItems: [extra] },
  ],
  [
    'a self check-in code',
    PublicCheckinController,
    'verifyOtp',
    {
      phone: person.phone,
      tenantId: 'tenant-1',
      locationId: 'loc-1',
      code: '123456',
    },
  ],
  [
    'a self check-in',
    PublicCheckinController,
    'confirmCheckIn',
    { sessionToken: 'session-1', latitude: -33.9, longitude: 18.4 },
  ],
  [
    'starting an online payment',
    TenantPaymentsController,
    'createPublicPaymentIntent',
    { tenantId: 'tenant-1', ...intent },
  ],
  [
    'starting a payment at the desk',
    TenantPaymentsController,
    'createPaymentIntent',
    { ...intent, appointmentId: 'appt-1', description: 'Deposit' },
  ],
  [
    'recording a payment',
    TenantPaymentsController,
    'recordManualPayment',
    {
      visitId: 'visit-1',
      amount: 0,
      method: 'CASH',
      proofUrl: '/uploads/proofs/slip.png',
      description: 'Complimentary / Free Service',
      sendReceipt: false,
      source: 'CHECKOUT',
    },
  ],
  [
    'finishing an open payment',
    TenantPaymentsController,
    'completePaymentAsStaff',
    {
      method: 'EFT',
      proofUrl: 'REF 123',
      description: 'Paid by EFT',
      sendReceipt: true,
    },
  ],
  [
    'taking a payment that waits at the desk',
    VisitStepController,
    'recordCounterPayment',
    {
      paymentId: 'pay-1',
      amount: 12000,
      method: 'CARD_TERMINAL',
      proofUrl: null,
      notes: null,
      sendReceipt: true,
    },
  ],
  [
    'a form filled in by staff',
    VisitStepController,
    'submitForm',
    { formData: booking.formResponses },
  ],
  [
    'an order taken by staff',
    VisitStepController,
    'submitOrder',
    { selectedItems: [{ name: 'Other', quantity: 1, price: 500 }] },
  ],
  [
    'finishing a visit',
    VisitController,
    'completeService',
    { allowUnpaid: false, forceComplete: true, sendToPay: true },
  ],
  [
    'cancelling a visit',
    VisitController,
    'cancelVisit',
    {
      cancelledBy: 'Sam',
      cancelReason: 'Staff is ill',
      reasonCategory: 'STAFF',
      notes: 'Sorry',
      refundApplicable: true,
      customMessage: 'Sorry',
    },
  ],
  [
    'scanning a ticket',
    VisitController,
    'validateToken',
    { tokenId: 'https://x.test/?t=1', allowEarlyCheckIn: true },
  ],
  [
    'a clinical note',
    VisitController,
    'createClinicalNote',
    {
      symptoms: '',
      diagnosis: 'Flu',
      plan: '',
      vitals: { bp: '120/80', hr: '', temp: '', weight: '' },
      expectedUpdatedAt: null,
    },
  ],
  [
    'a prescription',
    VisitController,
    'updatePrescription',
    {
      medications: [
        {
          name: 'Panado',
          dosage: '500mg',
          frequency: '',
          duration: '',
          instructions: '',
        },
      ],
      notes: '',
      expectedUpdatedAt: '2027-01-01T00:00:00.000Z',
    },
  ],
  [
    'a record of a visit',
    VisitController,
    'saveVisitRecord',
    {
      data: { mileage: '1000', washed: true },
      rows: ['Oil changed'],
      isDraft: false,
      expectedUpdatedAt: null,
    },
  ],
  [
    'a file with a visit',
    VisitController,
    'addVisitAttachment',
    { url: '/uploads/a.pdf', kind: 'PDF', caption: 'a.pdf' },
  ],
];

describe('what the pages send reaches the handler whole', () => {
  it.each(SENT)('%s', async (_what, controller, method, sent) => {
    expect(await handlerGets(controller, method, sent)).toEqual(asJson(sent));
  });

  it('leaves out only what the server works out itself from a booking', async () => {
    const got = await handlerGets(PublicVisitController, 'joinMultiple', {
      ...person,
      bookings: [
        { ...booking, orderSelections: { 'item-1': 2 }, menuTotal: 5000 },
      ],
      inChat: true,
      skipOtp: true,
    });
    expect(got).toEqual({ ...person, bookings: [booking] });
  });

  it('a walk-in added by staff', async () => {
    const sent = {
      ...person,
      locationId: 'loc-1',
      serviceId: 'svc-1',
      accompanyingGuests: 1,
      age: 34,
      gender: 'FEMALE',
      queueId: 'queue-1',
      notes: 'Wheelchair',
      priority: 10,
    };
    // The same pipe as in main.ts.
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    await expect(
      pipe.transform(sent, { type: 'body', metatype: StaffWalkInDto }),
    ).resolves.toEqual(sent);
  });
});

describe('numbers as text stay text, as the services expect both', () => {
  it.each([
    [PublicVisitController, 'runningLate', { minutes: '10' }],
    [PublicVisitController, 'joinQueue', { accompanyingGuests: '' }],
    [
      TenantPaymentsController,
      'createPublicPaymentIntent',
      { tenantId: 't', visitId: 'v', amount: '100' },
    ],
  ])('%p %s', async (controller, method, sent) => {
    expect(await handlerGets(controller, method, sent)).toEqual(sent);
  });
});

describe('a wrong type is refused', () => {
  it.each([
    [PublicVisitController, 'joinMultiple', { bookings: { length: 1 } }],
    [PublicVisitController, 'joinMultiple', { bookings: [{}] }],
    [PublicVisitController, 'joinMultiple', { bookings: ['svc-1'] }],
    [PublicVisitController, 'joinQueue', { name: { first: 'A' } }],
    [PublicVisitController, 'recoverTickets', { tenantId: {}, otp: '1' }],
    [PublicVisitController, 'abandonPendingPayment', { visitIds: [{}] }],
    [PublicVisitController, 'runningLate', { minutes: 'soon' }],
    [PublicCheckinController, 'confirmCheckIn', { sessionToken: {} }],
    [TenantPaymentsController, 'createPublicPaymentIntent', { amount: [] }],
    [TenantPaymentsController, 'recordManualPayment', { amount: 5 }],
    [VisitStepController, 'submitOrder', { selectedItems: ['tea'] }],
  ])('%p %s %j', async (controller, method, sent) => {
    await expect(handlerGets(controller, method, sent)).rejects.toMatchObject({
      status: 400,
    });
  });
});
