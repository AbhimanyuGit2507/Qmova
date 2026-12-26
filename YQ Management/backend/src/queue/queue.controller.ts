import {
  Controller,
  Post,
  Get,
  Patch,
  Body,
  Param,
  UseGuards,
  Req,
  Query,
  Delete,
} from '@nestjs/common';
import { QueueService } from './queue.service';
import {
  CreateQueueDto,
  UpdateQueueDto,
  UpdateStatusDto,
} from './dto/queue.dto';
import { AuthGuard } from '@nestjs/passport';
import { QueueStatus, Role } from '@prisma/client';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { WorkspaceGuard } from '../auth/workspace.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { BranchRecord } from '../membership/branch-scope.decorator';
import { branchToSave } from '../membership/branch-scope.util';

@Controller('queue')
@BranchRecord({ id: 'queue', tokenId: 'visit' })
export class QueueController {
  constructor(private readonly queueService: QueueService) {}

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePagePermission('settings-operations')
  @Post()
  async createQueue(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateQueueDto,
  ) {
    body.locationId = branchToSave(req.user, body.locationId);
    return this.queueService.createQueue(req.user.tenantId, body);
  }

  @UseGuards(AuthGuard('jwt'))
  @Get()
  async getQueues(
    @Req() req: AuthenticatedRequest,
    @Query('locationId') locationId?: string,
  ) {
    return this.queueService.getQueuesForTenant(req.user, locationId);
  }

  @UseGuards(AuthGuard('jwt'))
  @Get('outlook')
  async getOutlook(
    @Req() req: AuthenticatedRequest,
    @Query('locationId') locationId?: string,
  ) {
    return this.queueService.outlook(req.user, locationId);
  }

  @UseGuards(AuthGuard('jwt'), WorkspaceGuard)
  @Get(':id')
  async getQueue(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    await this.queueService.assertQueueInScope(req.user, req.user.tenantId, id);
    return this.queueService.getQueueByIdForTenant(id, req.user.tenantId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePagePermission('queues', 'settings-operations')
  @Patch(':id')
  async updateQueue(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: UpdateQueueDto,
  ) {
    await this.queueService.assertQueueInScope(req.user, req.user.tenantId, id);
    return this.queueService.updateQueueForTenant(id, req.user.tenantId, body);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Delete('unlinked/purge')
  async purgeUnlinkedQueues(@Req() req: AuthenticatedRequest) {
    return this.queueService.purgeUnlinkedQueues(req.user.tenantId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePagePermission('settings-operations')
  @Delete(':id')
  async deleteQueue(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    await this.queueService.assertQueueInScope(req.user, req.user.tenantId, id);
    return this.queueService.deleteQueueForTenant(id, req.user.tenantId);
  }

  @UseGuards(AuthGuard('jwt'))
  @Get(':id/tokens')
  async getQueueTokens(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    await this.queueService.assertQueueInScope(req.user, req.user.tenantId, id);
    return this.queueService.getQueueTokensForTenant(id, req.user.tenantId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePagePermission('queues', 'settings-operations')
  @Patch(':id/status')
  async updateStatus(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: UpdateStatusDto,
  ) {
    await this.queueService.assertQueueInScope(req.user, req.user.tenantId, id);
    return this.queueService.updateQueueStatusForTenant(
      id,
      req.user.tenantId,
      body.status,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Post(':id/advance')
  async advanceQueueTurn(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    await this.queueService.assertQueueInScope(req.user, req.user.tenantId, id);
    // Only verify queue belongs to tenant first (ideally in service)
    await this.queueService.getQueueByIdForTenant(id, req.user.tenantId);
    return this.queueService.advanceTurn(id);
  }

  /**
   * Announce-only: plays TV + WhatsApp announcement for the next waiting
   * customer WITHOUT changing their state to IN_SERVICE.
   */
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @Post(':id/announce-next')
  async announceNextInQueue(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    await this.queueService.assertQueueInScope(req.user, req.user.tenantId, id);
    await this.queueService.getQueueByIdForTenant(id, req.user.tenantId);
    return this.queueService.announceNext(id, req.user.userId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Post('tokens/:tokenId/complete')
  async completeQueueToken(
    @Req() req: AuthenticatedRequest,
    @Param('tokenId') tokenId: string,
  ) {
    await this.queueService.assertTokenInScope(
      req.user,
      req.user.tenantId,
      tokenId,
    );
    return this.queueService.completeToken(tokenId, req.user.tenantId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Post('tokens/:tokenId/skip')
  async skipQueueToken(
    @Req() req: AuthenticatedRequest,
    @Param('tokenId') tokenId: string,
  ) {
    if (req.user?.role !== 'SUPER_ADMIN') {
      await this.queueService.assertTokenInScope(
        req.user,
        req.user.tenantId,
        tokenId,
      );
    }
    return this.queueService.skipToken(
      tokenId,
      req.user?.role === 'SUPER_ADMIN' ? undefined : req.user?.tenantId,
    );
  }

  // Public endpoint for customer portal subdomain routing
  @Get('public/tenant/:tenantId')
  async getPublicQueuesForTenant(@Param('tenantId') tenantId: string) {
    return this.queueService.getPublicQueuesForTenant(tenantId);
  }

  // Public endpoint for live TV display
  @Get('public/:id')
  async getPublicQueue(@Param('id') id: string) {
    return this.queueService.getPublicQueue(id);
  }

  // Public endpoint for live TV display tokens
  @Get('public/:id/tokens')
  async getPublicQueueTokens(@Param('id') id: string) {
    return this.queueService.getQueueTokens(id);
  }

  // Public endpoint for live TV display recently called history
  @Get('public/:id/recently-called')
  async getPublicRecentlyCalledTokens(@Param('id') id: string) {
    return this.queueService.getRecentlyCalledTokens(id);
  }
}
