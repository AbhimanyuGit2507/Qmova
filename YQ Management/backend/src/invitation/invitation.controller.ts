import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Throttle } from '@nestjs/throttler';
import { Role } from '@prisma/client';
import {
  resolveInviteLocations,
  resolveInvitePages,
  resolveInviteRole,
} from '../auth/assignable-role.util';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { WorkspaceGuard } from '../auth/workspace.guard';
import { InvitationService } from './invitation.service';
import { EmailInviteDto, JoinCodeDto } from './dto/invitation.dto';

/**
 * The quick invites on the last sign-up step. The Team page has its own, fuller
 * form (`POST /users`).
 */
@Controller('invitations')
@UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard, PermissionsGuard)
@Roles(Role.OWNER, Role.ADMIN, Role.SUPER_ADMIN)
@RequirePagePermission('settings-team')
export class InvitationController {
  constructor(private readonly invitationService: InvitationService) {}

  @Post('send-email')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async sendEmailInvitation(
    @Req() { user }: AuthenticatedRequest,
    @Body() body: EmailInviteDto,
  ) {
    const role = resolveInviteRole(body.role, user.role);
    const allowedPages = resolveInvitePages(undefined, user, role);
    if (body.takesPayments) allowedPages.push('payments:record');
    await this.invitationService.inviteByEmail(
      user.tenantId,
      {
        email: body.email.trim().toLowerCase(),
        role,
        allowedLocationIds: resolveInviteLocations(
          undefined,
          user.allowedLocationIds,
          user.role,
        ),
        allowedPages,
      },
      user.personalSettings?.fullName || 'A team member',
    );
    return { success: true };
  }

  /** A link the owner can share in a chat. Anyone holding it can join. */
  @Post('join-code')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  async createJoinCode(
    @Req() { user }: AuthenticatedRequest,
    @Body() body: JoinCodeDto,
  ) {
    const role = resolveInviteRole(body.role, user.role);
    const invitation = await this.invitationService.createJoinCode(
      user.tenantId,
      role,
      resolveInvitePages(undefined, user, role),
    );
    return { success: true, invitation };
  }
}
