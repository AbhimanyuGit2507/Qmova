import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@prisma/client';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { WorkspaceGuard } from '../auth/workspace.guard';
import { BranchScopeGuard } from '../membership/branch-scope.guard';
import { BranchScoped } from '../membership/branch-scope.decorator';
import { BranchRollupService } from './branch-rollup.service';

@Controller('analytics/rollup')
export class BranchRollupController {
  constructor(private readonly rollup: BranchRollupService) {}

  /**
   * Per-branch KPIs and the organisation total. `locationIds` is an optional
   * comma-separated subset; a branch manager only ever sees their branches.
   */
  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard, BranchScopeGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @BranchScoped({ fields: ['locationId'] })
  @Get()
  getRollup(
    @Req() req: any,
    @Query('timeframe') timeframe?: string,
    @Query('tz') tz?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('locationIds') locationIds?: string,
  ) {
    return this.rollup.getRollup(req.user, {
      timeframe,
      tz,
      startDate,
      endDate,
      locationIds: locationIds
        ? locationIds
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined,
    });
  }
}
