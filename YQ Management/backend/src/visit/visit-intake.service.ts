import {
  Injectable,
  Logger,
  Inject,
  forwardRef,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateVisitDto } from './dto/create-visit.dto';
import { RedisService } from '../redis/redis.service';
import { SubscriptionService } from '../subscription/subscription.service';
import { AppointmentService } from '../appointment/appointment.service';
import { claimSlot } from '../booking/slot-capacity';
import { BOOKING_TX } from '../common/tx-options';
import { assertTenantOwns } from '../common/tenant-ownership';
import { toZonedTime, fromZonedTime } from 'date-fns-tz';
import {
  minutesUntilClose,
  readSmartRules,
  waitRunsPastClose,
} from '../location/smart-rules';
import { computeOnlinePaymentEligibility } from './online-payment-eligibility';
import { ServiceService } from '../service/service.service';
import { BlockOffService } from '../block-off/block-off.service';
import { VisitStepService } from '../visit-step/visit-step.service';
import { VisitLifecycleService } from './visit-lifecycle.service';
import { acceptsWalkIns } from '../queue/walk-in';
import { ticketNumber } from './display-id';
import { isKioskKey } from '../common/kiosk-key';
import { cleanPhone } from '../common/phone-input';
import { getPhoneLookupVariants } from '../utils/phone.util';

/** How visits get created: staff walk-ins, joining a queue (one or several services), appointment check-in and the daily ticket numbers. */
@Injectable()
export class VisitIntakeService {
  private readonly logger = new Logger(VisitIntakeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redisService: RedisService,
    @Inject(forwardRef(() => SubscriptionService))
    private readonly subscriptionService: SubscriptionService,
    @Inject(forwardRef(() => AppointmentService))
    private readonly appointmentService: AppointmentService,
    @Inject(forwardRef(() => ServiceService))
    private readonly serviceService: ServiceService,
    @Inject(forwardRef(() => BlockOffService))
    private readonly blockOffService: BlockOffService,
    private readonly visitStepService: VisitStepService,
    private readonly lifecycleService: VisitLifecycleService,
  ) {}

  /** Numbers the visit as the last step of the booking transaction. */
  private async assignTicketNumber(
    tx: any,
    visit: { id: string; tenantId: string },
    line: {
      locationId?: string | null;
      timezone?: string | null;
      config?: unknown;
    },
  ): Promise<string> {
    const displayId = await ticketNumber(tx, this.redisService.client, {
      tenantId: visit.tenantId,
      locationId: line.locationId || 'unknown',
      timezone: line.timezone,
      config: line.config,
    });
    await tx.visit.update({ where: { id: visit.id }, data: { displayId } });
    return displayId;
  }

  // Basic CRUD for controllers
  async create(createVisitDto: CreateVisitDto) {
    if (createVisitDto.tenantId) {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayVisitCount = await this.prisma.visit.count({
        where: {
          tenantId: createVisitDto.tenantId,
          createdAt: { gte: todayStart },
        },
      });
      await this.subscriptionService.checkLimit(
        createVisitDto.tenantId,
        'visits',
        todayVisitCount,
      );
    }
    await assertTenantOwns(this.prisma, createVisitDto.tenantId, {
      customerId: createVisitDto.customerId,
      locationId: createVisitDto.locationId,
      serviceId: createVisitDto.serviceId,
      queueId: createVisitDto.queueId,
      staffId: createVisitDto.assignedStaffId,
      resourceId: createVisitDto.assignedResourceId,
    });
    const { appointmentId, ...data } = createVisitDto;
    if (appointmentId) {
      const appt = await this.prisma.appointment.findFirst({
        where: { id: appointmentId, tenantId: createVisitDto.tenantId },
        select: { id: true },
      });
      if (!appt) throw new BadRequestException('Appointment not found');
    }
    return this.prisma.visit.create({
      data: { ...data, appointmentId },
    });
  }

  /**
   * Staff-initiated walk-in: finds (or uses provided) queue for the location+service,
   * then routes through joinQueue to guarantee flow steps are always instantiated.
   */
  async staffWalkIn(
    tenantId: string,
    operatorId: string,
    dto: {
      customerName: string;
      phone?: string;
      email?: string;
      age?: number;
      gender?: string;
      locationId: string;
      serviceId: string;
      queueId?: string;
      accompanyingGuests?: number;
      notes?: string;
      priority?: number;
      metadata?: Record<string, any>;
      formResponses?: Record<string, any>;
    },
  ) {
    await assertTenantOwns(this.prisma, tenantId, {
      locationId: dto.locationId,
      serviceId: dto.serviceId,
      queueId: dto.queueId,
    });

    // 1. Resolve queue: use provided queueId or find the first active queue at location that serves this service
    let resolvedQueueId = dto.queueId;
    if (!resolvedQueueId) {
      let queue = await this.prisma.queue.findFirst({
        where: {
          tenantId,
          locationId: dto.locationId,
          status: 'ACTIVE',
          services: { some: { id: dto.serviceId } },
        },
        orderBy: { createdAt: 'asc' },
      });
      if (!queue) {
        queue = await this.prisma.queue.findFirst({
          where: {
            tenantId,
            locationId: dto.locationId,
            status: { not: 'CLOSED' },
            services: { some: { id: dto.serviceId } },
          },
          orderBy: { createdAt: 'asc' },
        });
      }
      if (!queue) {
        throw new BadRequestException(
          'No open queue found for this location and service. Please open a queue first or specify one manually.',
        );
      }
      resolvedQueueId = queue.id;
    }

    // 2. Use joinQueue which handles: customer upsert, token generation, flow instantiation, outbox events
    const result = await this.joinQueue(
      resolvedQueueId,
      {
        name: dto.customerName,
        phone: dto.phone || null,
        email: dto.email || null,
        serviceId: dto.serviceId,
        accompanyingGuests: dto.accompanyingGuests ?? 0,
        metadata: dto.metadata,
        formResponses: dto.formResponses,
      },
      { staff: true },
    );

    // 3. Patch additional staff-only fields: age, gender, notes, priority, operatorId
    const updates: any = { operatorId };
    if (dto.notes) updates.notes = dto.notes;
    if (dto.priority !== undefined) updates.priority = dto.priority;
    if (dto.email || dto.age || dto.gender) {
      const existingMeta = (result.metadata as Record<string, any>) || {};
      const metaUpdate: any = { ...existingMeta };
      if (dto.email) metaUpdate.email = dto.email;
      if (dto.age) metaUpdate.age = dto.age;
      if (dto.gender) metaUpdate.gender = dto.gender;
      updates.metadata = metaUpdate;
    }

    if (Object.keys(updates).length > 0) {
      await this.prisma.visit.update({
        where: { id: result.id },
        data: updates,
      });
    }

    return result;
  }

  async joinQueue(
    queueId: string,
    customerData: {
      name: string;
      phone?: string | null;
      email?: string | null;
      serviceId?: string;
      accompanyingGuests?: number;
      metadata?: Record<string, any>;
      formResponses?: Record<string, any>;
    },
    /** publicPhone: the number came from a public form, so validate and normalise it. */
    /** appointment: checking in an existing booking, so walk-in rules do not apply. */
    opts: {
      staff?: boolean;
      publicPhone?: boolean;
      appointment?: boolean;
      /** Proof that the join comes from the business's own kiosk. */
      kioskKey?: string;
    } = {},
  ) {
    const queue = await this.prisma.queue.findUnique({
      where: { id: queueId },
      include: { services: true, location: true },
    });

    if (!queue) throw new NotFoundException('Queue not found');
    if (!queue.services || queue.services.length === 0) {
      throw new BadRequestException('Queue has no linked services');
    }

    if (queue.status === 'CLOSED') {
      throw new BadRequestException('QUEUE_CLOSED');
    }

    const isBlocked = await this.blockOffService.isTimeBlocked(
      queue.tenantId,
      queue.locationId,
      queue.id,
      new Date(),
    );
    if (isBlocked.blocked) {
      throw new BadRequestException(`QUEUE_BLOCKED:${isBlocked.reason}`);
    }

    if (queue.maxCapacity && queue.maxCapacity > 0) {
      const activeCount = await this.prisma.visit.count({
        where: {
          queueId,
          currentState: { in: ['WAITING', 'CHECKED_IN'] },
        },
      });
      if (activeCount >= queue.maxCapacity) {
        throw new BadRequestException('QUEUE_FULL');
      }
    }

    // Staff can add anyone; self-serve joins default to a walk-in service.
    let serviceId = (
      (!opts.staff && queue.services.find(acceptsWalkIns)) ||
      queue.services[0]
    ).id;
    if (customerData.serviceId) {
      const validService = queue.services.find(
        (s) => s.id === customerData.serviceId,
      );
      if (!validService) {
        throw new BadRequestException('Invalid service ID for this queue');
      }
      serviceId = validService.id;
    }

    // Staff can always add a walk-in; only self-serve joins are limited.
    if (!opts.staff) {
      const svc = queue.services.find((s) => s.id === serviceId)!;
      if (!opts.appointment && !acceptsWalkIns(svc)) {
        throw new BadRequestException(
          `Service ${svc.name} accepts scheduled appointments only and is closed for walk-ins.`,
        );
      }
      await this.assertWalkInBeforeClose(
        { ...svc, location: queue.location },
        queueId,
      );
    }

    const locationId = queue.locationId;
    if (!locationId)
      throw new BadRequestException('Queue is not assigned to a Location');

    // FIX (2C): Check subscription visit quota before creating a new visit.
    // Runs before the write transaction so it never needs a second connection.
    {
      const tz = queue.location?.timezone || 'UTC';
      const zonedNow = toZonedTime(new Date(), tz);
      zonedNow.setHours(0, 0, 0, 0);
      const todayStart = fromZonedTime(zonedNow, tz);

      const todayVisitCount = await this.prisma.visit.count({
        where: { tenantId: queue.tenantId, createdAt: { gte: todayStart } },
      });
      await this.subscriptionService.checkLimit(
        queue.tenantId,
        'visits',
        todayVisitCount,
      );
    }

    const result = await this.prisma.$transaction(async (tx) => {
      const normalizedEmail = customerData.email?.trim().toLowerCase() || null;
      const phone =
        opts.publicPhone && customerData.phone
          ? cleanPhone(customerData.phone, queue.location?.timezone)
          : customerData.phone;
      const contactOr: any[] = [];
      if (phone) {
        contactOr.push({ phone: { in: getPhoneLookupVariants(phone) } });
      }
      if (normalizedEmail) contactOr.push({ email: normalizedEmail });

      let customer =
        contactOr.length > 0
          ? await tx.customer.findFirst({
              where: {
                tenantId: queue.tenantId,
                OR: contactOr,
              },
            })
          : null;

      if (!customer) {
        customer = await tx.customer.create({
          data: {
            tenantId: queue.tenantId,
            name: customerData.name || 'Walk-in',
            phone: phone || null,
            email: normalizedEmail,
          },
        });
      } else if (normalizedEmail && !customer.email) {
        customer = await tx.customer.update({
          where: { id: customer.id },
          data: { email: normalizedEmail },
        });
      }

      const visit = await tx.visit.create({
        data: {
          tenantId: queue.tenantId,
          customerId: customer.id,
          locationId: locationId,
          queueId,
          serviceId,
          currentState: 'WAITING',
          source: isKioskKey(queue.tenantId, opts.kioskKey)
            ? 'KIOSK'
            : undefined,
          waitingStart: new Date(),
          accompanyingGuests: customerData.accompanyingGuests || 0,
          metadata: {
            customerName: customerData.name,
            phone,
            ...(normalizedEmail ? { email: normalizedEmail } : {}),
            ...(customerData.metadata || {}),
          },
          formResponses: customerData.formResponses || undefined,
        },
      });

      if (visit.serviceId) {
        await this.visitStepService.instantiateStepsForVisit(
          visit.tenantId,
          visit.id,
          visit.serviceId,
          {
            accompanyingGuests: visit.accompanyingGuests || 0,
            metadata: (visit.metadata as Record<string, any>) || undefined,
            formResponses:
              (visit.formResponses as Record<string, any>) || undefined,
          },
          tx,
        );
      }

      const displayId = await this.assignTicketNumber(tx, visit, {
        locationId,
        timezone: queue.location?.timezone,
        config: queue.tokenDisplayConfig,
      });

      if (visit.currentState !== 'PENDING_PAYMENT') {
        await tx.outboxEvent.create({
          data: {
            type: 'VISIT_CREATED',
            payload: {
              visitId: visit.id,
              queueId: queue.id,
              tenantId: queue.tenantId,
              displayId,
            },
          },
        });
      }

      return { ...visit, displayId };
    }, BOOKING_TX);

    return result;
  }

  async joinMultiple(data: {
    customerName: string;
    phone?: string | null;
    email?: string | null;
    otp?: string;
    language?: string;
    payAtCounter?: boolean;
    skipOtp?: boolean;
    bookings: {
      serviceId: string;
      queueId?: string;
      providerId?: string;
      scheduledFor?: string;
      formResponses?: any;
      accompanyingGuests?: number;
      itinerary?: any;
      menuTotal?: number;
      selectedItems?: any[];
      orderSelections?: any[];
    }[];
    /** The phone came from a public form: validate and normalise it. */
    publicPhone?: boolean;
  }) {
    if (!data.bookings || data.bookings.length === 0) {
      throw new BadRequestException('No bookings provided');
    }

    // Everything that only READS (validation, OTP check, slot/limit/walk-in
    // rules) runs here, on the pool, BEFORE the write transaction opens. The
    // transaction below then holds one connection for the shortest possible
    // time and never reaches back to the root client (pool starvation).
    const db = this.prisma;
    let bookingPhone = data.phone;
    // OTP codes are claimed atomically (GETDEL) so one code can book only once
    // even under concurrent requests. If the booking then fails, the claimed
    // codes are put back so the customer's retry still works.
    const otpClaimed: Array<{ key: string; value: string }> = [];
    const restoreOtp = async () => {
      await Promise.all(
        otpClaimed
          .splice(0)
          .map((c) =>
            this.redisService.client
              .set(c.key, c.value, 'EX', 300, 'NX')
              .catch((e) => console.error('Failed to restore booking OTP', e)),
          ),
      );
    };
    const claimOtp = async (
      keys: Array<string | null>,
      failsKey: string,
      expected: string,
    ): Promise<boolean> => {
      let won = false;
      for (const key of keys) {
        if (!key) continue;
        const value = await this.redisService.client.getdel(key);
        if (value === null) continue;
        if (value === expected) won = true;
        otpClaimed.push({ key, value });
      }
      if (won) await this.redisService.client.del(failsKey);
      return won;
    };
    const prepared = await (async () => {
      // Find the first service to get tenantId and locationId (assuming all bookings are for the same location/tenant)
      const firstService = await db.service.findUnique({
        where: { id: data.bookings[0].serviceId },
        include: { queues: true, location: true },
      });
      if (!firstService) throw new BadRequestException('Service not found');

      const tenantId = firstService.tenantId;
      const locationId = firstService.locationId;
      // Checked before any OTP is used up. OTP keys keep the number as sent.
      bookingPhone =
        data.publicPhone && data.phone
          ? cleanPhone(data.phone, firstService.location?.timezone)
          : data.phone;

      const tenant = await db.tenant.findUnique({
        where: { id: tenantId },
        include: { paymentAccount: true },
      });

      const paymentAcc = tenant?.paymentAccount;
      const isOnlinePaymentsEnabled = paymentAcc?.accountStatus === 'ENABLED';
      const isStripeReady = Boolean(
        paymentAcc?.chargesEnabled && paymentAcc?.connectedAccountId,
      );
      const isPaystackReady = Boolean(paymentAcc?.paystackSubaccountCode);
      const hasActiveGateway =
        isOnlinePaymentsEnabled &&
        (paymentAcc?.provider === 'paystack'
          ? isPaystackReady
          : paymentAcc?.provider === 'stripe'
            ? isStripeReady
            : isPaystackReady || isStripeReady);

      // Check if online payment is strictly required (including gateway minimum threshold)
      const firstFlow = await db.serviceFlow.findFirst({
        where: { serviceId: firstService.id, isActive: true },
      });
      const firstEligibility = computeOnlinePaymentEligibility({
        paymentAccount: tenant?.paymentAccount,
        service: firstService,
        serviceFlow: firstFlow,
        accompanyingGuests: data.bookings[0]?.accompanyingGuests,
        menuTotalCents: data.bookings[0]?.menuTotal,
        payAtCounter: data.payAtCounter,
      });
      const canBypassOtpForStrictOnline =
        firstEligibility.isOnlineBooking &&
        !firstEligibility.allowsCounterFallback;
      let otpVerifiedForBooking = Boolean(data.skipOtp);

      // OTP verification for bookings unless strictly online-only payment applies
      if (!data.skipOtp && !canBypassOtpForStrictOnline) {
        const custExp =
          (tenant?.customerExperience as Record<string, any> | null) || {};
        const otpPolicyEnabled =
          tenant?.selfServeOtpEnabled !== false &&
          custExp?.otp?.requiredOnBooking !== false;
        const allowedChannels: string[] = Array.isArray(custExp?.otp?.channels)
          ? custExp.otp.channels
          : ['whatsapp', 'email'];
        const hasWhatsappChannel = Boolean(
          tenant?.whatsappConnected &&
          data.phone &&
          allowedChannels.includes('whatsapp'),
        );
        const hasEmailChannel = Boolean(
          data.email && allowedChannels.includes('email'),
        );

        const scopedPhoneKey = data.phone
          ? `otp:booking:${tenantId}:${data.phone}`
          : null;
        const legacyPhoneKey = data.phone ? `otp:booking:${data.phone}` : null;
        const emailNorm = data.email?.trim().toLowerCase();
        const scopedEmailKey = emailNorm
          ? `otp:booking:${tenantId}:${emailNorm}`
          : null;
        const legacyEmailKey = emailNorm ? `otp:booking:${emailNorm}` : null;

        const [
          storedScopedPhone,
          storedLegacyPhone,
          storedScopedEmail,
          storedLegacyEmail,
        ] = await Promise.all([
          scopedPhoneKey ? this.redisService.client.get(scopedPhoneKey) : null,
          legacyPhoneKey ? this.redisService.client.get(legacyPhoneKey) : null,
          scopedEmailKey ? this.redisService.client.get(scopedEmailKey) : null,
          legacyEmailKey ? this.redisService.client.get(legacyEmailKey) : null,
        ]);

        const storedPhoneOtp = storedScopedPhone || storedLegacyPhone;
        const storedEmailOtp = storedScopedEmail || storedLegacyEmail;

        const requireOtp =
          otpPolicyEnabled &&
          (hasWhatsappChannel ||
            hasEmailChannel ||
            Boolean(data.otp) ||
            Boolean(storedPhoneOtp) ||
            Boolean(storedEmailOtp));

        if (requireOtp) {
          const failsKey = `otp:booking:fails:${tenantId}:${emailNorm || data.phone}`;
          const failsCount = Number(
            (await this.redisService.client.get(failsKey)) || 0,
          );
          if (failsCount >= 5) {
            throw new BadRequestException(
              'Too many invalid verification attempts. Please request a new OTP.',
            );
          }

          if (!data.otp) {
            throw new BadRequestException('OTP is required');
          }
          if (
            scopedPhoneKey &&
            storedPhoneOtp === data.otp &&
            (await claimOtp(
              [scopedPhoneKey, legacyPhoneKey],
              failsKey,
              data.otp,
            ))
          ) {
            otpVerifiedForBooking = true;
          } else if (
            scopedEmailKey &&
            storedEmailOtp === data.otp &&
            (await claimOtp(
              [scopedEmailKey, legacyEmailKey],
              failsKey,
              data.otp,
            ))
          ) {
            otpVerifiedForBooking = true;
          } else {
            const nextFails = await this.redisService.client.incr(failsKey);
            if (nextFails === 1) {
              await this.redisService.client.expire(failsKey, 300);
            }
            throw new BadRequestException('Invalid or expired OTP');
          }
        } else {
          otpVerifiedForBooking = true;
        }
      }

      if (!locationId)
        throw new BadRequestException('Service is not assigned to a Location');

      const plans: Array<{
        booking: (typeof data.bookings)[number];
        service: any;
        queueId: string;
        q: any;
        scheduledTime: Date | undefined;
        currentState: string;
        bookingFlow: any;
        hasActiveGateway: boolean;
      }> = [];

      for (const booking of data.bookings) {
        const service = await db.service.findUnique({
          where: { id: booking.serviceId },
          include: { queues: true, location: true },
        });

        if (!service)
          throw new BadRequestException(
            `Service ${booking.serviceId} not found`,
          );

        let queueId = booking.queueId;

        if (!queueId) {
          const activeQueues = service.queues.filter(
            (q) => q.status === 'ACTIVE',
          );
          if (activeQueues.length > 0) {
            queueId = activeQueues[0].id;
          } else {
            throw new BadRequestException(
              `No active queue found for service ${service.name}`,
            );
          }
        } else {
          const queue = await db.queue.findUnique({ where: { id: queueId } });
          if (!queue || queue.status !== 'ACTIVE') {
            throw new BadRequestException(
              `Queue ${queueId} is not active or doesn't exist`,
            );
          }
        }

        const q = await db.queue.findUnique({
          where: { id: queueId },
          include: { location: true },
        });

        let scheduledTime: Date | undefined;
        let currentState = 'WAITING';

        if (booking.scheduledFor && service.allowAppointments) {
          scheduledTime = new Date(booking.scheduledFor);
          currentState = service.requireManualCheckIn ? 'CREATED' : 'SCHEDULED';
        }

        // Flow-level payment timing (CHECKIN | CHECKOUT | NONE) overrides the
        // legacy service-level payment mode when an active flow exists.
        const bookingFlow = await db.serviceFlow.findUnique({
          where: { serviceId: service.id },
          select: { isActive: true, paymentTiming: true, checkinPayMode: true },
        });
        const paymentAccount = await db.tenantPaymentAccount.findUnique({
          where: { tenantId: service.tenantId },
          select: {
            chargesEnabled: true,
            connectedAccountId: true,
            paystackSubaccountCode: true,
            provider: true,
            accountStatus: true,
          },
        });
        const isOnlinePaymentsEnabled =
          paymentAccount?.accountStatus === 'ENABLED';
        const isStripeReady = Boolean(
          paymentAccount?.chargesEnabled && paymentAccount?.connectedAccountId,
        );
        const isPaystackReady = Boolean(paymentAccount?.paystackSubaccountCode);
        const hasActiveGateway =
          isOnlinePaymentsEnabled &&
          (paymentAccount?.provider === 'paystack'
            ? isPaystackReady
            : paymentAccount?.provider === 'stripe'
              ? isStripeReady
              : isPaystackReady || isStripeReady);
        const isPaystackActive =
          paymentAccount?.provider === 'paystack' && isPaystackReady;
        const payMode = bookingFlow?.checkinPayMode ?? 'COUNTER_ONLY';

        // Check currency-specific transaction limits
        const minAmountsInCents: Record<string, number> = {
          zar: 800, // R8.00 meets Stripe minimum requirement
          gbp: 30, // 30p
          usd: 50, // $0.50
          eur: 50, // €0.50
        };
        const serviceCurrency = (service.priceCurrency || 'zar').toLowerCase();
        // Paystack supports amounts starting from R1.00 (100 cents), Stripe from R8.00 (800 cents)
        const minRequiredAmount = isPaystackActive
          ? 100
          : minAmountsInCents[serviceCurrency] || 50;
        const menuTotalCents = Number((booking as any).menuTotal || 0);
        const totalBookingPrice = Math.round(
          (service.basePrice ?? 0) * (1 + (booking.accompanyingGuests || 0)) +
            menuTotalCents,
        );
        const canChargeOnline = totalBookingPrice >= minRequiredAmount;

        const isServiceConfiguredForOnline = bookingFlow?.isActive
          ? (bookingFlow.paymentTiming === 'BOOKING' ||
              bookingFlow.paymentTiming === 'CHECKIN') &&
            totalBookingPrice > 0 &&
            payMode !== 'COUNTER_ONLY'
          : (service.paymentMode === 'PREPAY' ||
              service.paymentMode === 'OPTIONAL_PREPAY' ||
              service.paymentMode === 'PAY_AT_SERVICE') &&
            totalBookingPrice > 0;

        // Fallback Architecture: If service is configured for online payment, but tenant gateway is offline/disabled:
        if (
          isServiceConfiguredForOnline &&
          !hasActiveGateway &&
          !data.payAtCounter
        ) {
          if (service.allowOfflinePayment === false) {
            throw new BadRequestException(
              'Online card payment is temporarily unavailable for this service. Please contact our front desk to complete your reservation.',
            );
          }
          // Fallback allowed: gracefully proceed as counter payment
        }

        const holdForBookingPayment =
          !data.payAtCounter &&
          hasActiveGateway &&
          isServiceConfiguredForOnline &&
          canChargeOnline;

        if (holdForBookingPayment && !(data as any).paymentId) {
          currentState = 'PENDING_PAYMENT';
        }

        if (scheduledTime) {
          // Verify that this slot is actually valid within business hours
          // Timezone manipulation makes the simple string split unreliable if UTC date falls on previous day.
          // Let getAvailableSlots handle the raw date lookup using its internal timezone logic.
          const localDateStr = new Intl.DateTimeFormat('en-CA', {
            timeZone: service.location?.timezone || 'UTC',
          }).format(scheduledTime);
          const availableSlots = await this.serviceService.getAvailableSlots(
            service.id,
            localDateStr,
            booking.providerId || undefined,
          );
          const requestedSlot = scheduledTime.toISOString();

          if (scheduledTime.getTime() <= Date.now()) {
            throw new BadRequestException(
              'That time has already passed. Please pick another time.',
            );
          }
          const slot = availableSlots.find((s) => s.time === requestedSlot);
          if (!slot) {
            throw new BadRequestException(
              `The selected time slot is outside of operational hours or invalid for service ${service.name}`,
            );
          }
          if (!slot.available) {
            throw new ConflictException({
              code: 'SLOT_TAKEN',
              message:
                'That time was just booked by someone else. Please pick another time.',
            });
          }
          // claimSlot (inside the write transaction) stays the authority
          // under the row lock.
        } else {
          // Walk-in booking - check walkInEnabled toggle and if the service is open right now
          const commCfg =
            (service.communicationConfig as Record<string, any> | null) || {};
          if (commCfg.walkInEnabled === false) {
            throw new BadRequestException(
              `Service ${service.name} accepts scheduled appointments only and is closed for walk-ins.`,
            );
          }
          const isOpenNow = await this.serviceService.isServiceOpen(
            service,
            new Date(),
          );
          if (!isOpenNow) {
            throw new BadRequestException(
              `Service ${service.name} is currently closed.`,
            );
          }
          await this.assertWalkInBeforeClose(service, queueId);
        }

        // Check subscription visit/ticket daily & trial limits
        const tz = service.location?.timezone || 'UTC';
        const zonedNow = toZonedTime(new Date(), tz);
        zonedNow.setHours(0, 0, 0, 0);
        const todayStart = fromZonedTime(zonedNow, tz);
        const todayVisitCount = await db.visit.count({
          where: { tenantId, createdAt: { gte: todayStart } },
        });
        await this.subscriptionService.checkLimit(
          tenantId,
          'visits',
          todayVisitCount + plans.length,
        );

        plans.push({
          booking,
          service,
          queueId,
          q,
          scheduledTime,
          currentState,
          bookingFlow,
          hasActiveGateway,
        });
      }

      return { tenantId, locationId, plans, otpVerifiedForBooking };
    })().catch(async (e: unknown) => {
      await restoreOtp();
      throw e;
    });

    const result = await this.prisma
      .$transaction(async (tx) => {
        const { tenantId, locationId, plans, otpVerifiedForBooking } = prepared;
        let customer = await tx.customer.findFirst({
          where: {
            tenantId,
            OR: [
              ...(bookingPhone
                ? [{ phone: { in: getPhoneLookupVariants(bookingPhone) } }]
                : []),
              ...(data.email ? [{ email: data.email }] : []),
            ],
          },
        });

        if (!customer) {
          customer = await tx.customer.create({
            data: {
              tenantId,
              name: data.customerName || 'Walk-in',
              phone: bookingPhone,
              email: data.email || null,
            },
          });
        } else if (data.email && !customer.email) {
          customer = await tx.customer.update({
            where: { id: customer.id },
            data: { email: data.email },
          });
        }

        const visits = [];
        const lines: Array<{
          locationId?: string | null;
          timezone?: string | null;
          config?: unknown;
        }> = [];

        for (const plan of plans) {
          const {
            booking,
            service,
            queueId,
            q,
            scheduledTime,
            currentState,
            bookingFlow,
            hasActiveGateway,
          } = plan;

          if (scheduledTime) {
            // Lock the service and check capacity (visits + staff appointments).
            await claimSlot(tx, service, scheduledTime, {
              staffId: booking.providerId || null,
            });
          }

          // The Schedule page, reminders, waitlist and fees work off the
          // appointment. The linked visit is what holds the slot.
          const appointment = scheduledTime
            ? await tx.appointment.create({
                data: {
                  tenantId,
                  customerId: customer.id,
                  locationId,
                  serviceId: service.id,
                  staffId: booking.providerId || null,
                  scheduledStart: scheduledTime,
                  scheduledEnd: new Date(
                    scheduledTime.getTime() +
                      (service.expectedDuration || 30) * 60_000,
                  ),
                  status:
                    currentState === 'PENDING_PAYMENT'
                      ? 'PENDING_VERIFICATION'
                      : 'SCHEDULED',
                  bookingSource: 'APPOINTMENT',
                  formData: booking.formResponses || undefined,
                },
              })
            : null;

          const visit = await tx.visit.create({
            data: {
              tenantId,
              appointmentId: appointment?.id,
              customerId: customer.id,
              locationId: locationId,
              queueId,
              serviceId: service.id,
              source: scheduledTime ? 'APPOINTMENT' : 'WALK_IN',
              assignedStaffId: booking.providerId || null,
              currentState: currentState as any,
              scheduledTime,
              priority: scheduledTime ? 10 : 0,
              waitingStart: currentState === 'WAITING' ? new Date() : null,
              language: data.language || 'en',
              accompanyingGuests: booking.accompanyingGuests || 0,
              formResponses: booking.formResponses || {},
              itinerary: booking.itinerary || null,
              metadata: {
                customerName: data.customerName,
                phone: bookingPhone,
                otpVerified: otpVerifiedForBooking,
                selectedItems: (booking as any).selectedItems || undefined,
                orderSelections: (booking as any).orderSelections || undefined,
                menuTotal: (booking as any).menuTotal || undefined,
              },
            },
          });

          // FIX (6B): Removed inline WhatsApp call from joinMultiple.
          // WhatsApp confirmation is now handled by OutboxProcessorService when it processes
          // the VISIT_CREATED outbox event above. This ensures atomicity: the visit is committed
          // to the DB first, and then notification fires asynchronously — a WhatsApp failure
          // cannot cause the DB transaction to roll back or retry.

          if (visit.serviceId) {
            await this.visitStepService.instantiateStepsForVisit(
              visit.tenantId,
              visit.id,
              visit.serviceId,
              {
                accompanyingGuests: visit.accompanyingGuests || 0,
                formResponses:
                  (visit.formResponses as Record<string, any>) || undefined,
                metadata: (visit.metadata as Record<string, any>) || undefined,
                selectedItems: (booking as any).selectedItems || undefined,
                orderSelections: (booking as any).orderSelections || undefined,
              },
              tx,
            );
          }

          lines.push({
            locationId: q?.locationId,
            timezone: q?.location?.timezone,
            config: q?.tokenDisplayConfig,
          });
          visits.push({
            ...visit,
            flow: bookingFlow
              ? {
                  paymentTiming: bookingFlow.paymentTiming,
                  checkinPayMode: bookingFlow.checkinPayMode,
                  stripeEnabled: hasActiveGateway,
                }
              : null,
          });
        }

        // Numbered only now, so a booking refused above uses up no number.
        for (const [i, visit] of visits.entries()) {
          const displayId = await this.assignTicketNumber(tx, visit, lines[i]);
          visit.displayId = displayId;
          // Only emit VISIT_CREATED if the visit is confirmed and not waiting for online booking payment
          if (visit.currentState !== 'PENDING_PAYMENT') {
            await tx.outboxEvent.create({
              data: {
                type: 'VISIT_CREATED',
                payload: {
                  visitId: visit.id,
                  queueId: visit.queueId,
                  tenantId,
                  displayId,
                },
              },
            });
          }
        }

        return visits;
      }, BOOKING_TX)
      .catch(async (e: unknown) => {
        await restoreOtp();
        throw e;
      });

    // Zero-Latency Event Streaming: Wake up the outbox processor immediately
    this.redisService.client
      .publish('outbox_events', 'WAKE_UP')
      .catch((e) => console.error('Failed to publish outbox wake-up event', e));

    return result;
  }

  /**
   * Smart Rule "stop walk-ins when the wait runs past closing". Nobody
   * already waiting is touched; this only refuses the new join.
   */
  private async assertWalkInBeforeClose(
    service: {
      name: string;
      expectedDuration: number;
      concurrentSlots: number;
      useLocationHours?: boolean | null;
      businessHoursOverride?: unknown;
      location?: {
        timezone?: string | null;
        businessHours?: unknown;
        smartRules?: unknown;
      } | null;
    },
    queueId: string,
  ) {
    if (!readSmartRules(service.location?.smartRules).stopWalkInsPastClosing)
      return;
    const minutesLeft = minutesUntilClose(service);
    if (minutesLeft === null) return;
    const waiting = await this.prisma.visit.count({
      where: { queueId, currentState: { in: ['WAITING', 'CHECKED_IN'] } },
    });
    if (
      waitRunsPastClose({
        waiting,
        expectedDuration: service.expectedDuration,
        concurrentSlots: service.concurrentSlots,
        minutesLeft,
      })
    ) {
      throw new BadRequestException(
        `WALK_INS_CLOSED_FOR_TODAY: the wait for ${service.name} now runs past closing time. Please book a time instead.`,
      );
    }
  }

  async checkInAppointment(appointmentId: string, tenantId: string) {
    const appointment = await this.prisma.appointment.findUnique({
      where: { id: appointmentId, tenantId },
      include: { customer: true, location: true },
    });

    if (!appointment) throw new NotFoundException('Appointment not found');

    if (
      appointment.status === 'CHECKED_IN' ||
      appointment.status === 'COMPLETED'
    ) {
      throw new ConflictException(
        `Appointment is already ${appointment.status}`,
      );
    }

    let visit = await this.prisma.visit.findFirst({
      where: { appointmentId: appointment.id },
    });

    if (!visit) {
      const service = await this.prisma.service.findUnique({
        where: { id: appointment.serviceId },
        include: { queues: true },
      });

      const activeQueues =
        service?.queues.filter((q: any) => q.status === 'ACTIVE') || [];
      if (activeQueues.length === 0) {
        throw new BadRequestException(
          'No active queue found for this service to check-in.',
        );
      }
      const queueId = activeQueues[0].id;

      const q = await this.prisma.queue.findUnique({
        where: { id: queueId },
        include: { location: true },
      });
      let customerId = appointment.customerId;
      if (!customerId) {
        const newCust = await this.prisma.customer.create({
          data: { tenantId, name: 'Walk-in / Guest' },
        });
        customerId = newCust.id;
      }

      // Enforce daily & trial ticket limits on appointment check-in (read
      // path, before the write transaction opens).
      {
        const tz = q?.location?.timezone || 'UTC';
        const zonedNow = toZonedTime(new Date(), tz);
        zonedNow.setHours(0, 0, 0, 0);
        const todayStart = fromZonedTime(zonedNow, tz);
        const todayVisitCount = await this.prisma.visit.count({
          where: { tenantId, createdAt: { gte: todayStart } },
        });
        await this.subscriptionService.checkLimit(
          tenantId,
          'visits',
          todayVisitCount,
        );
      }

      visit = await this.prisma.$transaction(async (tx) => {
        const v = await tx.visit.create({
          data: {
            tenantId,
            customerId: customerId,
            appointmentId: appointment.id,
            locationId: appointment.locationId,
            queueId,
            serviceId: appointment.serviceId,
            assignedStaffId: appointment.staffId,
            currentState: 'CHECKED_IN',
            scheduledTime: appointment.scheduledStart,
            checkInTime: new Date(),
            waitingStart: new Date(),
            priority: 10,
            source: 'APPOINTMENT',
            language: 'en',
            metadata: {
              customerName: appointment.customer?.name,
              phone: appointment.customer?.phone,
            },
          },
        });

        await tx.outboxEvent.create({
          data: {
            type: 'VISIT_CHECKED_IN',
            payload: {
              visitId: v.id,
              queueId: v.queueId,
              tenantId: v.tenantId,
              source: 'RECEPTIONIST',
            },
          },
        });

        if (v.serviceId) {
          await this.visitStepService.instantiateStepsForVisit(
            v.tenantId,
            v.id,
            v.serviceId,
            {
              accompanyingGuests: v.accompanyingGuests || 0,
              formResponses:
                (v.formResponses as Record<string, any>) || undefined,
              metadata: (v.metadata as Record<string, any>) || undefined,
            },
            tx,
          );
        }

        const displayId = await this.assignTicketNumber(tx, v, {
          locationId: q?.locationId,
          timezone: q?.location?.timezone,
          config: q?.tokenDisplayConfig,
        });

        await tx.outboxEvent.create({
          data: {
            type: 'VISIT_CREATED',
            payload: { visitId: v.id, queueId, tenantId, displayId },
          },
        });

        return { ...v, displayId };
      }, BOOKING_TX);

      this.redisService.client
        .publish('outbox_events', 'WAKE_UP')
        .catch((e: any) =>
          console.error('Failed to publish outbox wake-up event', e),
        );
    } else {
      await this.lifecycleService.checkIn(visit.id, tenantId);
    }

    await this.appointmentService.update(appointment.id, tenantId, {
      status: 'CHECKED_IN',
    });

    return visit;
  }
}
