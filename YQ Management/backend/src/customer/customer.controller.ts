import {
  Controller,
  Get,
  Header,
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
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { resolveLocationFilter } from '../membership/branch-scope.util';
import { restrictedLocationIds } from './customer.service';
import {
  CreateCustomerDto,
  EraseCustomerDto,
  MergeCustomerDto,
  UpdateCustomerDto,
} from './dto/customer.dto';
import { CheckedBody } from '../common/checked-body';
import type { AuthenticatedRequest } from '../auth/types/auth.types';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller(['customer', 'customers'])
export class CustomerController {
  constructor(
    private readonly customerService: CustomerService,
    private readonly crm: CustomerCrmService,
  ) {}

  @RequirePagePermission('people', 'service-desk', 'check-in', 'appointments')
  @Post()
  create(@Req() req: AuthenticatedRequest, @Body() body: CreateCustomerDto) {
    return this.customerService.create(
      req.user.tenantId,
      body,
      restrictedLocationIds(req.user),
    );
  }

  @RequirePagePermission('people', 'service-desk', 'check-in', 'appointments')
  @Get('by-phone')
  findByPhone(@Req() req: AuthenticatedRequest, @Query('phone') phone: string) {
    if (!phone) {
      throw new BadRequestException('Phone parameter is required');
    }
    return this.customerService.findByPhone(
      phone,
      req.user.tenantId,
      restrictedLocationIds(req.user),
    );
  }

  @Get('lookup')
  @RequirePagePermission('people', 'service-desk', 'check-in', 'appointments')
  lookup(@Req() req: AuthenticatedRequest, @Query('q') q?: string) {
    return this.customerService.lookup(
      req.user.tenantId,
      String(q ?? '').slice(0, 80),
      restrictedLocationIds(req.user),
    );
  }

  @Get()
  @RequirePagePermission('people')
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
  @RequirePagePermission('people')
  @UseGuards(RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  duplicates(@Req() req: AuthenticatedRequest) {
    return this.crm.findDuplicates(
      req.user.tenantId,
      restrictedLocationIds(req.user),
    );
  }

  @RequirePagePermission(
    'people',
    'service-desk',
    'check-in',
    'appointments',
    'inbox',
    'my-desk',
  )
  @Get('export')
  @UseGuards(RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="customers.csv"')
  exportList(@Req() req: AuthenticatedRequest) {
    return this.crm.exportList(
      req.user.tenantId,
      req.user.userId ?? req.user.sub ?? null,
      restrictedLocationIds(req.user),
    );
  }

  @Get(':id/timeline')
  async timeline(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
    @Query('types') types?: string,
  ) {
    await this.customerService.assertCustomerInScope(
      req.user,
      req.user.tenantId,
      id,
    );
    return this.crm.timeline(id, req.user.tenantId, {
      locationIds: restrictedLocationIds(req.user),
      cursor,
      limit: limit ? parseInt(limit, 10) : undefined,
      types: types ? types.split(',').filter(Boolean) : undefined,
    });
  }

  @RequirePagePermission('people')
  @Post(':id/merge')
  @UseGuards(RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  async merge(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @CheckedBody(MergeCustomerDto) body: MergeCustomerDto,
  ) {
    await this.customerService.assertCustomerInScope(
      req.user,
      req.user.tenantId,
      id,
    );
    await this.customerService.assertCustomerInScope(
      req.user,
      req.user.tenantId,
      body?.intoId,
    );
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
  async erase(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @CheckedBody(EraseCustomerDto) body: EraseCustomerDto,
  ) {
    await this.customerService.assertCustomerInScope(
      req.user,
      req.user.tenantId,
      id,
    );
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
  async exportData(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    await this.customerService.assertCustomerInScope(
      req.user,
      req.user.tenantId,
      id,
    );
    return this.crm.exportData(
      id,
      req.user.tenantId,
      req.user.userId ?? req.user.sub ?? null,
    );
  }

  @RequirePagePermission(
    'people',
    'service-desk',
    'check-in',
    'appointments',
    'inbox',
    'my-desk',
  )
  @Get(':id')
  findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.customerService.findOne(
      id,
      req.user.tenantId,
      restrictedLocationIds(req.user),
    );
  }

  @RequirePagePermission(
    'people',
    'service-desk',
    'check-in',
    'appointments',
    'inbox',
    'my-desk',
  )
  @Get(':id/visits')
  async getVisits(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const customer = await this.customerService.findOne(
      id,
      req.user.tenantId,
      restrictedLocationIds(req.user),
    );
    return customer?.visits || [];
  }

  @RequirePagePermission(
    'people',
    'service-desk',
    'check-in',
    'appointments',
    'inbox',
    'my-desk',
  )
  @Patch(':id')
  async update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: UpdateCustomerDto,
  ) {
    await this.customerService.assertCustomerInScope(
      req.user,
      req.user.tenantId,
      id,
    );
    return this.customerService.update(id, req.user.tenantId, body);
  }
}
