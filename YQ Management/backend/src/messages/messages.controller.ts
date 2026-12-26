import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  Req,
  Query,
} from '@nestjs/common';
import { MessagesService } from './messages.service';
import { AuthGuard } from '@nestjs/passport';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { resolveLocationFilter } from '../membership/branch-scope.util';
import { SendMessageDto } from './dto/message.dto';
import { BranchRecord } from '../membership/branch-scope.decorator';

@Controller('messages')
@UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard)
@Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
@RequirePagePermission(
  'inbox',
  'service-desk',
  'check-in',
  'appointments',
  'people',
)
@BranchRecord({ tokenId: 'visit' })
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  /** The workspace, once it is clear this chat is at one of the person's branches. */
  private async mine(req: AuthenticatedRequest, phone: string) {
    await this.messagesService.assertChatAtBranches(
      req.user.tenantId,
      phone,
      resolveLocationFilter(req.user).locationIds,
    );
    return req.user.tenantId;
  }

  @Get('token/:tokenId')
  async getMessages(
    @Req() req: AuthenticatedRequest,
    @Param('tokenId') tokenId: string,
  ) {
    return this.messagesService.getMessages(tokenId, req.user.tenantId);
  }

  @Post('token/:tokenId')
  async sendMessage(
    @Req() req: AuthenticatedRequest,
    @Param('tokenId') tokenId: string,
    @Body() body: SendMessageDto,
  ) {
    return this.messagesService.sendMessageFromOperator(
      tokenId,
      body.text || '',
      req.user.tenantId,
    );
  }

  @RequirePagePermission('inbox')
  @Get('inbox')
  async getInbox(
    @Req() req: AuthenticatedRequest,
    @Query('locationId') locationId?: string,
  ) {
    const branch = resolveLocationFilter(req.user, locationId);
    return this.messagesService.getInbox(
      req.user.tenantId,
      branch.locationId ? [branch.locationId] : branch.locationIds,
    );
  }

  /** One chat as the inbox lists it, or null when there is none yet. */
  @Get('inbox/:phone/chat')
  async getChat(
    @Req() req: AuthenticatedRequest,
    @Param('phone') phone: string,
  ) {
    return this.messagesService.getChat(await this.mine(req, phone), phone);
  }

  @Get('inbox/:phone/dossier')
  async getInboxDossier(
    @Req() req: AuthenticatedRequest,
    @Param('phone') phone: string,
  ) {
    return this.messagesService.getInboxDossier(
      await this.mine(req, phone),
      phone,
    );
  }

  @Patch('inbox/:phone/customer')
  async updateInboxCustomer(
    @Req() req: AuthenticatedRequest,
    @Param('phone') phone: string,
    @Body()
    body: {
      name?: string;
      email?: string;
      notes?: string;
      isVip?: boolean;
      isBlocked?: boolean;
    },
  ) {
    return this.messagesService.updateInboxCustomer(
      await this.mine(req, phone),
      phone,
      body,
    );
  }

  @Get('inbox/:phone')
  async getInboxMessages(
    @Req() req: AuthenticatedRequest,
    @Param('phone') phone: string,
  ) {
    return this.messagesService.getInboxMessages(
      await this.mine(req, phone),
      phone,
    );
  }

  @RequirePagePermission('inbox')
  @Post('inbox/:phone/sync')
  async syncInboxChat(
    @Req() req: AuthenticatedRequest,
    @Param('phone') phone: string,
  ) {
    const count = await this.messagesService.syncEvolutionChatHistory(
      await this.mine(req, phone),
      phone,
      true, // forceSync
    );
    return { success: true, count };
  }

  @Post('inbox/:phone')
  async sendInboxMessage(
    @Req() req: AuthenticatedRequest,
    @Param('phone') phone: string,
    @Body() body: SendMessageDto,
  ) {
    return this.messagesService.sendInboxMessage(
      await this.mine(req, phone),
      phone,
      body.text,
      body.media,
      body.mediaType,
      body.fileName,
    );
  }

  @RequirePagePermission('inbox')
  @Delete('inbox/:id')
  async deleteMessage(
    @Req() req: AuthenticatedRequest,
    @Param('id') messageId: string,
  ) {
    const phone = await this.messagesService.phoneOfMessage(
      req.user.tenantId,
      messageId,
    );
    return this.messagesService.deleteMessage(
      await this.mine(req, phone),
      messageId,
    );
  }

  @RequirePagePermission('inbox')
  @Post('inbox/:phone/read')
  async markAsRead(
    @Req() req: AuthenticatedRequest,
    @Param('phone') phone: string,
  ) {
    return this.messagesService.markAsRead(await this.mine(req, phone), phone);
  }

  @Post('inbox/:phone/toggle-bot')
  async toggleBotAlias(
    @Req() req: AuthenticatedRequest,
    @Param('phone') phone: string,
    @Body()
    body: {
      paused?: boolean;
      agentInfo?: {
        agentName?: string;
        agentId?: string;
        agentRole?: string;
        agentType?: string;
      };
    },
  ) {
    return this.messagesService.toggleBot(
      await this.mine(req, phone),
      phone,
      body?.paused,
      body?.agentInfo,
    );
  }

  @Post('inbox/:phone/payment-link')
  async sendPaymentLink(
    @Req() req: AuthenticatedRequest,
    @Param('phone') phone: string,
    @Body() body: { visitId: string; visitStepId?: string },
  ) {
    return this.messagesService.sendPaymentLink(
      await this.mine(req, phone),
      phone,
      body.visitId,
      body.visitStepId,
    );
  }
}
