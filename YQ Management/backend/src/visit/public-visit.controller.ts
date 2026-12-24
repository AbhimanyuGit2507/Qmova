import { randomInt } from 'node:crypto';
import { hasWhatsApp } from '../whatsapp/whatsapp-provider';
import {
  Headers,
  Controller,
  Get,
  Param,
  Post,
  Body,
  Query,
  HttpCode,
  HttpException,
  HttpStatus,
  Logger,
  Req,
  Res,
  Sse,
  MessageEvent,
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, timer, from, merge, interval } from 'rxjs';
import { map, switchMap, filter, debounceTime } from 'rxjs/operators';
import { VisitService } from './visit.service';
import { RedisService } from '../redis/redis.service';
import { WhatsappService } from '../whatsapp/whatsapp.service';
import { PrismaService } from '../prisma/prisma.service';
import { VisitStepService } from '../visit-step/visit-step.service';
import { MultiTenantEmailService } from '../email/multi-tenant-email.service';
import { getPhoneVariants, isSamePhoneNumber } from '../common/phone.util';
import { randomBytes } from 'crypto';
import { Throttle } from '@nestjs/throttler';

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveSessionCookieDomain(req: Request): string | undefined {
  if (process.env.NODE_ENV !== 'production') return undefined;
  const configured =
    process.env.COOKIE_DOMAIN ||
    process.env.FRONTEND_DOMAIN ||
    '.qmova.yqbuddy.com';
  const originHost = String(
    req.headers['x-forwarded-host'] ||
      req.headers.origin ||
      req.headers.host ||
      '',
  ).toLowerCase();
  const cleanConfigured = configured.replace(/^\./, '').toLowerCase();
  if (cleanConfigured && originHost.includes(cleanConfigured)) {
    return configured;
  }
  return undefined;
}

const STREAM_KEY_PREFIX = 'stream_key:';
const STREAM_KEY_TTL_SECONDS = 12 * 60 * 60;

/** Drops accessToken from each visit row (stream-key responses only). */
export function redactAccessTokens<T>(visits: T): T {
  if (!Array.isArray(visits)) return visits;
  return visits.map((v) => {
    if (!v || typeof v !== 'object') return v;
    const { accessToken: _omit, ...rest } = v as Record<string, unknown>;
    return rest;
  }) as T;
}

/** Stored stream-key payload -> token list; anything malformed -> []. */
export function parseStreamKeyTokens(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((t): t is string => typeof t === 'string').slice(0, 20)
      : [];
  } catch {
    return [];
  }
}

@Controller('public-visit')
export class PublicVisitController {
  private readonly logger = new Logger(PublicVisitController.name);

  constructor(
    private readonly visitService: VisitService,
    private readonly redisService: RedisService,
    private readonly whatsappService: WhatsappService,
    private readonly prisma: PrismaService,
    private readonly visitStepService: VisitStepService,
    private readonly emailService: MultiTenantEmailService,
  ) {}

  /** Preferred: tokens in the body (or cookie), never in the URL. */
  @Post('status-multiple')
  @HttpCode(200)
  async statusMultiplePost(
    @Body() body: { tokens?: string[]; token?: string },
    @Req() req: Request,
  ) {
    const tokenArray = this.extractAuthorizedTokens(body, req);
    if (tokenArray.length === 0) return [];
    return this.visitService.findMultiplePublic(tokenArray);
  }

  /** @deprecated `?tokens=` leaks into logs; kept for clients cached before the POST variant. */
  @Get('status-multiple')
  async statusMultiple(@Query('tokens') tokens: string, @Req() req: Request) {
    // Read from query param first (for magic links), fallback to cookie
    const tokenStr = tokens || req.cookies['qmova_session'];
    if (!tokenStr) return [];

    const tokenArray = tokenStr
      .split(',')
      .map((t: string) => t.trim())
      .filter(Boolean);

    return this.visitService.findMultiplePublic(tokenArray);
  }

  /**
   * Exchanges access tokens (body or cookie) for an opaque, read-only stream
   * key, so the SSE URL never carries tokens that can cancel or reschedule.
   */
  @Post('stream-key')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async createStreamKey(
    @Body() body: { tokens?: string[]; token?: string },
    @Req() req: Request,
  ) {
    const tokens = this.extractAuthorizedTokens(body, req).slice(0, 20);
    if (tokens.length === 0) {
      throw new BadRequestException('No tickets to follow.');
    }
    const key = randomBytes(24).toString('hex');
    await this.redisService.client.set(
      `${STREAM_KEY_PREFIX}${key}`,
      JSON.stringify(tokens),
      'EX',
      STREAM_KEY_TTL_SECONDS,
    );
    return { key, expiresIn: STREAM_KEY_TTL_SECONDS };
  }

  @Sse('stream')
  streamStatus(
    @Query('tokens') tokens: string,
    @Query('key') key: string,
    @Req() req: Request,
  ): Observable<MessageEvent> {
    if (key) {
      return from(
        this.redisService.client.get(`${STREAM_KEY_PREFIX}${key}`),
      ).pipe(
        switchMap((raw) =>
          this.streamForTokens(parseStreamKeyTokens(raw), {
            redactTokens: true,
          }),
        ),
      );
    }
    if (tokens) {
      this.logger.warn(
        'Deprecated ?tokens= on /public-visit/stream; clients should use ?key=',
      );
    }
    const tokenStr = tokens || req.cookies['qmova_session'];
    if (!tokenStr) {
      return from([]);
    }
    return this.streamForTokens(
      tokenStr
        .split(',')
        .map((t: string) => t.trim())
        .filter(Boolean),
    );
  }

  private streamForTokens(
    tokenArray: string[],
    opts: { redactTokens?: boolean } = {},
  ): Observable<MessageEvent> {
    if (tokenArray.length === 0) {
      return from([]);
    }
    // A stream key is a read-only capability: never echo the access tokens
    // (which can cancel/reschedule) back through it. Clients match rows by id.
    const fetchVisits = () =>
      from(this.visitService.findMultiplePublic(tokenArray)).pipe(
        map((visits) =>
          opts.redactTokens ? redactAccessTokens(visits) : visits,
        ),
      );

    // 1. Initial snapshot emitted immediately on connection so waiting screen renders instantly
    const initial$ = from(fetchVisits()).pipe(
      map((visits) => ({
        data: visits,
      })),
    );

    // 2. Event-driven updates via Redis Pub/Sub. Resolve the subscriber's
    // visits once, then react only to events about those visits, their
    // queues or their business. (Events carry visit ids, not access tokens,
    // and queue-wide events must not wake status pages of other businesses.)
    const scope$ = from(
      this.prisma.visit.findMany({
        where: { accessToken: { in: tokenArray.slice(0, 20) } },
        select: { id: true, queueId: true, tenantId: true },
      }),
    ).pipe(
      map((rows) => ({
        visitIds: new Set(rows.map((r) => r.id)),
        queueIds: new Set(rows.map((r) => r.queueId).filter(Boolean)),
        tenantIds: new Set(rows.map((r) => r.tenantId)),
      })),
    );
    const updates$ = scope$.pipe(
      switchMap((scope) =>
        this.redisService.visitEvents$.pipe(
          filter((event) => {
            if (!event) return false;
            if (event.accessToken && tokenArray.includes(event.accessToken))
              return true;
            // My visit changed.
            if (event.visitId && scope.visitIds.has(event.visitId)) return true;
            // Someone in my queue moved, so my position may have changed.
            if (event.queueId) return scope.queueIds.has(event.queueId);
            // Business-wide change with no queue (e.g. settings, pause).
            if (event.tenantId && !event.visitId) {
              return scope.tenantIds.has(event.tenantId);
            }
            return false;
          }),
        ),
      ),
      // Coalesce bursts (e.g. a queue reorder touching many visits).
      debounceTime(300),
      switchMap(() => fetchVisits()),
      map((visits) => ({
        data: visits,
      })),
    );

    // 3. Fallback low-frequency poll (every 60s) for eventual consistency
    const fallbackPoll$ = timer(60000, 60000).pipe(
      switchMap(() => fetchVisits()),
      map((visits) => ({
        data: visits,
      })),
    );

    // 4. Heartbeat stream: every 15 seconds, send a comment-only SSE message.
    // This keeps the HTTP connection alive through reverse proxies (Caddy/nginx)
    const heartbeat$ = interval(15000).pipe(
      map(() => ({ data: ':heartbeat', type: 'ping' })),
    );

    return merge(initial$, updates$, fallbackPoll$, heartbeat$);
  }

  @Post('request-recovery-otp')
  async requestRecoveryOtp(
    @Body() body: { phone?: string; email?: string; tenantId: string },
  ) {
    const cleanPhone = body.phone?.trim();
    const cleanEmail = body.email?.trim().toLowerCase();
    const identifier = cleanEmail || cleanPhone;
    if (!identifier || !body.tenantId) {
      throw new HttpException(
        'Missing phone/email or tenantId',
        HttpStatus.BAD_REQUEST,
      );
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: body.tenantId },
      include: {
        subscriptions: {
          where: { status: { in: ['ACTIVE', 'TRIAL', 'PAST_DUE'] } },
          include: { plan: true },
        },
      },
    });

    if (!tenant) {
      throw new HttpException('Tenant not found', HttpStatus.NOT_FOUND);
    }

    const canWhatsApp = hasWhatsApp(tenant) && Boolean(cleanPhone);
    const useEmail = Boolean(cleanEmail) || !canWhatsApp;

    if (useEmail && !cleanEmail) {
      throw new HttpException(
        'WhatsApp is not connected for this business. Please use your email address to recover tickets.',
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }

    // Rate Limiting: Max 3 requests per 5 minutes per identifier
    const rateLimitKey = `ratelimit:otp:${body.tenantId}:${identifier}`;
    const attemptsStr = await this.redisService.client.get(rateLimitKey);
    const attempts = attemptsStr ? parseInt(attemptsStr, 10) : 0;

    if (attempts >= 3) {
      throw new HttpException(
        'Too many OTP requests. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const multi = this.redisService.client.multi();
    multi.incr(rateLimitKey);
    if (attempts === 0) {
      multi.expire(rateLimitKey, 300);
    }
    await multi.exec();

    // Generate 6-digit OTP
    const otpCode = randomInt(100000, 1000000).toString();
    const redisKey = `otp:recovery:${body.tenantId}:${identifier}`;

    await this.redisService.client.set(redisKey, otpCode, 'EX', 300);

    if (cleanEmail) {
      await this.emailService
        .sendVerificationOtpEmail({
          tenantId: tenant.id,
          to: cleanEmail,
          code: otpCode,
          tenantName: tenant.name,
          purpose: 'recovery',
        })
        .catch((err) =>
          this.logger.error(
            `Failed to send recovery OTP email to ${cleanEmail}`,
            err,
          ),
        );
      return { success: true, channel: 'email' };
    }

    // Check custom branding
    const sub = tenant.subscriptions;
    let planFeatures: any = sub?.plan?.features || {};
    if (typeof planFeatures === 'string') {
      try {
        planFeatures = JSON.parse(planFeatures);
      } catch (e) {
        planFeatures = {};
      }
    }
    const hasCustomBranding =
      sub?.status === 'TRIAL' || planFeatures.customBranding === true;
    const watermark = hasCustomBranding ? '' : '\n\nPowered by Qmova';

    const message = `Your Qmova ticket recovery code is ${otpCode}. It expires in 5 minutes.${watermark}`;

    this.whatsappService
      .sendToTenant(tenant.id, cleanPhone!, message)
      .then((res) => {
        if (!res.success) {
          this.logger.error(
            `Failed to send recovery OTP to ${cleanPhone}: ${res.error}`,
          );
        }
      });

    return { success: true, channel: 'whatsapp' };
  }

  @Post('recover')
  async recoverTickets(
    @Body()
    body: { phone?: string; email?: string; tenantId: string; otp: string },
    @Res({ passthrough: true }) res: Response,
    @Req() req: Request,
  ) {
    const cleanPhone = body.phone?.trim();
    const cleanEmail = body.email?.trim().toLowerCase();
    const identifier = cleanEmail || cleanPhone;

    if (!identifier || !body.tenantId || !body.otp) {
      throw new HttpException(
        'Missing phone/email, tenantId, or otp',
        HttpStatus.BAD_REQUEST,
      );
    }

    const redisKey = `otp:recovery:${body.tenantId}:${identifier}`;
    const failsKey = `otp:recovery:fails:${body.tenantId}:${identifier}`;
    const failCountRaw = await this.redisService.client.get(failsKey);
    if (Number(failCountRaw || 0) >= 5) {
      throw new HttpException(
        'Too many invalid verification attempts. Please request a new code.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const storedOtp = await this.redisService.client.get(redisKey);

    if (!storedOtp || storedOtp !== body.otp) {
      const fails = await this.redisService.client.incr(failsKey);
      if (fails === 1) await this.redisService.client.expire(failsKey, 300);
      throw new HttpException('Invalid or expired OTP', HttpStatus.BAD_REQUEST);
    }

    await Promise.all([
      this.redisService.client.del(redisKey),
      this.redisService.client.del(failsKey),
    ]);

    let customerWhere: any;
    if (cleanEmail) {
      customerWhere = {
        email: { equals: cleanEmail, mode: 'insensitive' as const },
      };
    } else {
      const { variants, digits } = getPhoneVariants(cleanPhone!);
      const phoneConds: any[] = [{ phone: { in: variants } }];
      if (digits.length >= 7) {
        phoneConds.push({ phone: { contains: digits.slice(-10) } });
      }
      customerWhere = { OR: phoneConds };
    }

    const visits = await this.prisma.visit.findMany({
      where: {
        customer: customerWhere,
        tenantId: body.tenantId,
        currentState: { notIn: ['COMPLETED', 'NO_SHOW', 'CANCELLED'] },
      },
      select: {
        accessToken: true,
      },
    });

    const tokens = visits.map((v) => v.accessToken);

    if (tokens.length > 0) {
      // Merge with existing cookie tokens if any
      const existingTokensStr = req.cookies['qmova_session'] || '';
      const existingTokens = existingTokensStr.split(',').filter(Boolean);
      const allTokens = Array.from(new Set([...existingTokens, ...tokens]));

      // Set HTTP-Only Cookie
      res.cookie('qmova_session', allTokens.join(','), {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
        domain: resolveSessionCookieDomain(req),
        maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
      });
    }

    return { success: true, tokens };
  }

  /**
   * SECURITY: these GET lookups used to return every visit (with bearer
   * access tokens) for any phone/email, across all tenants, to anyone.
   * They are retired; use POST /public-visit/lookup, which delivers the
   * links to the contact itself.
   */
  @Get('by-phone')
  getVisitsByPhone() {
    throw new HttpException(
      'This lookup has been retired. Use POST /public-visit/lookup.',
      HttpStatus.GONE,
    );
  }

  @Get('lookup')
  lookupVisits() {
    throw new HttpException(
      'This lookup has been retired. Use POST /public-visit/lookup.',
      HttpStatus.GONE,
    );
  }

  /**
   * "Find my bookings": sends the tracking links for active visits to the
   * phone (WhatsApp) or email that was entered. The response is identical
   * whether or not anything was found, so it cannot be used to discover
   * who has bookings where.
   */
  @Post('lookup')
  async sendLookupLinks(@Body() body: { contact?: string }) {
    const contact = (body?.contact || '').trim();
    if (!contact || contact.length > 254) {
      throw new BadRequestException('Phone or email is required');
    }
    const genericResponse = {
      success: true,
      message:
        'If we found active bookings for this contact, we have sent the links to it.',
    };

    const isEmail = contact.includes('@');
    const rlKey = `lookup:rl:${contact.toLowerCase().replace(/\s+/g, '')}`;
    try {
      const count = await this.redisService.client.incr(rlKey);
      if (count === 1) await this.redisService.client.expire(rlKey, 3600);
      if (count > 3) return genericResponse;
    } catch {
      // If Redis is down, fail closed: do not send anything.
      return genericResponse;
    }

    const activeStates = new Set([
      'CREATED',
      'SCHEDULED',
      'CHECKED_IN',
      'WAITING',
      'CALLED',
      'ASSIGNED',
      'IN_SERVICE',
      'ON_HOLD',
      'PENDING_PAYMENT',
    ]);
    const visits = (await this.visitService.findVisitsByContact(contact))
      .filter((v: any) => activeStates.has(String(v.currentState)))
      .slice(0, 20);
    if (visits.length === 0) return genericResponse;

    const appUrl = process.env.APP_URL
      ? process.env.APP_URL.startsWith('http')
        ? process.env.APP_URL
        : `https://${process.env.APP_URL}`
      : 'http://localhost:3001';

    const byTenant = new Map<string, any[]>();
    for (const v of visits as any[]) {
      const list = byTenant.get(v.tenantId) || [];
      list.push(v);
      byTenant.set(v.tenantId, list);
    }

    for (const [tenantId, tenantVisits] of byTenant) {
      const tenantName = tenantVisits[0]?.tenant?.name || 'your booking';
      const lines = tenantVisits.map(
        (v: any) =>
          `• ${v.service?.name || 'Visit'} (${v.displayId}): ${appUrl}/customer/status/${v.accessToken}`,
      );
      const text = `Your bookings with ${tenantName}:\n${lines.join('\n')}`;
      try {
        if (isEmail) {
          await this.emailService.sendEmail({
            tenantId,
            to: contact,
            subject: `Your bookings with ${tenantName}`,
            text,
            html: `<p>Your bookings with ${escapeHtml(tenantName)}:</p><ul>${tenantVisits
              .map(
                (v: any) =>
                  `<li>${escapeHtml(v.service?.name || 'Visit')} (${escapeHtml(v.displayId || '')}): <a href="${appUrl}/customer/status/${encodeURIComponent(v.accessToken)}">View or manage</a></li>`,
              )
              .join('')}</ul>`,
          });
        } else {
          await this.whatsappService.sendToTenant(tenantId, contact, text);
        }
      } catch (err: any) {
        this.logger.warn(
          `Lookup link delivery failed for tenant ${tenantId}: ${err?.message}`,
        );
      }
    }

    return genericResponse;
  }

  @Get(':accessToken')
  async getPublicVisit(@Param('accessToken') accessToken: string) {
    // In a real scenario, this would only return non-sensitive data
    const visit = await this.visitService.findOnePublic(accessToken);
    return visit;
  }

  @Post(':accessToken/cancel')
  async cancelPublicVisit(
    @Param('accessToken') accessToken: string,
    @Body() body?: { cancelReason?: string; reason?: string },
  ) {
    return this.visitService.cancelPublicVisit(
      accessToken,
      body?.cancelReason || body?.reason,
    );
  }

  @Post(':accessToken/skip-step/:stepId')
  async skipStepPublic(
    @Param('accessToken') accessToken: string,
    @Param('stepId') stepId: string,
  ) {
    return this.visitStepService.skipStepPublic(accessToken, stepId);
  }

  @Post(':accessToken/submit-form/:stepId')
  async submitFormPublic(
    @Param('accessToken') accessToken: string,
    @Param('stepId') stepId: string,
    @Body() body: { formData: any },
  ) {
    return this.visitStepService.submitFormPublic(
      accessToken,
      stepId,
      body.formData,
    );
  }

  @Post(':accessToken/submit-order/:stepId')
  async submitOrderPublic(
    @Param('accessToken') accessToken: string,
    @Param('stepId') stepId: string,
    @Body() body: { selectedItems: any[] },
  ) {
    return this.visitStepService.submitOrderPublic(
      accessToken,
      stepId,
      body.selectedItems,
    );
  }

  @Post(':accessToken/revert-step/:stepId')
  async revertStepPublic(
    @Param('accessToken') accessToken: string,
    @Param('stepId') stepId: string,
  ) {
    return this.visitStepService.revertStepPublic(accessToken, stepId);
  }

  /**
   * PUBLIC — Customer submits a CSAT rating after their visit is COMPLETED.
   * Validated by accessToken — no account login required.
   * One-time only (ignores if already rated).
   */
  @Post(':accessToken/rate')
  async ratePublicVisit(
    @Param('accessToken') accessToken: string,
    @Body()
    body: {
      rating: number;
      feedbackText?: string;
      feedbackAnswers?: Record<string, unknown>;
    },
  ) {
    return this.visitService.rateVisit(
      accessToken,
      body.rating,
      body.feedbackText,
      body.feedbackAnswers,
    );
  }

  @Post(':accessToken/confirm')
  confirmVisit(
    @Param('accessToken') accessToken: string,
    @Body() body?: { latitude?: number; longitude?: number },
  ) {
    return this.visitService.confirmPublicVisit(accessToken, body);
  }

  /** Customer heads-up: running 5/10/15/30 minutes late (no state change). */
  @Post(':accessToken/running-late')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  runningLate(
    @Param('accessToken') accessToken: string,
    @Body() body?: { minutes?: number },
  ) {
    return this.visitService.markRunningLatePublic(
      accessToken,
      Number(body?.minutes),
    );
  }

  /** Waiting walk-in -> scheduled booking, keeping the same pass. */
  @Post(':accessToken/convert-to-booking')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  convertToBooking(
    @Param('accessToken') accessToken: string,
    @Body() body?: { scheduledFor?: string },
  ) {
    return this.visitService.convertToBookingPublic(
      accessToken,
      String(body?.scheduledFor || ''),
    );
  }

  @Get(':accessToken/reschedule-available-dates')
  getRescheduleAvailableDates(
    @Param('accessToken') accessToken: string,
    @Query('month') month?: string,
    @Query('year') year?: string,
  ) {
    return this.visitService.getRescheduleAvailableDatesPublic(
      accessToken,
      month ? Number(month) : undefined,
      year ? Number(year) : undefined,
    );
  }

  @Get(':accessToken/reschedule-slots')
  getRescheduleSlots(
    @Param('accessToken') accessToken: string,
    @Query('date') date: string,
  ) {
    return this.visitService.getRescheduleSlotsPublic(accessToken, date);
  }

  @Post(':accessToken/reschedule')
  rescheduleVisit(
    @Param('accessToken') accessToken: string,
    @Body() body: { scheduledTime: string },
  ) {
    return this.visitService.reschedulePublicVisit(
      accessToken,
      body.scheduledTime,
    );
  }

  @Post('telemetry')
  recordPortalEvent(
    @Body()
    body: {
      tenantId: string;
      locationId?: string;
      serviceId?: string;
      sessionId: string;
      eventType: string;
      path?: string;
      source?: string;
      deviceType?: string;
      hasGeolocation?: boolean;
      metadata?: Record<string, unknown>;
    },
  ) {
    return this.visitService.recordPortalEvent(body);
  }

  @Post('queue/:queueId/join')
  async joinQueue(
    @Param('queueId') queueId: string,
    @Body()
    body: {
      name: string;
      phone?: string | null;
      email?: string | null;
      serviceId?: string;
      accompanyingGuests?: number;
      formResponses?: Record<string, unknown>;
      /** Ignored: a kiosk proves itself with the x-kiosk-key header. */
      source?: string;
    },
    @Headers('x-kiosk-key') kioskKey?: string,
  ) {
    // Pick the fields: a public caller must not set visit metadata.
    const { name, phone, email, serviceId, accompanyingGuests, formResponses } =
      body;
    return this.visitService.joinQueue(
      queueId,
      {
        name,
        phone,
        email,
        serviceId,
        accompanyingGuests,
        formResponses,
      },
      { publicPhone: true, kioskKey },
    );
  }

  @Post('join-multiple')
  async joinMultiple(
    @Body()
    body: {
      customerName: string;
      phone?: string | null;
      email?: string | null;
      otp?: string;
      language?: string;
      payAtCounter?: boolean;
      bookings: {
        serviceId: string;
        queueId?: string;
        providerId?: string;
        scheduledFor?: string;
        formResponses?: any;
        accompanyingGuests?: number;
      }[];
      paymentId?: string;
    },
    @Res({ passthrough: true }) res: Response,
    @Req() req: Request,
  ) {
    const idempotencyKey = req.headers['idempotency-key'] as string;
    let redisKey = '';

    if (idempotencyKey) {
      redisKey = `booking:idempotency:${idempotencyKey}`;
      const cached = await this.redisService.client.get(redisKey);
      if (cached) {
        try {
          const cachedVisits = JSON.parse(cached);
          if (Array.isArray(cachedVisits) && cachedVisits.length > 0) {
            // Verify that all cached visits still exist in DB and are NOT cancelled or abandoned
            const aliveVisits = await this.prisma.visit.findMany({
              where: {
                id: { in: cachedVisits.map((v: any) => v.id) },
                currentState: { notIn: ['CANCELLED', 'NO_SHOW'] },
              },
            });
            if (aliveVisits.length === cachedVisits.length) {
              return cachedVisits;
            }
          }
        } catch {
          // If parse or check fails, purge stale cache and recreate fresh booking
        }
        await this.redisService.client.del(redisKey);
      }
    }

    const visits = await this.visitService.joinMultiple({
      ...body,
      skipOtp: false,
      publicPhone: true,
    });
    const tokens = visits.map((v: any) => v.accessToken).filter(Boolean);
    const visitIds = visits.map((v: any) => v.id);

    // If a verified payment was made immediately prior to this, link it safely (same tenant + already SUCCEEDED)
    if (body.paymentId && visitIds.length > 0) {
      try {
        const primaryTenantId = visits[0]?.tenantId;
        const payment = await this.prisma.bookingPayment.findFirst({
          where: {
            id: body.paymentId,
            ...(primaryTenantId ? { tenantId: primaryTenantId } : {}),
            status: 'SUCCEEDED',
          },
        });
        if (payment) {
          await this.prisma.bookingPayment.update({
            where: { id: payment.id },
            data: { visitId: visitIds[0] },
          });
        } else {
          this.logger.warn(
            `Ignored unverified or cross-tenant paymentId ${body.paymentId} in joinMultiple`,
          );
        }
      } catch (e) {
        this.logger.error(
          `Failed to link payment ${body.paymentId} to visits:`,
          e,
        );
      }
    } else if (
      visitIds.length > 0 &&
      (body.payAtCounter ||
        !visits.some((v: any) => v.currentState === 'PENDING_PAYMENT'))
    ) {
      // Offline / Pay at Counter Logic: Only create pending record if explicitly choosing counter or confirmed
      try {
        const primaryVisit = visits[0];
        const service = await this.prisma.service.findUnique({
          where: { id: primaryVisit.serviceId },
          include: { serviceFlow: true },
        });

        if (service && service.basePrice && service.basePrice > 0) {
          const flow = service.serviceFlow;
          const allowsOffline = flow?.isActive
            ? flow.checkinPayMode !== 'STRIPE_ONLY'
            : service.paymentMode === 'PAY_AT_SERVICE' ||
              service.paymentMode === 'OPTIONAL_PREPAY';

          if (allowsOffline) {
            const partySize = 1 + (primaryVisit.accompanyingGuests || 0);
            const firstBooking = body.bookings?.[0] as any;
            const menuItemsTotal = (firstBooking?.selectedItems || []).reduce(
              (acc: number, it: any) =>
                acc + (it.lineTotal || (it.unitPrice || 0) * (it.qty || 1)),
              0,
            );
            const totalBasePrice =
              Math.round(service.basePrice * partySize) + menuItemsTotal;
            await this.prisma.bookingPayment.create({
              data: {
                tenantId: primaryVisit.tenantId,
                visitId: primaryVisit.id,
                customerId: primaryVisit.customerId,
                amount: totalBasePrice,
                platformFeeAmount: 0, // No platform fee for offline payments
                tenantNetAmount: totalBasePrice,
                currency: service.priceCurrency || 'ZAR',
                status: 'PENDING_COUNTER' as any,
                stripePaymentMethodType: 'OFFLINE',
                method: 'CASH',
                description: 'Payment pending at counter',
              },
            });
          }
        }
      } catch (e) {
        this.logger.error(
          `Failed to create offline payment for visit ${visitIds[0]}:`,
          e,
        );
      }
    }

    if (tokens.length > 0) {
      const existingTokensStr = req.cookies['qmova_session'] || '';
      const existingTokens = existingTokensStr.split(',').filter(Boolean);
      const allTokens = Array.from(new Set([...existingTokens, ...tokens]));

      res.cookie('qmova_session', allTokens.join(','), {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
        domain: resolveSessionCookieDomain(req),
        maxAge: 1000 * 60 * 60 * 24 * 7, // 7 days
      });
    }

    if (idempotencyKey) {
      await this.redisService.client.set(
        redisKey,
        JSON.stringify(visits),
        'EX',
        1800,
      ); // 30 minutes TTL (prevents duplicate submissions without locking state for 24h)
    }

    return visits;
  }

  private async verifyBookingOtpForTenant(
    tenantId: string,
    otp: string,
    phone?: string | null,
    email?: string | null,
  ): Promise<boolean> {
    return (await this.matchBookingOtp(tenantId, otp, phone, email)) !== null;
  }

  /**
   * Checks (and consumes) a booking OTP. Returns which identifier the OTP
   * was issued to, so callers can bind ownership to that identifier only.
   */
  private async matchBookingOtp(
    tenantId: string,
    otp: string,
    phone?: string | null,
    email?: string | null,
  ): Promise<'phone' | 'email' | null> {
    const cleanPhone = phone?.trim();
    const cleanEmail = email?.trim().toLowerCase();
    const keys: { kind: 'phone' | 'email'; key: string }[] = [];
    if (cleanPhone)
      keys.push({
        kind: 'phone',
        key: `otp:booking:${tenantId}:${cleanPhone}`,
      });
    if (cleanEmail)
      keys.push({
        kind: 'email',
        key: `otp:booking:${tenantId}:${cleanEmail}`,
      });
    if (keys.length === 0) return null;

    const values = await Promise.all(
      keys.map((k) => this.redisService.client.get(k.key)),
    );
    const matchedIdx = values.findIndex((val) => Boolean(val) && val === otp);
    if (matchedIdx === -1) return null;

    await Promise.all([
      this.redisService.client.del(keys[matchedIdx].key),
      this.redisService.client.del(
        `otp:booking:fails:${tenantId}:${cleanEmail || cleanPhone}`,
      ),
    ]);
    return keys[matchedIdx].kind;
  }

  /**
   * OTP fallback for counter-payment/abandon: the OTP proves control of one
   * phone/email, so every targeted visit must belong to that same customer.
   * Otherwise a valid OTP for your own number could act on someone else's
   * raw visit id.
   */
  private assertVisitsOwnedByIdentifier(
    visits: {
      customer?: { phone?: string | null; email?: string | null } | null;
    }[],
    phone?: string | null,
    email?: string | null,
  ): void {
    const cleanEmail = email?.trim().toLowerCase();
    const owned = (v: (typeof visits)[number]) =>
      (Boolean(phone) && isSamePhoneNumber(phone, v.customer?.phone)) ||
      (Boolean(cleanEmail) &&
        v.customer?.email?.trim().toLowerCase() === cleanEmail);
    if (!visits.every(owned)) {
      throw new ForbiddenException(
        'OTP does not match the customer on this booking.',
      );
    }
  }

  private extractAuthorizedTokens(
    body: { token?: string; tokens?: string[] },
    req?: Request,
  ): string[] {
    const fromBody = [
      ...(Array.isArray(body?.tokens) ? body.tokens : []),
      ...(body?.token ? [body.token] : []),
    ];
    const cookieStr = String(req?.cookies?.['qmova_session'] || '');
    const fromCookie = cookieStr ? cookieStr.split(',') : [];
    return Array.from(
      new Set(
        [...fromBody, ...fromCookie]
          .map((t) => String(t || '').trim())
          .filter(Boolean),
      ),
    );
  }

  @Post('confirm-counter-payment')
  async confirmCounterPayment(
    @Body()
    body: {
      visitIds?: string[];
      token?: string;
      tokens?: string[];
      otp?: string;
      phone?: string;
      email?: string;
      idempotencyKey?: string;
    },
    @Req() req?: Request,
  ) {
    const visitIds = Array.isArray(body.visitIds)
      ? body.visitIds.filter(Boolean)
      : [];
    const authorizedTokens = this.extractAuthorizedTokens(body, req);
    if (
      authorizedTokens.length === 0 &&
      !(visitIds.length > 0 && body.otp && (body.phone || body.email))
    ) {
      throw new UnauthorizedException(
        'Valid visit access token or OTP verification is required.',
      );
    }

    let visitsToUpdate: any[] = [];
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);
    const stateCondition = {
      OR: [
        { currentState: 'PENDING_PAYMENT' as const },
        {
          currentState: 'CANCELLED' as const,
          cancelReason: 'Payment abandoned by customer',
          updatedAt: { gte: thirtyMinutesAgo },
        },
      ],
    };
    const visitInclude = {
      service: { include: { serviceFlow: true } },
      tenant: true,
      customer: true,
    };

    if (authorizedTokens.length > 0) {
      visitsToUpdate = await this.prisma.visit.findMany({
        where: {
          accessToken: { in: authorizedTokens },
          ...(visitIds.length > 0 ? { id: { in: visitIds } } : {}),
          ...stateCondition,
        },
        include: visitInclude,
      });

      if (visitIds.length > 0 && visitsToUpdate.length === 0) {
        const existingTarget = await this.prisma.visit.findFirst({
          where: { id: { in: visitIds }, ...stateCondition },
          select: { id: true },
        });
        if (existingTarget) {
          throw new ForbiddenException(
            'Unauthorized access token for target booking.',
          );
        }
      }
    } else if (visitIds.length > 0 && body.otp) {
      const candidates = await this.prisma.visit.findMany({
        where: {
          id: { in: visitIds },
          ...stateCondition,
        },
        include: visitInclude,
      });
      if (candidates.length > 0) {
        const tenantId = candidates[0].tenantId;
        // Fall back to the booking's own contact only when the caller named
        // none; mixing the two would let a victim's email vouch for the
        // caller's phone OTP.
        const callerNamedContact = Boolean(body.phone || body.email);
        const otpPhone = callerNamedContact
          ? body.phone
          : candidates[0].customer?.phone;
        const otpEmail = callerNamedContact
          ? body.email
          : candidates[0].customer?.email;
        const matched = await this.matchBookingOtp(
          tenantId,
          body.otp,
          otpPhone,
          otpEmail,
        );
        if (!matched) {
          throw new ForbiddenException('Invalid or expired OTP.');
        }
        // Bind ownership to the identifier the OTP was issued to, never to
        // the other one the caller supplied.
        this.assertVisitsOwnedByIdentifier(
          candidates.filter((v) => v.tenantId === tenantId),
          matched === 'phone' ? otpPhone : null,
          matched === 'email' ? otpEmail : null,
        );
        visitsToUpdate = candidates.filter((v) => v.tenantId === tenantId);
      }
    }

    if (visitsToUpdate.length === 0) {
      return { success: true, count: 0, visits: [] };
    }

    let otpVerifiedViaFallbackBody = false;
    for (const v of visitsToUpdate) {
      if (
        v.service &&
        (v.service.allowOfflinePayment === false ||
          v.service.serviceFlow?.checkinPayMode === 'STRIPE_ONLY')
      ) {
        throw new BadRequestException(
          `Service ${v.service.name || ''} requires online payment and cannot be paid at counter.`,
        );
      }

      const meta = (v.metadata as Record<string, any> | null) || {};
      if (meta.otpVerified !== true && !otpVerifiedViaFallbackBody) {
        const custExp =
          (v.tenant?.customerExperience as Record<string, any> | null) || {};
        const otpPolicyEnabled =
          v.tenant?.selfServeOtpEnabled !== false &&
          custExp?.otp?.requiredOnBooking !== false;
        const allowedChannels: string[] = Array.isArray(custExp?.otp?.channels)
          ? custExp.otp.channels
          : ['whatsapp', 'email'];
        const hasChannel =
          Boolean(
            v.tenant?.whatsappConnected &&
            v.customer?.phone &&
            allowedChannels.includes('whatsapp'),
          ) || Boolean(v.customer?.email && allowedChannels.includes('email'));

        if (otpPolicyEnabled && hasChannel) {
          if (!body.otp) {
            throw new BadRequestException(
              'OTP verification is required before confirming counter payment.',
            );
          }
          const ok = await this.verifyBookingOtpForTenant(
            v.tenantId,
            body.otp,
            body.phone || v.customer?.phone,
            body.email || v.customer?.email,
          );
          if (!ok) {
            throw new BadRequestException('Invalid or expired OTP.');
          }
          otpVerifiedViaFallbackBody = true;
        }
      }

      let newState = 'WAITING';
      if (v.scheduledTime) {
        newState = v.service?.requireManualCheckIn ? 'CREATED' : 'SCHEDULED';
      }
      await this.prisma.visit.update({
        where: { id: v.id },
        data: {
          currentState: newState as any,
          cancelReason: null,
          completedAt: null,
          waitingStart:
            newState === 'WAITING' ? v.waitingStart || new Date() : null,
          ...(otpVerifiedViaFallbackBody
            ? { metadata: { ...meta, otpVerified: true } }
            : {}),
        },
      });

      // Find or create offline BookingPayment record marked pending at counter
      const existingPayment = await this.prisma.bookingPayment.findFirst({
        where: { visitId: v.id },
      });

      const partySize = 1 + (v.accompanyingGuests || 0);
      const menuTotal = Number(meta.menuTotal || 0);
      const totalAmount =
        Math.round((v.service?.basePrice || 0) * partySize) + menuTotal;

      if (existingPayment) {
        await this.prisma.bookingPayment.update({
          where: { id: existingPayment.id },
          data: {
            amount: totalAmount > 0 ? totalAmount : existingPayment.amount,
            tenantNetAmount:
              totalAmount > 0 ? totalAmount : existingPayment.tenantNetAmount,
            status: 'PENDING_COUNTER' as any,
            stripePaymentMethodType: 'OFFLINE',
            method: 'CASH',
            description: 'Payment pending at counter',
            refundReason: null,
          },
        });
      } else if (totalAmount > 0) {
        await this.prisma.bookingPayment.create({
          data: {
            tenantId: v.tenantId,
            visitId: v.id,
            customerId: v.customerId,
            amount: totalAmount,
            platformFeeAmount: 0,
            tenantNetAmount: totalAmount,
            currency: v.service?.priceCurrency || 'ZAR',
            status: 'PENDING_COUNTER' as any,
            stripePaymentMethodType: 'OFFLINE',
            method: 'CASH',
            description: 'Payment pending at counter',
          },
        });
      }

      // Emit VISIT_CREATED so notifications (WhatsApp ticket) and operator queues activate
      await this.prisma.outboxEvent.create({
        data: {
          type: 'VISIT_CREATED',
          payload: {
            visitId: v.id,
            queueId: v.queueId,
            tenantId: v.tenantId,
            displayId: v.displayId,
          },
          status: 'PENDING',
        },
      });
    }

    // Wake up outbox processor immediately
    this.redisService.client
      .publish('outbox_events', 'WAKE_UP')
      .catch((e: any) =>
        this.logger.error('Failed to publish outbox wake-up event', e),
      );

    // Evict any stale idempotency key from Redis so retries never get stuck
    if (body.idempotencyKey) {
      await this.redisService.client
        .del(`booking:idempotency:${body.idempotencyKey}`)
        .catch(() => {});
    }

    const updatedVisits = await this.prisma.visit.findMany({
      where: { id: { in: visitsToUpdate.map((v) => v.id) } },
      include: { service: true, queue: true },
    });

    return {
      success: true,
      count: updatedVisits.length,
      visits: updatedVisits,
    };
  }

  @Post('abandon-pending-payment')
  async abandonPendingPayment(
    @Body()
    body: {
      visitIds?: string[];
      token?: string;
      tokens?: string[];
      otp?: string;
      phone?: string;
      email?: string;
      idempotencyKey?: string;
    },
    @Req() req?: Request,
  ) {
    const visitIds = Array.isArray(body.visitIds)
      ? body.visitIds.filter(Boolean)
      : [];
    const authorizedTokens = this.extractAuthorizedTokens(body, req);
    if (
      authorizedTokens.length === 0 &&
      !(visitIds.length > 0 && body.otp && (body.phone || body.email))
    ) {
      throw new UnauthorizedException(
        'Valid visit access token or OTP verification is required.',
      );
    }

    let visitsToAbandon: string[] = [];

    if (authorizedTokens.length > 0) {
      const visits = await this.prisma.visit.findMany({
        where: {
          accessToken: { in: authorizedTokens },
          ...(visitIds.length > 0 ? { id: { in: visitIds } } : {}),
          currentState: 'PENDING_PAYMENT',
        },
        select: { id: true },
      });
      visitsToAbandon = visits.map((v) => v.id);

      if (visitIds.length > 0 && visitsToAbandon.length === 0) {
        const existingTarget = await this.prisma.visit.findFirst({
          where: { id: { in: visitIds }, currentState: 'PENDING_PAYMENT' },
          select: { id: true },
        });
        if (existingTarget) {
          throw new ForbiddenException(
            'Unauthorized access token for target booking.',
          );
        }
      }
    } else if (visitIds.length > 0 && body.otp) {
      const candidates = await this.prisma.visit.findMany({
        where: { id: { in: visitIds }, currentState: 'PENDING_PAYMENT' },
        include: { customer: true },
      });
      if (candidates.length > 0) {
        const tenantId = candidates[0].tenantId;
        // Fall back to the booking's own contact only when the caller named
        // none; mixing the two would let a victim's email vouch for the
        // caller's phone OTP.
        const callerNamedContact = Boolean(body.phone || body.email);
        const otpPhone = callerNamedContact
          ? body.phone
          : candidates[0].customer?.phone;
        const otpEmail = callerNamedContact
          ? body.email
          : candidates[0].customer?.email;
        const matched = await this.matchBookingOtp(
          tenantId,
          body.otp,
          otpPhone,
          otpEmail,
        );
        if (!matched) {
          throw new ForbiddenException('Invalid or expired OTP.');
        }
        // Bind ownership to the identifier the OTP was issued to, never to
        // the other one the caller supplied.
        this.assertVisitsOwnedByIdentifier(
          candidates.filter((v) => v.tenantId === tenantId),
          matched === 'phone' ? otpPhone : null,
          matched === 'email' ? otpEmail : null,
        );
        visitsToAbandon = candidates
          .filter((v) => v.tenantId === tenantId)
          .map((v) => v.id);
      }
    }

    if (body.idempotencyKey) {
      await this.redisService.client
        .del(`booking:idempotency:${body.idempotencyKey}`)
        .catch(() => {});
    }

    if (visitsToAbandon.length === 0) {
      return { success: true, count: 0 };
    }

    await this.prisma.$transaction(async (tx) => {
      // Mark pending booking payments as CANCELLED so they don't linger as false PENDING entries
      await tx.bookingPayment.updateMany({
        where: { visitId: { in: visitsToAbandon }, status: 'PENDING' },
        data: {
          status: 'CANCELLED',
          refundReason: 'Checkout abandoned by customer',
        },
      });
      // Mark provisional visits as CANCELLED with explicit cancelReason
      await tx.visit.updateMany({
        where: { id: { in: visitsToAbandon }, currentState: 'PENDING_PAYMENT' },
        data: {
          currentState: 'CANCELLED',
          cancelReason: 'Payment abandoned by customer',
          completedAt: new Date(),
        },
      });
    });

    return { success: true, count: visitsToAbandon.length };
  }
}
