import {
  BadRequestException,
  Controller,
  Get,
  Post,
  Body,
  Delete,
  Param,
  UseGuards,
  Req,
} from '@nestjs/common';
import { InvitationService } from './invitation.service';
import { EmailService } from '../email/email.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import { UuidPipe } from '../common/pipes/validation.pipes';
import { TenantGuard } from '../auth/tenant.guard';
import { CreateInvitationDto } from './dto/invitation.dto';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import {
  resolveInviteLocations,
  mayPassOnInvite,
  resolveInvitePages,
  resolveInviteRole,
} from '../auth/assignable-role.util';

@Controller('invitations')
@UseGuards(AuthGuard('jwt'), RolesGuard, TenantGuard)
export class InvitationController {
  constructor(
    private readonly invitationService: InvitationService,
    private readonly emailService: EmailService,
    private readonly prisma: PrismaService,
  ) {}

  /** The role and branches on an invitation never exceed the inviter's own. */
  private authorizeInvite(
    req: AuthenticatedRequest,
    body: CreateInvitationDto,
  ): CreateInvitationDto {
    const role = resolveInviteRole(body.role, req.user.role);
    return {
      ...body,
      role,
      allowedLocationIds: resolveInviteLocations(
        body.allowedLocationIds,
        req.user.allowedLocationIds,
        req.user.role,
      ),
      allowedPages: resolveInvitePages(body.allowedPages, req.user, role),
    };
  }

  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.MANAGER)
  @Get()
  async getInvitations(@Req() req: AuthenticatedRequest) {
    const invitations = await this.invitationService.getInvitations(
      req.user.tenantId,
    );
    return invitations.filter((i) => mayPassOnInvite(i, req.user));
  }

  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.MANAGER)
  @Post()
  async createInvitation(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateInvitationDto,
  ) {
    const invitation = await this.invitationService.createInvitation(
      req.user.tenantId,
      this.authorizeInvite(req, body),
    );
    return { success: true, invitation };
  }

  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.MANAGER)
  @Post('send-email')
  async sendEmailInvitation(
    @Req() req: AuthenticatedRequest,
    @Body() body: CreateInvitationDto & { email: string },
  ) {
    if (!body.email) {
      throw new BadRequestException('Email is required to send an invitation');
    }

    const invitation = await this.invitationService.createInvitation(
      req.user.tenantId,
      this.authorizeInvite(req, body),
    );

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: req.user.tenantId },
    });

    const userSettings = req.user.personalSettings;
    const inviterName = userSettings?.fullName || 'A team member';

    await this.emailService.sendTeamInviteEmail(
      body.email,
      invitation.code,
      inviterName,
      tenant?.name || 'Your Team',
      invitation.role,
    );

    return { success: true, invitation };
  }

  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  @Post('join-code')
  async createJoinCode(
    @Req() req: AuthenticatedRequest,
    @Body() body: { role?: string },
  ) {
    const role = resolveInviteRole(body.role, req.user.role);
    const invitation = await this.invitationService.createJoinCode(
      req.user.tenantId,
      role,
      resolveInvitePages(undefined, req.user, role),
    );
    return { success: true, invitation };
  }

  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.MANAGER)
  @Delete(':id')
  async revokeInvitation(
    @Req() req: AuthenticatedRequest,
    @Param('id', UuidPipe) id: string,
  ) {
    await this.invitationService.revokeInvitation(id, req.user.tenantId);
    return { success: true };
  }
}
