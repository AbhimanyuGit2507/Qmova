import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Ip,
  Headers,
  Injectable,
  CanActivate,
  ExecutionContext,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { isBranchRestricted } from '../membership/branch-scope.util';
import { PrismaService } from '../prisma/prisma.service';
import { SubscriptionService } from '../subscription/subscription.service';
import { CampaignsService } from './campaigns.service';
import { ContactsService } from './contacts.service';
import { NewsEventsService } from './news-events.service';
import { NewsMailer } from './news-mailer';
import {
  AddContactDto,
  AudienceDto,
  CreateCampaignDto,
  ImportContactsDto,
  JoinNewsDto,
  LaunchDto,
  NewsSettingsDto,
  SaveCampaignDto,
  StopReasonDto,
} from './dto/email-news.dto';

/**
 * The list and the emails belong to the whole business, so someone who may
 * only see some branches does not see them.
 */
@Injectable()
export class WholeBusinessGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const { user } = ctx.switchToHttp().getRequest<AuthenticatedRequest>();
    if (isBranchRestricted(user))
      throw new ForbiddenException(
        'Email news is for people who can see every branch.',
      );
    return true;
  }
}

/** Customers: joining, confirming and stopping, without signing in. */
@Controller('email-news')
export class PublicNewsController {
  constructor(private readonly contacts: ContactsService) {}

  @Get('offer/:tenantId')
  offer(@Param('tenantId') tenantId: string) {
    return this.contacts.offer(tenantId);
  }

  @Get('join/:accessToken')
  offerForVisit(@Param('accessToken') accessToken: string) {
    return this.contacts.offerForVisit(accessToken);
  }

  @Post('join/:accessToken')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  join(
    @Param('accessToken') accessToken: string,
    @Body() body: JoinNewsDto,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.contacts.joinFromVisit(
      accessToken,
      { email: body.email, source: body.source ?? 'STATUS_PAGE' },
      { ip, userAgent },
    );
  }

  /** Changes nothing: mail scanners open every link in an email. */
  @Get('link/:token')
  link(@Param('token') token: string) {
    return this.contacts.linkInfo(token);
  }

  /** The button on the page, and the one mail programs show (RFC 8058). */
  @Post('link/:token')
  @HttpCode(200)
  use(
    @Param('token') token: string,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.contacts.useLink(token, { ip, userAgent });
  }

  @Post('link/:token/undo')
  @HttpCode(200)
  undo(
    @Param('token') token: string,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.contacts.undoStop(token, { ip, userAgent });
  }

  @Post('link/:token/reason')
  @HttpCode(200)
  reason(@Param('token') token: string, @Body() body: StopReasonDto) {
    return this.contacts.stopReason(token, body.reason);
  }
}

@Controller('email-news')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard, WholeBusinessGuard)
@Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
@RequirePagePermission('marketing')
export class EmailNewsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contacts: ContactsService,
    private readonly campaigns: CampaignsService,
    private readonly mailer: NewsMailer,
    private readonly events: NewsEventsService,
    private readonly subscriptions: SubscriptionService,
  ) {}

  private inPlan(req: AuthenticatedRequest) {
    return this.subscriptions.requireFeature(
      req.user.tenantId,
      'emailMarketing',
      'Email news',
    );
  }

  @Get()
  async overview(@Req() req: AuthenticatedRequest) {
    const { tenantId } = req.user;
    const [
      settings,
      allowance,
      record,
      offer,
      look,
      closed,
      waiting,
      bookingLink,
    ] = await Promise.all([
      this.contacts.settings(tenantId),
      this.campaigns.allowance(tenantId),
      this.events.record(tenantId, 30),
      this.contacts.offer(tenantId),
      this.campaigns.lookOf(tenantId),
      this.mailer.notReady(),
      this.prisma.marketingContact.groupBy({
        by: ['status'],
        where: { tenantId },
        _count: true,
      }),
      this.campaigns.bookingLink(tenantId),
    ]);
    return {
      settings,
      allowance,
      record,
      offerText: offer.text,
      sender: {
        name: look.look.name,
        address: look.look.address,
        ...(await this.campaigns.sender(tenantId, look)),
        shared: this.mailer.from,
      },
      open: !closed,
      bookingLink,
      people: Object.fromEntries(waiting.map((w) => [w.status, w._count])),
    };
  }

  @Patch('settings')
  async settings(
    @Req() req: AuthenticatedRequest,
    @Body() body: NewsSettingsDto,
  ) {
    await this.inPlan(req);
    const { tenantId } = req.user;
    const { optInText, ...rest } = body;
    const data = {
      ...rest,
      ...(optInText === undefined
        ? {}
        : { optInText: optInText?.trim() || null }),
    };
    await this.prisma.marketingSettings.upsert({
      where: { tenantId },
      update: data,
      create: { tenantId, ...data },
    });
    return this.overview(req);
  }

  @Get('contacts')
  list(
    @Req() req: AuthenticatedRequest,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
  ) {
    return this.contacts.list(req.user.tenantId, {
      search,
      status,
      page: Number(page) || 1,
    });
  }

  @Get('contacts/:id')
  history(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.contacts.history(req.user.tenantId, id);
  }

  @Post('contacts')
  async add(@Req() req: AuthenticatedRequest, @Body() body: AddContactDto) {
    await this.inPlan(req);
    return this.contacts.add(req.user.tenantId, req.user.sub, body);
  }

  @Post('contacts/import')
  async import(
    @Req() req: AuthenticatedRequest,
    @Body() body: ImportContactsDto,
  ) {
    await this.inPlan(req);
    return this.contacts.import(req.user.tenantId, req.user.sub, body);
  }

  @Post('contacts/:id/stop')
  @HttpCode(200)
  stopContact(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.contacts.stop(req.user.tenantId, req.user.sub, id);
  }

  @Post('audience')
  @HttpCode(200)
  audience(@Req() req: AuthenticatedRequest, @Body() body: AudienceDto) {
    return this.campaigns.count(req.user.tenantId, body.audience);
  }

  @Get('campaigns')
  campaignList(@Req() req: AuthenticatedRequest) {
    return this.campaigns.list(req.user.tenantId);
  }

  @Post('campaigns')
  async create(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateCampaignDto,
  ) {
    await this.inPlan(req);
    return this.campaigns.create(
      req.user.tenantId,
      req.user.sub,
      body.template,
    );
  }

  @Get('campaigns/:id')
  one(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.campaigns.open(req.user.tenantId, id);
  }

  @Patch('campaigns/:id')
  async save(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: SaveCampaignDto,
  ) {
    await this.inPlan(req);
    return this.campaigns.save(req.user.tenantId, id, body);
  }

  @Delete('campaigns/:id')
  remove(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.campaigns.remove(req.user.tenantId, id);
  }

  @Post('campaigns/:id/copy')
  async copy(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    await this.inPlan(req);
    return this.campaigns.copy(req.user.tenantId, req.user.sub, id);
  }

  @Get('campaigns/:id/preview')
  preview(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.campaigns.preview(req.user.tenantId, id);
  }

  @Post('campaigns/:id/test')
  @HttpCode(200)
  async test(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    await this.inPlan(req);
    return this.campaigns.sendTest(req.user.tenantId, id, req.user.sub);
  }

  @Post('campaigns/:id/send')
  @HttpCode(200)
  async launch(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: LaunchDto,
  ) {
    await this.inPlan(req);
    return this.campaigns.launch(
      req.user.tenantId,
      id,
      body.at ? new Date(body.at) : undefined,
    );
  }

  @Post('campaigns/:id/stop')
  @HttpCode(200)
  stop(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.campaigns.stop(req.user.tenantId, id);
  }
}
