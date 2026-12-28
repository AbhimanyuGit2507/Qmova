import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { hasBrevo } from '../email/brevo';
import { PrismaService } from '../prisma/prisma.service';
import { CampaignsService } from './campaigns.service';
import { NewsEventsService } from './news-events.service';
import { NewsMailer, PLATFORM } from './news-mailer';
import {
  AudienceDto,
  BusinessNewsDto,
  CreateCampaignDto,
  LaunchDto,
  PlatformEmailDto,
  ReasonDto,
  SaveCampaignDto,
  UnblockDto,
} from './dto/email-news.dto';

interface BusinessRow {
  id: string;
  name: string;
  status: string;
  statusReason: string | null;
  statusAt: Date | null;
  approvedAt: Date | null;
  monthlyLimit: number | null;
  people: number;
  imported: number;
  sent: number;
  bounced: number;
  complained: number;
  stopped: number;
}

/** Email controls of the platform team. */
@Controller('super-admin/email')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.SUPER_ADMIN)
export class PlatformEmailController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailer: NewsMailer,
    private readonly campaigns: CampaignsService,
    private readonly events: NewsEventsService,
    private readonly audit: AuditService,
  ) {}

  private note(
    req: AuthenticatedRequest,
    action: string,
    entity: string,
    id: string,
    after: object,
  ) {
    return this.audit.log(
      req.user.sub,
      req.user.tenantId,
      null,
      action,
      entity,
      id,
      null,
      null,
      200,
      null,
      { ...after },
    );
  }

  @Get()
  async status() {
    const [platform, account, checks, notReady, day, month, review, alerts] =
      await Promise.all([
        this.mailer.platform(),
        this.mailer.mailAccount(true),
        this.mailer.checks(),
        this.mailer.notReady(),
        this.events.record(undefined, 1),
        this.events.record(undefined, 30),
        this.prisma.marketingCampaign.count({ where: { status: 'REVIEW' } }),
        this.prisma.teamAlert.groupBy({
          by: ['status'],
          where: { createdAt: { gt: new Date(Date.now() - 86_400_000) } },
          _count: true,
        }),
      ]);
    return {
      platform,
      account,
      checks,
      notReady,
      from: this.mailer.from,
      configSet: this.mailer.configSet,
      brevo: hasBrevo(),
      day,
      month,
      review,
      alerts: Object.fromEntries(alerts.map((a) => [a.status, a._count])),
    };
  }

  @Post('set-up')
  @HttpCode(200)
  async setUp(@Req() req: AuthenticatedRequest) {
    if (this.mailer.pretend)
      throw new BadRequestException('There are no Amazon keys on this server.');
    try {
      await this.mailer.setUp();
    } catch (e) {
      throw new BadRequestException(
        `Amazon did not accept this: ${(e as Error).message}`,
      );
    }
    await this.note(req, 'EMAIL_SET_UP', 'MarketingPlatform', PLATFORM.id, {});
    return this.status();
  }

  @Patch()
  async change(
    @Req() req: AuthenticatedRequest,
    @Body() body: PlatformEmailDto,
  ) {
    await this.mailer.platform();
    const { paused, pausedReason, ...rest } = body;
    await this.prisma.marketingPlatform.update({
      where: PLATFORM,
      data: {
        ...rest,
        ...(paused === undefined
          ? {}
          : {
              paused,
              pausedAt: paused ? new Date() : null,
              pausedReason: paused
                ? pausedReason?.trim() || 'Paused by the Qmova team'
                : null,
            }),
      },
    });
    await this.note(
      req,
      'EMAIL_CONTROLS',
      'MarketingPlatform',
      PLATFORM.id,
      body,
    );
    return this.status();
  }

  // ------------------------------------------------------------- businesses

  @Get('businesses')
  businesses(@Query('search') search = '') {
    const like = `%${search.trim().replace(/[\\%_]/g, '\\$&')}%`;
    const since = new Date(Date.now() - 30 * 86_400_000);
    return this.prisma.$queryRaw<BusinessRow[]>`
      SELECT t."id", t."name", s."status", s."statusReason", s."statusAt",
        s."approvedAt", s."monthlyLimit",
        (SELECT count(*) FROM "MarketingContact" c
          WHERE c."tenantId" = t."id" AND c."status" = 'SUBSCRIBED')::int AS people,
        (SELECT count(*) FROM "MarketingContact" c
          WHERE c."tenantId" = t."id" AND c."source" = 'IMPORT')::int AS imported,
        COALESCE(d.sent, 0)::int AS sent, COALESCE(d.bounced, 0)::int AS bounced,
        COALESCE(d.complained, 0)::int AS complained, COALESCE(d.stopped, 0)::int AS stopped
      FROM "MarketingSettings" s
      JOIN "Tenant" t ON t."id" = s."tenantId"
      LEFT JOIN (
        SELECT "tenantId", count(*) AS sent,
          count(*) FILTER (WHERE "status" = 'BOUNCED') AS bounced,
          count(*) FILTER (WHERE "status" = 'COMPLAINED') AS complained,
          count("stoppedAt") AS stopped
        FROM "MarketingDelivery" WHERE "sentAt" > ${since} GROUP BY 1
      ) d ON d."tenantId" = t."id"
      WHERE t."name" ILIKE ${like}
      ORDER BY (s."status" <> 'ACTIVE') DESC, sent DESC, t."name" LIMIT 200`;
  }

  @Patch('businesses/:tenantId')
  async changeBusiness(
    @Req() req: AuthenticatedRequest,
    @Param('tenantId') tenantId: string,
    @Body() body: BusinessNewsDto,
  ) {
    if (body.paused && !body.reason)
      throw new BadRequestException(
        'Write a short reason, the business will read it.',
      );
    const { count } = await this.prisma.marketingSettings.updateMany({
      where: { tenantId },
      data: {
        ...(body.paused === undefined
          ? {}
          : {
              status: body.paused ? 'PAUSED_ADMIN' : 'ACTIVE',
              statusReason: body.paused ? body.reason : null,
              statusAt: new Date(),
            }),
        ...(body.monthlyLimit === undefined
          ? {}
          : { monthlyLimit: body.monthlyLimit }),
      },
    });
    if (!count) throw new NotFoundException('Business not found');
    if (body.paused !== undefined)
      await this.campaigns.tell(
        { id: 'news', tenantId },
        `${body.paused ? 'paused' : 'open'}-${Date.now()}`,
        body.paused
          ? 'We paused your email news'
          : 'You can send email news again',
        body.paused ? body.reason : undefined,
      );
    await this.note(req, 'EMAIL_BUSINESS', 'MarketingSettings', tenantId, body);
    return { ok: true };
  }

  // -------------------------------------------------------- emails of theirs

  @Get('campaigns')
  async all(@Query('status') status?: string) {
    const rows = await this.prisma.marketingCampaign.findMany({
      where: {
        tenantId: { not: null },
        status: status ? status : { not: 'DRAFT' },
      },
      orderBy: { updatedAt: 'desc' },
      take: 100,
      select: {
        id: true,
        name: true,
        subject: true,
        status: true,
        statusReason: true,
        scheduledAt: true,
        startedAt: true,
        recipients: true,
        tenantId: true,
        tenant: { select: { name: true } },
      },
    });
    const stats = await this.campaigns.stats(rows.map((r) => r.id));
    return Promise.all(
      rows.map(async (r) => ({
        ...r,
        stats: stats.get(r.id) ?? null,
        people:
          r.status === 'REVIEW'
            ? (
                await this.campaigns.count(
                  r.tenantId,
                  await this.audienceOf(r.id),
                )
              ).people
            : r.recipients,
      })),
    );
  }

  private async audienceOf(id: string) {
    const c = await this.prisma.marketingCampaign.findUniqueOrThrow({
      where: { id },
      select: { audience: true },
    });
    return c.audience;
  }

  private async ownerOf(id: string) {
    const c = await this.prisma.marketingCampaign.findUnique({
      where: { id },
      select: { tenantId: true },
    });
    if (!c) throw new NotFoundException('Email not found');
    return c.tenantId;
  }

  @Get('campaigns/:id/preview')
  async preview(@Param('id') id: string) {
    return this.campaigns.preview(await this.ownerOf(id), id);
  }

  @Post('campaigns/:id/approve')
  @HttpCode(200)
  async approve(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const done = await this.campaigns.approve(id);
    await this.note(req, 'EMAIL_APPROVE', 'MarketingCampaign', id, {});
    return done;
  }

  @Post('campaigns/:id/reject')
  @HttpCode(200)
  async reject(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: ReasonDto,
  ) {
    const done = await this.campaigns.reject(id, body.reason);
    await this.note(req, 'EMAIL_REJECT', 'MarketingCampaign', id, body);
    return done;
  }

  @Post('campaigns/:id/stop')
  @HttpCode(200)
  async stop(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: ReasonDto,
  ) {
    const tenantId = await this.ownerOf(id);
    const done = await this.campaigns.stop(
      tenantId,
      id,
      `Stopped by the Qmova team: ${body.reason}`,
    );
    await this.campaigns.tell(
      { id, tenantId },
      `stopped-${Date.now()}`,
      `We stopped “${done.name}”`,
      body.reason,
    );
    await this.note(req, 'EMAIL_STOP', 'MarketingCampaign', id, body);
    return done;
  }

  // ------------------------------------------------------ blocked addresses

  @Get('blocked')
  async blocked(@Query('search') search = '') {
    const where: Prisma.SuppressedEmailWhereInput = search.trim()
      ? { email: { contains: search.trim().toLowerCase() } }
      : {};
    const [rows, total] = await Promise.all([
      this.prisma.suppressedEmail.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      this.prisma.suppressedEmail.count({ where }),
    ]);
    return { rows, total };
  }

  /** The address works again. People who stopped the news stay stopped. */
  @Post('blocked/remove')
  @HttpCode(200)
  async unblock(@Req() req: AuthenticatedRequest, @Body() body: UnblockDto) {
    const email = body.email.trim().toLowerCase();
    const { count } = await this.prisma.suppressedEmail.deleteMany({
      where: { email },
    });
    if (!count) throw new NotFoundException('This address is not blocked.');
    await this.note(req, 'EMAIL_UNBLOCK', 'SuppressedEmail', email, {});
    return { ok: true };
  }

  // --------------------------------------------------- news from Qmova itself

  @Get('news')
  ours() {
    return this.campaigns.list(null);
  }

  @Post('news/audience')
  @HttpCode(200)
  audience(@Body() body: AudienceDto) {
    return this.campaigns.count(null, body.audience);
  }

  @Post('news')
  create(@Req() req: AuthenticatedRequest, @Body() body: CreateCampaignDto) {
    return this.campaigns.create(null, req.user.sub, body.template);
  }

  @Get('news/:id')
  one(@Param('id') id: string) {
    return this.campaigns.open(null, id);
  }

  @Patch('news/:id')
  save(@Param('id') id: string, @Body() body: SaveCampaignDto) {
    return this.campaigns.save(null, id, body);
  }

  @Delete('news/:id')
  remove(@Param('id') id: string) {
    return this.campaigns.remove(null, id);
  }

  @Post('news/:id/copy')
  copy(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.campaigns.copy(null, req.user.sub, id);
  }

  @Get('news/:id/preview')
  previewOurs(@Param('id') id: string) {
    return this.campaigns.preview(null, id);
  }

  @Post('news/:id/test')
  @HttpCode(200)
  test(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.campaigns.sendTest(null, id, req.user.sub);
  }

  @Post('news/:id/send')
  @HttpCode(200)
  async send(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: LaunchDto,
  ) {
    const done = await this.campaigns.launch(
      null,
      id,
      body.at ? new Date(body.at) : undefined,
    );
    await this.note(req, 'EMAIL_OWN_NEWS', 'MarketingCampaign', id, body);
    return done;
  }

  @Post('news/:id/stop')
  @HttpCode(200)
  stopOurs(@Param('id') id: string) {
    return this.campaigns.stop(null, id);
  }
}
