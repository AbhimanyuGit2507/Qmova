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
  Query,
  UseGuards,
} from '@nestjs/common';
import { LocationService } from './location.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { BranchScopeGuard } from '../membership/branch-scope.guard';
import {
  BranchRecord,
  BranchScoped,
} from '../membership/branch-scope.decorator';
import { CreateLocationDto, UpdateLocationDto } from './dto/location.dto';
import { Role } from '@prisma/client';
import type { AuthenticatedRequest } from '../auth/types/auth.types';

@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard, BranchScopeGuard)
@Controller('location')
@BranchRecord('location')
export class LocationController {
  constructor(private readonly locationService: LocationService) {}

  @Post()
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  create(@Req() req: AuthenticatedRequest, @Body() body: CreateLocationDto) {
    return this.locationService.create(req.user.tenantId, body);
  }

  @Get()
  findAll(@Req() req: AuthenticatedRequest) {
    return this.locationService.findAll(req.user.tenantId, req.user);
  }

  @Get(':id/deletion-impact')
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  getDeletionImpact(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.locationService.getDeletionImpact(id, req.user.tenantId);
  }

  @Get(':id/export')
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  async exportLocationData(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Res() res: any,
  ) {
    const { filename, buffer } =
      await this.locationService.exportLocationDataZip(id, req.user.tenantId);

    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Content-Length': buffer.length,
    });
    return res.end(buffer);
  }

  @Get(':id')
  findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.locationService.findOne(id, req.user.tenantId, req.user);
  }

  @Patch(':id')
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
  @RequirePagePermission('settings-operations')
  @BranchScoped({ fields: ['id'] })
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: UpdateLocationDto,
  ) {
    return this.locationService.update(id, req.user.tenantId, body);
  }

  @Delete(':id')
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  remove(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Query('deleteQueues') deleteQueues?: string,
    @Query('archiveData') archiveData?: string,
  ) {
    return this.locationService.remove(id, req.user.tenantId, {
      deleteQueues: deleteQueues !== 'false',
      archiveData: archiveData !== 'false',
    });
  }
}
