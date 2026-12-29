import {
  Controller,
  Delete,
  Get,
  Post,
  Body,
  Req,
  UseGuards,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApplySetupDto, ProposeSetupDto } from './dto/setup.dto';
import { SetupService } from './setup/setup.service';
import { OnboardingService } from './onboarding.service';
import { Role } from '@prisma/client';
import { SampleDataService } from './sample-data.service';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('onboarding')
export class OnboardingController {
  constructor(
    private readonly onboardingService: OnboardingService,
    private readonly sampleData: SampleDataService,
    private readonly setup: SetupService,
  ) {}

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @Get('sample-data')
  getSampleData(@Req() req: AuthenticatedRequest) {
    return this.sampleData.status(req.user.tenantId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @Post('sample-data')
  addSampleData(@Req() req: AuthenticatedRequest) {
    return this.sampleData.add(req.user.tenantId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @Delete('sample-data')
  removeSampleData(@Req() req: AuthenticatedRequest) {
    return this.sampleData.remove(req.user.tenantId);
  }

  @Get('business-catalog')
  getBusinessCatalog() {
    return this.onboardingService.getBusinessCatalog();
  }

  /**
   * Check plan fit for given resource requirements.
   * No auth required so it can be called before account creation too.
   * GET /onboarding/check-plan-fit?locations=2&services=5
   */
  @Get('check-plan-fit')
  async checkPlanFit(
    @Query('locations') locations: string,
    @Query('services') services: string,
    @Query('currency') currency?: string,
  ) {
    const totalLocations = Math.max(1, parseInt(locations ?? '1', 10) || 1);
    const totalServices = Math.max(0, parseInt(services ?? '0', 10) || 0);
    return this.onboardingService.checkPlanFit(
      totalLocations,
      totalServices,
      currency?.trim().toUpperCase(),
    );
  }

  /** A set-up from the owner's words, or a change to the one they are looking at. */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @Throttle({ default: { limit: 12, ttl: 60_000 } })
  @Post('setup/propose')
  proposeSetup(@Req() req: AuthenticatedRequest, @Body() dto: ProposeSetupDto) {
    return this.setup.propose(req.user.tenantId, dto);
  }

  /** Creates what the owner confirmed. */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @Post('setup/apply')
  applySetup(@Req() req: AuthenticatedRequest, @Body() dto: ApplySetupDto) {
    return this.setup.apply(req.user, dto);
  }
}
