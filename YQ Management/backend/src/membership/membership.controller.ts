import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@prisma/client';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { WorkspaceGuard } from '../auth/workspace.guard';
import { MembershipService } from './membership.service';
import { UpdateMembershipDto } from './dto/membership.dto';

/** Members of the caller's organisation. Owner / admin only (except /me). */
@Controller('memberships')
@UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
@Roles(Role.OWNER, Role.ADMIN, Role.SUPER_ADMIN)
export class MembershipController {
  constructor(private readonly memberships: MembershipService) {}

  @Get('me')
  @Roles(Role.OWNER, Role.ADMIN, Role.SUPER_ADMIN, Role.MANAGER, Role.STAFF)
  me(@Req() req: any) {
    return this.memberships.getMine(req.user);
  }

  @Get()
  list(@Req() req: any) {
    return this.memberships.list(req.user.tenantId, req.user);
  }

  @Patch(':id')
  update(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: UpdateMembershipDto,
  ) {
    return this.memberships.update(req.user.tenantId, id, dto, this.actor(req));
  }

  @Post(':id/suspend')
  suspend(@Req() req: any, @Param('id') id: string) {
    return this.memberships.suspend(req.user.tenantId, id, this.actor(req));
  }

  @Post(':id/reactivate')
  reactivate(@Req() req: any, @Param('id') id: string) {
    return this.memberships.reactivate(req.user.tenantId, id, this.actor(req));
  }

  @Delete(':id')
  remove(@Req() req: any, @Param('id') id: string) {
    return this.memberships.remove(req.user.tenantId, id, this.actor(req));
  }

  private actor(req: any) {
    return {
      userId: req.user.userId,
      role: req.user.role,
      tenantId: req.user.tenantId,
    };
  }
}
