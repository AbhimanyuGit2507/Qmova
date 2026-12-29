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
import {
  AddGuestDto,
  AddTablesDto,
  ChangeGuestsDto,
  ImportGuestsDto,
  RemoveGuestsDto,
  SaveGuestDto,
  SaveTableDto,
  SeatEveryoneDto,
} from './dto/seating.dto';
import { HostLinkGuard, type HostRequest } from './host-link.guard';
import { SeatingService } from './seating.service';

/**
 * The hosts of an event look after their own guest list, with a private link
 * and without an account. They cannot reach the settings, other lists or the
 * notes the team keeps.
 */
@Controller('seat-host')
@UseGuards(HostLinkGuard)
@Throttle({ default: { limit: 240, ttl: 60_000 } })
export class HostController {
  constructor(private readonly seating: SeatingService) {}

  @Get()
  async get(@Req() { eventHost: host }: HostRequest) {
    const list = await this.seating.get(host.who, host.planId);
    return {
      ...list,
      hostUrl: null,
      serviceId: null,
      locationId: null,
      guests: list.guests.map((g) => ({ ...g, note: null })),
    };
  }

  @Get('arrivals')
  arrivals(@Req() { eventHost: host }: HostRequest) {
    return this.seating.arrivals(host.who, host.planId);
  }

  @Post('tables')
  addTables(
    @Req() { eventHost: host }: HostRequest,
    @Body() body: AddTablesDto,
  ) {
    return this.seating.addTables(host.who, host.planId, body);
  }

  @Patch('tables/:tableId')
  saveTable(
    @Req() { eventHost: host }: HostRequest,
    @Param('tableId') tableId: string,
    @Body() body: SaveTableDto,
  ) {
    return this.seating.saveTable(host.who, host.planId, tableId, body);
  }

  @Delete('tables/:tableId')
  removeTable(
    @Req() { eventHost: host }: HostRequest,
    @Param('tableId') tableId: string,
  ) {
    return this.seating.removeTable(host.who, host.planId, tableId);
  }

  @Post('guests')
  async addGuest(
    @Req() { eventHost: host }: HostRequest,
    @Body() body: AddGuestDto,
  ) {
    const guest = await this.seating.addGuest(host.who, host.planId, {
      ...body,
      note: undefined,
    });
    return { id: guest.id };
  }

  @Post('guests/import')
  @HttpCode(200)
  importGuests(
    @Req() { eventHost: host }: HostRequest,
    @Body() body: ImportGuestsDto,
  ) {
    return this.seating.importGuests(host.who, host.planId, body);
  }

  @Post('guests/change')
  @HttpCode(200)
  changeGuests(
    @Req() { eventHost: host }: HostRequest,
    @Body() body: ChangeGuestsDto,
  ) {
    return this.seating.changeGuests(host.who, host.planId, body);
  }

  @Post('guests/remove')
  @HttpCode(200)
  removeGuests(
    @Req() { eventHost: host }: HostRequest,
    @Body() body: RemoveGuestsDto,
  ) {
    return this.seating.removeGuests(host.who, host.planId, body.ids);
  }

  @Patch('guests/:guestId')
  saveGuest(
    @Req() { eventHost: host }: HostRequest,
    @Param('guestId') guestId: string,
    @Body() body: SaveGuestDto,
  ) {
    return this.seating.saveGuest(host.who, host.planId, guestId, {
      ...body,
      note: undefined,
    });
  }

  @Post('seat-everyone')
  @HttpCode(200)
  seatEveryone(
    @Req() { eventHost: host }: HostRequest,
    @Body() body: SeatEveryoneDto,
  ) {
    return this.seating.seatEveryone(
      host.who,
      host.planId,
      body?.numbers === true,
    );
  }
}
