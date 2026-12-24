import {
  Controller,
  Delete,
  Get,
  Logger,
  Post,
  Body,
  Req,
  UseGuards,
  Query,
} from '@nestjs/common';
import { OnboardingService } from './onboarding.service';
import { Role } from '@prisma/client';
import { SampleDataService } from './sample-data.service';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ServiceFlowService } from '../service-flow/service-flow.service';

@Controller('onboarding')
export class OnboardingController {
  private readonly logger = new Logger(OnboardingController.name);

  constructor(
    private readonly onboardingService: OnboardingService,
    private readonly flowService: ServiceFlowService,
    private readonly sampleData: SampleDataService,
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

  /**
   * Provisions all locations, services, and queues atomically.
   * POST /onboarding/provision-multi
   */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.SUPER_ADMIN)
  @Post('provision-multi')
  async provisionMulti(@Req() req: any, @Body() body: any) {
    const result = await this.onboardingService.provisionMulti(
      req.user.tenantId,
      body,
    );

    for (const { serviceId, templateKey, stages } of result.locations.flatMap(
      (l) => l.staged,
    )) {
      try {
        await this.flowService.applyIndustryTemplate(
          req.user.tenantId,
          serviceId,
          templateKey,
          stages,
        );
      } catch (error) {
        // The business can still open: this service just starts as one stop.
        this.logger.error(`No stages added to service ${serviceId}`, error);
      }
    }

    return result;
  }
}
