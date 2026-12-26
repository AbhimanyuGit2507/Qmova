import { Controller, Get, UseGuards, Req, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { WeeklyReportService } from './weekly-report.service';
import { AnalyticsService } from './analytics.service';
import { AuthGuard } from '@nestjs/passport';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import { WorkspaceGuard } from '../auth/workspace.guard';
import { resolveLocationFilter } from '../membership/branch-scope.util';
import type { AuthenticatedRequest } from '../auth/types/auth.types';

@Controller('analytics')
export class AnalyticsController {
  constructor(
    private readonly analyticsService: AnalyticsService,
    private readonly weeklyReport: WeeklyReportService,
  ) {}

  /** Last full week against the week before, as in the Monday email. */
  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePagePermission('analytics')
  @Get('weekly-report')
  async getWeeklyReport(
    @Req() req: AuthenticatedRequest,
    @Query('locationId') locationId?: string,
  ) {
    const { locationIds } = resolveLocationFilter(req.user, locationId);
    return this.weeklyReport.build(req.user.tenantId, { locationIds });
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePagePermission('analytics')
  @Get('portal-funnel')
  async getPortalFunnel(
    @Req() req: AuthenticatedRequest,
    @Query('days') days?: string,
  ) {
    return this.analyticsService.getPortalFunnelMetrics(
      req.user.tenantId,
      days ? parseInt(days, 10) : 30,
      resolveLocationFilter(req.user).locationIds,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePagePermission('analytics')
  @Get('export')
  async exportAnalytics(
    @Req() req: AuthenticatedRequest,
    @Res() res: Response,
    @Query('timeframe') timeframe: string,
    @Query('tz') tz: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('locationId') locationId?: string,
  ) {
    const { locationIds } = resolveLocationFilter(req.user, locationId);
    const csv = await this.analyticsService.exportAnalyticsCSV(
      req.user.tenantId,
      timeframe || 'today',
      tz || 'UTC',
      startDate,
      endDate,
      locationId,
      locationIds,
    );
    res.header('Content-Type', 'text/csv');
    res.attachment(`qmova-analytics-${timeframe || 'export'}.csv`);
    return res.send(csv);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePagePermission('analytics')
  @Get()
  async getDashboardAnalytics(
    @Req() req: AuthenticatedRequest,
    @Query('timeframe') timeframe: string,
    @Query('tz') tz: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('locationId') locationId?: string,
  ) {
    const { locationIds } = resolveLocationFilter(req.user, locationId);
    return this.analyticsService.getDashboardAnalytics(
      req.user.tenantId,
      timeframe || 'today',
      tz || 'UTC',
      startDate,
      endDate,
      locationId,
      undefined,
      locationIds,
    );
  }
}
