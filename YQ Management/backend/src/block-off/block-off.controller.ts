import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { BlockOffService } from './block-off.service';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import { WorkspaceGuard } from '../auth/workspace.guard';
import { CreateBlockOffDto } from './dto/block-off.dto';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { BranchRecord } from '../membership/branch-scope.decorator';

@Controller('block-offs')
@UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
@BranchRecord('blockOff')
export class BlockOffController {
  constructor(private readonly blockOffService: BlockOffService) {}

  @Post()
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  async createBlockOff(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateBlockOffDto,
  ) {
    return this.blockOffService.createBlockOff(req.user.tenantId, body);
  }

  @Get()
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  async getBlockOffs(
    @Req() req: AuthenticatedRequest,
    @Query('locationId') locationId?: string,
    @Query('queueId') queueId?: string,
  ) {
    return this.blockOffService.getBlockOffs(req.user, locationId, queueId);
  }

  @Delete(':id')
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  async deleteBlockOff(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    /** 'later': this one and every later date of the same repeating block. */
    @Query('also') also?: string,
  ) {
    return this.blockOffService.deleteBlockOff(
      req.user.tenantId,
      id,
      also === 'later',
    );
  }
}
