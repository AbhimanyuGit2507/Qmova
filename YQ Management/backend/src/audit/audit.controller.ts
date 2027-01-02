import {
  Controller,
  Post,
  Get,
  Req,
  UseGuards,
  Query,
  Res,
} from '@nestjs/common';
import { CheckedBody } from '../common/checked-body';
import { AuditEventDto } from './dto/audit-event.dto';
import { AuditService } from './audit.service';
import { Request } from 'express';
import type { Response } from 'express';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { WorkspaceGuard } from '../auth/workspace.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { redactForAudit } from './redact.util';

@Controller('audit')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Post('log')
  @UseGuards(AuthGuard('jwt'))
  async logFrontendEvent(
    @CheckedBody(AuditEventDto) body: AuditEventDto,
    @Req() request: Request & { user?: any },
  ) {
    const { action, resource, resourceId, details, customerId } = body || {};

    const user = request.user;
    const userId = user?.id || user?.userId || user?.sub || null;
    const tenantId = user?.tenantId || null;

    await this.auditService.log(
      userId,
      tenantId,
      customerId || null,
      typeof action === 'string' && action
        ? action.slice(0, 120)
        : 'Frontend Event',
      typeof resource === 'string' ? resource.slice(0, 120) : null,
      typeof resourceId === 'string' ? resourceId.slice(0, 120) : null,
      'FRONTEND',
      'EVENT',
      200,
      0,
      redactForAudit(details) as Record<string, unknown> | undefined,
      request.ip,
      request.headers['user-agent'],
    );

    return { success: true };
  }

  @Get()
  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN) // Only admins can view audit logs
  async getAuditLogs(
    @Req() request: AuthenticatedRequest,
    @Query('skip') skip?: string,
    @Query('take') take?: string,
    @Query('action') action?: string,
    @Query('status') status?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const tenantId = request.user.tenantId;
    const parsedSkip = Number.parseInt(skip ?? '0', 10);
    const parsedTake = Number.parseInt(take ?? '50', 10);
    const safeSkip =
      Number.isFinite(parsedSkip) && parsedSkip > 0 ? parsedSkip : 0;
    const safeTake = Number.isFinite(parsedTake)
      ? Math.min(Math.max(parsedTake, 1), 200)
      : 50;
    return this.auditService.getLogsForTenant(tenantId, safeSkip, safeTake, {
      action,
      status,
      startDate,
      endDate,
    });
  }

  @Get('export')
  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  async exportAuditLogs(
    @Req() request: AuthenticatedRequest,
    @Res() res: Response,
    @Query('action') action?: string,
    @Query('status') status?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="audit-log-${new Date().toISOString().slice(0, 10)}.csv"`,
    );
    try {
      for await (const chunk of this.auditService.exportCsv(
        request.user.tenantId,
        { action, status, startDate, endDate },
      )) {
        if (!res.write(chunk)) {
          await new Promise((resolve) => res.once('drain', resolve));
        }
      }
    } finally {
      res.end();
    }
  }
}
