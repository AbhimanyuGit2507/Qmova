import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  Req,
  Res,
  UseGuards,
  Query,
} from '@nestjs/common';
import { ServiceService } from './service.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import type { AuthenticatedRequest } from '../auth/types/auth.types';

@Controller('service')
export class ServiceController {
  constructor(private readonly serviceService: ServiceService) {}

  // Public endpoint for customer portal - no auth required
  @Get('public/tenant/:tenantId')
  async getPublicServicesForTenant(@Param('tenantId') tenantId: string) {
    return this.serviceService.findAllPublic(tenantId);
  }

  // Public endpoint to get available slots for appointments
  @Get(':id/slots')
  async getAvailableSlots(
    @Param('id') id: string,
    @Query('date') date: string,
    @Query('staffId') staffId?: string,
    @Query('providerId') providerId?: string,
  ) {
    return this.serviceService.getAvailableSlots(
      id,
      date,
      staffId || providerId || undefined,
    );
  }

  // Public endpoint to get available dates for a month
  @Get(':id/available-dates')
  async getAvailableDates(
    @Param('id') id: string,
    @Query('month') month: string,
    @Query('year') year: string,
    @Query('staffId') staffId?: string,
    @Query('providerId') providerId?: string,
  ) {
    return this.serviceService.getAvailableDates(
      id,
      parseInt(month),
      parseInt(year),
      staffId || providerId || undefined,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post()
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  create(
    @Req() req: AuthenticatedRequest,
    @Body()
    body: {
      name: string;
      description?: string;
      expectedDuration?: number;
      locationId?: string;
      queueIds?: string[];
      allowAppointments?: boolean;
      allowProviderSelection?: boolean;
      requireManualCheckIn?: boolean;
      appointmentGranularityMins?: number;
      dateSelectionType?: string;
      maxDaysInAdvance?: number;
      formConfig?: any;
      useLocationHours?: boolean;
      businessHoursOverride?: any;
      exceptionDatesOverride?: any;
      requiredSkills?: string[];
      slaMode?: string;
      warningThresholdMins?: number;
      breachThresholdMins?: number;
      escalationPhones?: string[];
      slaPolicyId?: string | null;
      basePrice?: number | null;
      priceCurrency?: string;
      paymentTiming?: any;
      checkinPayMode?: string;
      allowUnpaidCheckout?: boolean;
      autoSendInvoice?: boolean;
      maxOverdueMinutes?: number;
      slug?: string;
      enableCatalog?: boolean;
      allowOfflinePayment?: boolean;
      communicationConfig?: any;
    },
  ) {
    return this.serviceService.create(req.user.tenantId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Get()
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query('locationId') locationId?: string,
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.serviceService.findAll(
      req.user.tenantId,
      locationId,
      req.user,
      includeArchived === 'true',
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id/deletion-impact')
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  getDeletionImpact(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.serviceService.getDeletionImpact(id, req.user.tenantId);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id/export')
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  async exportServiceData(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Res() res: any,
  ) {
    const { filename, buffer } = await this.serviceService.exportServiceDataZip(
      id,
      req.user.tenantId,
    );

    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    });
    return res.end(buffer);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.serviceService.findOne(id, req.user.tenantId);
  }

  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body()
    body: {
      name?: string;
      description?: string;
      expectedDuration?: number;
      locationId?: string;
      queueIds?: string[];
      allowAppointments?: boolean;
      allowProviderSelection?: boolean;
      requireManualCheckIn?: boolean;
      appointmentGranularityMins?: number;
      dateSelectionType?: string;
      maxDaysInAdvance?: number;
      formConfig?: any;
      useLocationHours?: boolean;
      businessHoursOverride?: any;
      exceptionDatesOverride?: any;
      requiredSkills?: string[];
      slaMode?: string;
      warningThresholdMins?: number;
      breachThresholdMins?: number;
      escalationPhones?: string[];
      slaPolicyId?: string | null;
      basePrice?: number | null;
      priceCurrency?: string;
      paymentTiming?: any;
      checkinPayMode?: string;
      allowUnpaidCheckout?: boolean;
      autoSendInvoice?: boolean;
      maxOverdueMinutes?: number;
      slug?: string;
      enableCatalog?: boolean;
      allowOfflinePayment?: boolean;
      communicationConfig?: any;
    },
  ) {
    return this.serviceService.update(id, req.user.tenantId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  @Roles(Role.OWNER, Role.SUPER_ADMIN)
  remove(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('strategy') strategy?: string,
    @Query('reassignToId') reassignToId?: string,
    @Query('keepHistory') keepHistory?: string,
  ) {
    return this.serviceService.remove(
      id,
      req.user.tenantId,
      strategy,
      reassignToId,
      keepHistory === 'true',
    );
  }
}
