import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Req,
  Query,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import { CustomerService } from './customer.service';
import { CustomerCrmService } from './customer-crm.service';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { resolveLocationFilter } from '../membership/branch-scope.util';
import type { AuthenticatedRequest } from '../auth/types/auth.types';

@UseGuards(JwtAuthGuard)
@Controller(['customer', 'customers'])
export class CustomerController {
  constructor(
    private readonly customerService: CustomerService,
    private readonly crm: CustomerCrmService,
  ) {}

  @Post()
  create(
    @Req() req: AuthenticatedRequest,
    @Body() body: { name: string; phone?: string; email?: string },
  ) {
    return this.customerService.create(req.user.tenantId, body);
  }

  @Get('by-phone')
  findByPhone(@Req() req: AuthenticatedRequest, @Query('phone') phone: string) {
    if (!phone) {
      throw new BadRequestException('Phone parameter is required');
    }
    return this.customerService.findByPhone(phone, req.user.tenantId);
  }

  @Get()
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    return this.customerService.findAll(
      req.user.tenantId,
      cursor,
      limit ? parseInt(limit, 10) : undefined,
      resolveLocationFilter(req.user).locationIds,
    );
  }

  @Get('duplicates')
  @UseGuards(RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  duplicates(@Req() req: AuthenticatedRequest) {
    return this.crm.findDuplicates(req.user.tenantId);
  }

  @Get(':id/timeline')
  timeline(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Query('types') types?: string,
  ) {
    return this.crm.timeline(id, req.user.tenantId, {
      cursor,
      limit: limit ? parseInt(limit, 10) : undefined,
      types: types ? types.split(',').filter(Boolean) : undefined,
    });
  }

  @Post(':id/merge')
  @UseGuards(RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  merge(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { intoId: string },
  ) {
    return this.crm.merge(
      id,
      body?.intoId,
      req.user.tenantId,
      req.user.userId ?? req.user.sub ?? null,
    );
  }

  @Post(':id/erase')
  @UseGuards(RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  erase(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: { confirm: string },
  ) {
    return this.crm.erase(
      id,
      req.user.tenantId,
      req.user.userId ?? req.user.sub ?? null,
      body?.confirm,
    );
  }

  @Get(':id/export')
  @UseGuards(RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  exportData(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.crm.exportData(
      id,
      req.user.tenantId,
      req.user.userId ?? req.user.sub ?? null,
    );
  }

  @Get(':id')
  findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.customerService.findOne(id, req.user.tenantId);
  }

  @Get(':id/visits')
  async getVisits(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const customer = await this.customerService.findOne(id, req.user.tenantId);
    return customer?.visits || [];
  }

  @Patch(':id')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body()
    body: {
      isVip?: boolean;
      isBlocked?: boolean;
      notes?: string;
      name?: string;
      phone?: string;
      email?: string;
    },
  ) {
    return this.customerService.update(id, req.user.tenantId, body);
  }
}
