import {
  Body,
  Controller,
  Delete,
  Get,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@prisma/client';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { WorkspaceGuard } from '../auth/workspace.guard';
import { SsoService } from './sso.service';
import { UpsertSsoConnectionDto } from './sso.dto';

/**
 * Admins may look; only an owner may change it, because whoever controls the
 * identity provider can sign in as anyone, the owner included.
 * Secrets are never returned.
 */
@Controller('sso/connection')
@UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
@Roles(Role.OWNER, Role.ADMIN)
export class SsoAdminController {
  constructor(private readonly sso: SsoService) {}

  private actor = (req: any) => ({
    userId: req.user.userId || req.user.sub,
    role: req.user.role,
  });
  private meta = (req: any) => ({
    ip: req.ip,
    userAgent: req.headers?.['user-agent'],
  });

  @Get()
  get(@Req() req: any) {
    return this.sso.getForTenant(req.user.tenantId);
  }

  @Put()
  @Roles(Role.OWNER)
  upsert(@Req() req: any, @Body() dto: UpsertSsoConnectionDto) {
    return this.sso.upsert(
      req.user.tenantId,
      this.actor(req),
      dto,
      this.meta(req),
    );
  }

  @Delete()
  @Roles(Role.OWNER)
  remove(@Req() req: any) {
    return this.sso.remove(req.user.tenantId, this.actor(req), this.meta(req));
  }
}
