import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@prisma/client';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import {
  CreateInternalMessageDto,
  type InternalChannel,
  MarkInternalReadDto,
} from './dto/internal-message.dto';
import { InternalMessagesService } from './internal-messages.service';

@Controller('internal-messages')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
export class InternalMessagesController {
  constructor(private readonly internalMessages: InternalMessagesService) {}

  @Get()
  list(
    @Req() req: AuthenticatedRequest,
    @Query('channel') channel?: InternalChannel,
    @Query('peerId') peerId?: string,
    @Query('limit') limit?: string,
  ) {
    return this.internalMessages.list(
      req.user,
      channel,
      peerId,
      limit ? parseInt(limit, 10) : 60,
    );
  }

  @Get('unread-count')
  unreadCount(@Req() req: AuthenticatedRequest) {
    return this.internalMessages.unreadCount(req.user);
  }

  @Post()
  send(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateInternalMessageDto,
  ) {
    return this.internalMessages.send(req.user, body);
  }

  @Post('read')
  markRead(
    @Req() req: AuthenticatedRequest,
    @Body() body: MarkInternalReadDto,
  ) {
    return this.internalMessages.markRead(req.user, body);
  }
}
