import { PipeTransform, Type, ValidationPipe } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { resolvePlanTier } from '@yq/shared';
import { PersonalSettingsBodyDto } from '../../auth/dto/auth.dto';
import { PreviewSeriesDto } from '../../booking-rules/dto/booking-rules.dto';
import { ChatMessageDto } from '../../copilot/copilot.service';
import { TenantPaymentsController } from '../../tenant-payments/tenant-payments.controller';
import { StaffWalkInDto } from '../dto/staff-walkin.dto';
import { UpdateVisitDto } from '../dto/update-visit.dto';

/** The same rules as main.ts. What our own pages send must get through them. */
const strict = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
});
const sent = (metatype: Type, body: unknown) =>
  expect(strict.transform(body, { type: 'body', metatype })).resolves;

it('the visit drawer can choose a room, and take it off again', async () => {
  for (const assignedResourceId of ['room-1', null])
    await sent(UpdateVisitDto, { assignedResourceId }).toMatchObject({
      assignedResourceId,
    });
});

it('the last step of sign-up can name any plan on the price list', async () => {
  for (const type of ['BASIC', 'GROWTH', 'STANDARD', 'PREMIUM', 'ENTERPRISE'])
    await sent(PersonalSettingsBodyDto, {
      onboardingCompleted: true,
      signupPlan: resolvePlanTier(type, type),
    }).toBeDefined();
});

it('the card form can say that it paid', async () => {
  const args = Reflect.getMetadata(
    ROUTE_ARGS_METADATA,
    TenantPaymentsController,
    'completePaymentPublic',
  ) as Record<string, { pipes: PipeTransform[] }>;
  const [pipe] = Object.values(args).flatMap((arg) => arg.pipes);
  await expect(
    pipe.transform({ method: 'CARD' }, { type: 'custom' }),
  ).resolves.toEqual({});
});

it('My Desk can ask for a brief', async () => {
  await sent(ChatMessageDto, {
    scope: 'operations',
    message: 'Give a brief',
  }).toBeDefined();
});

it('the booking screens take a big party and a short service', async () => {
  await sent(StaffWalkInDto, {
    serviceId: 's1',
    locationId: 'l1',
    customerName: 'Thandi',
    phone: '+27821110000',
    accompanyingGuests: 99,
  }).toBeDefined();
  const id = '5f0c3c1e-7c35-4a57-9f0e-0c8a3f0f4b11';
  await sent(PreviewSeriesDto, {
    serviceId: id,
    locationId: id,
    firstStart: '2027-01-04T08:00:00.000Z',
    frequency: 'WEEKLY',
    interval: 1,
    occurrences: 4,
    durationMins: 1,
  }).toBeDefined();
});
