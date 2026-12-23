import { Controller, Post, Body, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  EnterpriseInquiryService,
  CreateEnterpriseInquiryDto,
} from './enterprise-inquiry.service';
import { OptionalJwtAuthGuard } from '../auth/optional-jwt-auth.guard';
import type { Request } from 'express';

@Controller('billing/enterprise-inquiries')
export class EnterpriseInquiryController {
  constructor(private readonly inquiryService: EnterpriseInquiryService) {}

  @Post()
  @Throttle({ default: { limit: 5, ttl: 600_000 } }) // 5 per visitor in 10 minutes
  @UseGuards(OptionalJwtAuthGuard)
  async createInquiry(
    @Req() req: Request & { user?: { tenantId?: string } },
    @Body() dto: CreateEnterpriseInquiryDto,
  ) {
    return this.inquiryService.createInquiry(req.user?.tenantId, dto);
  }
}
