import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { TestAlertDto, UpdateAlertsDto } from './dto/team-alerts.dto';
import { TeamAlertsService } from './team-alerts.service';

const TEAM = [Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF] as const;

const actorOf = (req: AuthenticatedRequest) => ({
  sub: req.user.sub,
  tenantId: req.user.tenantId,
  role: req.user.role,
});

/** Which emails someone gets about their business. */
@Controller('team-alerts')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...TEAM)
export class TeamAlertsController {
  constructor(private readonly alerts: TeamAlertsService) {}

  @Get()
  mine(@Req() req: AuthenticatedRequest) {
    return this.alerts.forPerson(actorOf(req));
  }

  @Patch()
  update(@Req() req: AuthenticatedRequest, @Body() body: UpdateAlertsDto) {
    return this.alerts.update(actorOf(req), body);
  }

  @Post('test')
  @HttpCode(200)
  test(@Req() req: AuthenticatedRequest, @Body() body: TestAlertDto) {
    return this.alerts.sendTest(actorOf(req), body.kind);
  }

  @Get('people')
  @Roles(Role.OWNER, Role.ADMIN)
  people(@Req() req: AuthenticatedRequest) {
    return this.alerts.people(actorOf(req));
  }

  @Get('people/:userId')
  @Roles(Role.OWNER, Role.ADMIN)
  one(@Req() req: AuthenticatedRequest, @Param('userId') userId: string) {
    return this.alerts.forPerson(actorOf(req), userId);
  }

  @Patch('people/:userId')
  @Roles(Role.OWNER, Role.ADMIN)
  updateOne(
    @Req() req: AuthenticatedRequest,
    @Param('userId') userId: string,
    @Body() body: UpdateAlertsDto,
  ) {
    return this.alerts.update(actorOf(req), body, userId);
  }
}

/**
 * The link at the bottom of an alert email. It works without signing in: the
 * signed token says whose alert it is. Opening it changes nothing, because
 * mail scanners open links too; the button does.
 */
@Controller('team-alerts/stop')
export class StopAlertController {
  constructor(private readonly alerts: TeamAlertsService) {}

  @Get(':token')
  info(@Param('token') token: string) {
    return this.alerts.linkInfo(token);
  }

  /** The button on our page, and the one in the mail program (RFC 8058). */
  @Post(':token')
  @HttpCode(200)
  stop(@Param('token') token: string) {
    return this.alerts.setByLink(token, false);
  }

  @Post(':token/undo')
  @HttpCode(200)
  undo(@Param('token') token: string) {
    return this.alerts.setByLink(token, true);
  }
}
