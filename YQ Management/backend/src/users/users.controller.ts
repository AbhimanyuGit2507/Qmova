import {
  Controller,
  Get,
  Post,
  Put,
  Body,
  UseGuards,
  Req,
  Delete,
  Param,
} from '@nestjs/common';
import { UsersService } from './users.service';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import { WorkspaceGuard } from '../auth/workspace.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { Throttle } from '@nestjs/throttler';

@Controller('users')
@UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard, PermissionsGuard)
@Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  getUsers(@Req() req: AuthenticatedRequest) {
    return this.usersService.getUsersForViewer(req.user);
  }

  @Post()
  @Roles(Role.OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  createUser(@Req() req: AuthenticatedRequest, @Body() body: any) {
    return this.usersService.createUser(req.user.tenantId, body, req.user.role);
  }

  @Post('send-invite-email')
  @RequirePagePermission('settings-team')
  @Throttle({ default: { limit: 5, ttl: 60000 } }) // 5 requests per minute
  sendInviteEmail(
    @Req() req: AuthenticatedRequest,
    @Body() body: { email: string; code: string; role: string },
  ) {
    return this.usersService.sendInviteEmail(req.user.tenantId, body);
  }

  @Post('resend-invite/:id')
  @RequirePagePermission('settings-team')
  resendInvite(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.usersService.resendInvite(req.user.tenantId, id);
  }

  @Post(':id/permissions')
  @Roles(Role.OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  async updatePermissions(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body()
    body: {
      role: Role;
      allowedLocationIds?: string[];
      allowedServiceIds?: string[];
      allowedPages?: string[];
      name?: string;
      phone?: string;
      description?: string;
      title?: string;
    },
  ) {
    return this.usersService.updatePermissions(
      req.user.tenantId,
      id,
      body,
      req.user.userId,
      req.user.email,
      req.user.role,
    );
  }

  @Post(':id/role')
  @Roles(Role.OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  async updateRole(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { role: Role },
  ) {
    return this.usersService.updateRole(
      req.user.tenantId,
      id,
      body.role,
      req.user.userId,
      req.user.role,
    );
  }

  @Get('me/export')
  async exportMyData(@Req() req: AuthenticatedRequest) {
    return this.usersService.exportUserData(req.user.tenantId, req.user.userId);
  }

  @Put('me')
  async updateMe(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      name?: string;
      phone?: string;
      description?: string;
      password?: string;
    },
  ) {
    return this.usersService.updateMe(req.user.userId, body);
  }

  @Delete('me')
  async deleteMe(@Req() req: AuthenticatedRequest) {
    return this.usersService.deleteMe(req.user.tenantId, req.user.userId);
  }

  @Delete(':id')
  @RequirePagePermission('settings-team')
  async deleteUser(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const result = await this.usersService.deleteUser(
      req.user.tenantId,
      id,
      req.user.userId,
      req.user.role,
    );
    return result;
  }

  @Post(':id/transfer-ownership')
  @Roles(Role.OWNER) // Must be a OWNER (the actual owner logic is in the service)
  async transferOwnership(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string, // the target user to become owner
  ) {
    return this.usersService.transferOwnership(
      req.user.tenantId,
      req.user.userId, // current owner
      id,
    );
  }
}
