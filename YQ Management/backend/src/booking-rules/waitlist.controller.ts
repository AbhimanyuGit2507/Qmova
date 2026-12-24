import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TenantGuard } from '../auth/tenant.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import {
  CreateWaitlistEntryDto,
  ListOffersQueryDto,
  ListWaitlistQueryDto,
} from './dto/booking-rules.dto';
import { WaitlistService } from './waitlist.service';

const actor = (req: AuthenticatedRequest) =>
  req.user.userId ?? req.user.sub ?? null;

/** Customers waiting for a slot, and the offers made to them when one frees up. */
@Controller('waitlist')
@UseGuards(AuthGuard('jwt'), RolesGuard, TenantGuard, PermissionsGuard)
@RequirePagePermission('appointments', 'service-desk')
export class WaitlistController {
  constructor(private readonly waitlist: WaitlistService) {}

  @Post()
  create(
    @Request() req: AuthenticatedRequest,
    @Body() dto: CreateWaitlistEntryDto,
  ) {
    return this.waitlist.createEntry(req.user.tenantId, actor(req), dto);
  }

  @Get()
  list(
    @Request() req: AuthenticatedRequest,
    @Query() query: ListWaitlistQueryDto,
  ) {
    return this.waitlist.list(req.user.tenantId, query);
  }

  @Get('offers')
  listOffers(
    @Request() req: AuthenticatedRequest,
    @Query() query: ListOffersQueryDto,
  ) {
    return this.waitlist.listOffers(req.user.tenantId, query);
  }

  /** Staff confirm the customer wants the slot: books it. */
  @Post('offers/:offerId/accept')
  accept(
    @Request() req: AuthenticatedRequest,
    @Param('offerId', ParseUUIDPipe) offerId: string,
  ) {
    return this.waitlist.acceptOffer(req.user.tenantId, offerId);
  }

  @Post('offers/:offerId/decline')
  @HttpCode(204)
  async decline(
    @Request() req: AuthenticatedRequest,
    @Param('offerId', ParseUUIDPipe) offerId: string,
  ) {
    await this.waitlist.declineOffer(req.user.tenantId, offerId);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.waitlist.cancelEntry(req.user.tenantId, id);
  }
}
