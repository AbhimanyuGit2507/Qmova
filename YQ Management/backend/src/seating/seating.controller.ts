import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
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
import {
  AddGuestDto,
  AddTablesDto,
  ArriveDto,
  ChangeGuestsDto,
  CopySeatingPlanDto,
  CreateSeatingPlanDto,
  FindMeDto,
  HostLinkDto,
  ImportGuestsDto,
  PickDto,
  RemoveGuestsDto,
  ReplyDto,
  SaveGuestDto,
  SaveTableDto,
  SeatEveryoneDto,
  SeatingPlanDto,
} from './dto/seating.dto';
import { FinderService } from './finder.service';
import { SeatingService } from './seating.service';

/**
 * Guests, without signing in. All of them share the Wi-Fi of the hall, so one
 * address may ask often. Names travel in the body, never in an address.
 */
@Controller('seat')
@Throttle({ default: { limit: 900, ttl: 60_000 } })
export class FinderController {
  constructor(private readonly finder: FinderService) {}

  @Get(':code')
  page(@Param('code') code: string) {
    return this.finder.page(code);
  }

  @Post(':code/find')
  @HttpCode(200)
  find(@Param('code') code: string, @Body() body: FindMeDto) {
    return this.finder.find(code, body.name);
  }

  @Post(':code/guest')
  @HttpCode(200)
  pick(@Param('code') code: string, @Body() body: PickDto) {
    return this.finder.pick(code, body.token);
  }

  @Post(':code/arrive')
  @HttpCode(200)
  arrive(@Param('code') code: string, @Body() body: ArriveDto) {
    return this.finder.arrive(code, body.token, body.everyone === true);
  }

  @Post(':code/reply')
  @HttpCode(200)
  reply(@Param('code') code: string, @Body() body: ReplyDto) {
    return this.finder.reply(code, body);
  }
}

/** The team: lists, tables and guests. */
@Controller('seating')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
@RequirePagePermission('service-desk', 'check-in', 'journeys')
export class SeatingController {
  constructor(private readonly seating: SeatingService) {}

  @Get()
  list(@Req() req: AuthenticatedRequest) {
    return this.seating.list(req.user);
  }

  @Post()
  create(@Req() req: AuthenticatedRequest, @Body() body: CreateSeatingPlanDto) {
    return this.seating.create(req.user, body);
  }

  @Get(':id')
  get(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.seating.get(req.user, id);
  }

  @Get(':id/arrivals')
  arrivals(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.seating.arrivals(req.user, id);
  }

  @Patch(':id')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: SeatingPlanDto,
  ) {
    return this.seating.update(req.user, id, body);
  }

  @Delete(':id')
  remove(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.seating.remove(req.user, id);
  }

  @Post(':id/tables')
  addTables(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: AddTablesDto,
  ) {
    return this.seating.addTables(req.user, id, body);
  }

  @Patch(':id/tables/:tableId')
  saveTable(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('tableId') tableId: string,
    @Body() body: SaveTableDto,
  ) {
    return this.seating.saveTable(req.user, id, tableId, body);
  }

  @Delete(':id/tables/:tableId')
  removeTable(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('tableId') tableId: string,
  ) {
    return this.seating.removeTable(req.user, id, tableId);
  }

  @Post(':id/guests')
  addGuest(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: AddGuestDto,
  ) {
    return this.seating.addGuest(req.user, id, body);
  }

  @Post(':id/guests/import')
  @HttpCode(200)
  importGuests(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: ImportGuestsDto,
  ) {
    return this.seating.importGuests(req.user, id, body);
  }

  @Post(':id/guests/change')
  @HttpCode(200)
  changeGuests(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: ChangeGuestsDto,
  ) {
    return this.seating.changeGuests(req.user, id, body);
  }

  @Post(':id/guests/remove')
  @HttpCode(200)
  removeGuests(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: RemoveGuestsDto,
  ) {
    return this.seating.removeGuests(req.user, id, body.ids);
  }

  @Post(':id/seat-everyone')
  @HttpCode(200)
  seatEveryone(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: SeatEveryoneDto,
  ) {
    return this.seating.seatEveryone(req.user, id, body?.numbers === true);
  }

  @Post(':id/copy')
  copy(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: CopySeatingPlanDto,
  ) {
    return this.seating.copy(req.user, id, body);
  }

  @Post(':id/host-link')
  @HttpCode(200)
  hostLink(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: HostLinkDto,
  ) {
    return this.seating.hostLink(req.user, id, body.on);
  }

  @Patch(':id/guests/:guestId')
  saveGuest(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('guestId') guestId: string,
    @Body() body: SaveGuestDto,
  ) {
    return this.seating.saveGuest(req.user, id, guestId, body);
  }
}
