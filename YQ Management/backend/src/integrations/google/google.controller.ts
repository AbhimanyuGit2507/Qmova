import {
  Controller,
  Get,
  Delete,
  Post,
  Query,
  Patch,
  BadRequestException,
  Req,
  UseGuards,
  Param,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { ConfigService } from '@nestjs/config';
import { CheckedBody } from '../../common/checked-body';
import { BookingButtonDto, GoogleSettingsDto } from './dto/google.dto';
import { GoogleService } from './google.service';
import { RolesGuard } from '../../auth/roles.guard';
import { Roles } from '../../auth/roles.decorator';
import { Role } from '@prisma/client';

@Controller('integrations/google')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
export class GoogleController {
  constructor(
    private readonly googleService: GoogleService,
    private readonly configService: ConfigService,
  ) {}

  // ─── Settings ─────────────────────────────────────────────────────────────────

  @Get('business-profile')
  async getBusinessProfileSettings(@Req() req: any) {
    const tenantId = req.user?.tenantId;
    if (!tenantId) throw new BadRequestException('tenantId is required');
    return this.googleService.getSettings(tenantId);
  }

  @Patch('business-profile')
  async updateBusinessProfileSettings(
    @Req() req: any,
    @CheckedBody(GoogleSettingsDto) data: GoogleSettingsDto,
  ) {
    const tenantId = req.user?.tenantId;
    if (!tenantId) throw new BadRequestException('tenantId is required');
    return this.googleService.updateSettings(tenantId, data);
  }

  // ─── Disconnect ────────────────────────────────────────────────────────────────

  @Delete(':integrationId')
  async disconnectAccount(
    @Req() req: any,
    @Param('integrationId') integrationId: string,
  ) {
    const tenantId = req.user?.tenantId;
    if (!tenantId) throw new BadRequestException('tenantId is required');
    return this.googleService.disconnectIntegration(integrationId, tenantId);
  }

  // ─── Calendars ─────────────────────────────────────────────────────────────────

  @Get('calendars/:integrationId')
  async listCalendars(
    @Req() req: any,
    @Param('integrationId') integrationId: string,
  ) {
    const tenantId = req.user?.tenantId;
    if (!tenantId) throw new BadRequestException('tenantId is required');
    return this.googleService.listCalendars(integrationId, tenantId);
  }

  // ─── Google Business Profile ───────────────────────────────────────────────────

  @Get('business-accounts/:integrationId')
  async fetchBusinessAccounts(
    @Req() req: any,
    @Param('integrationId') integrationId: string,
  ) {
    const tenantId = req.user?.tenantId;
    if (!tenantId) throw new BadRequestException('tenantId is required');
    return this.googleService.fetchGoogleBusinessAccounts(
      integrationId,
      tenantId,
    );
  }

  @Post('booking-button')
  async setBookingButton(
    @Req() req: any,
    @CheckedBody(BookingButtonDto) body: BookingButtonDto,
  ) {
    const tenantId = req.user?.tenantId;
    if (!tenantId) throw new BadRequestException('tenantId is required');
    if (!body.integrationId || !body.gbpLocationName || !body.bookingUrl) {
      throw new BadRequestException(
        'integrationId, gbpLocationName, and bookingUrl are required',
      );
    }
    return this.googleService.setBookingUrl(
      body.integrationId,
      tenantId,
      body.gbpLocationName,
      body.bookingUrl,
    );
  }
}
