import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiKeyGuard, RequireScope } from './api-key.guard';
import { ApiPlanGuard } from './api-plan.guard';
import { ApiRateLimitGuard } from './api-rate-limit.guard';
import {
  CancelVisitRequestDto,
  CreateVisitRequestDto,
} from './dto/public-api.dto';
import type { ListQuery } from './public-api.service';
import { PublicApiService } from './public-api.service';

interface ApiRequest {
  user: { tenantId: string };
}

/**
 * API for a workspace's own systems, authenticated with an API key. Described
 * for customers in frontend/content/docs/api/index.mdx; keep the two in step.
 */
@Controller('public-api/v1')
@UseGuards(ApiKeyGuard, ApiRateLimitGuard, ApiPlanGuard)
export class PublicApiController {
  constructor(private readonly api: PublicApiService) {}

  @Get('visits')
  @RequireScope('visits:read')
  listVisits(@Req() req: ApiRequest, @Query() query: ListQuery) {
    return this.api.listVisits(req.user.tenantId, query);
  }

  @Get('visits/:id')
  @RequireScope('visits:read')
  getVisit(@Req() req: ApiRequest, @Param('id') id: string) {
    return this.api.getVisit(req.user.tenantId, id);
  }

  @Post('visits')
  @RequireScope('visits:write')
  createVisit(
    @Req() req: ApiRequest,
    @Body() body: CreateVisitRequestDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.api.createVisit(req.user.tenantId, body, idempotencyKey);
  }

  @Post('visits/:id/cancel')
  @HttpCode(200)
  @RequireScope('visits:write')
  cancelVisit(
    @Req() req: ApiRequest,
    @Param('id') id: string,
    @Body() body: CancelVisitRequestDto,
  ) {
    return this.api.cancelVisit(req.user.tenantId, id, body?.reason);
  }

  @Get('appointments')
  @RequireScope('appointments:read')
  listAppointments(@Req() req: ApiRequest, @Query() query: ListQuery) {
    return this.api.listAppointments(req.user.tenantId, query);
  }

  @Get('appointments/:id')
  @RequireScope('appointments:read')
  getAppointment(@Req() req: ApiRequest, @Param('id') id: string) {
    return this.api.getAppointment(req.user.tenantId, id);
  }

  @Get('services')
  @RequireScope('catalog:read')
  listServices(@Req() req: ApiRequest, @Query() query: ListQuery) {
    return this.api.listServices(req.user.tenantId, query);
  }

  @Get('locations')
  @RequireScope('catalog:read')
  listLocations(@Req() req: ApiRequest, @Query() query: ListQuery) {
    return this.api.listLocations(req.user.tenantId, query);
  }
}
