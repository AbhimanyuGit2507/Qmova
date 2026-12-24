import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Req,
  Query,
} from '@nestjs/common';
import { ResourceService } from './resource.service';
import { CreateResourceDto } from './dto/create-resource.dto';
import { UpdateResourceDto } from './dto/update-resource.dto';
import { AuthGuard } from '@nestjs/passport';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import { WorkspaceGuard } from '../auth/workspace.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';

@Controller('resource')
@UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard, PermissionsGuard)
@Roles(Role.OWNER, Role.ADMIN, Role.MANAGER, Role.MANAGER)
export class ResourceController {
  constructor(private readonly resourceService: ResourceService) {}

  @RequirePagePermission('settings-operations')
  @Post()
  create(
    @Req() req: AuthenticatedRequest,
    @Body() createResourceDto: CreateResourceDto,
  ) {
    return this.resourceService.create(req.user.tenantId, createResourceDto);
  }

  @Get()
  findAll(
    @Req() req: AuthenticatedRequest,
    @Query('locationId') locationId?: string,
  ) {
    return this.resourceService.findAll(req.user.tenantId, locationId);
  }

  @Get(':id')
  findOne(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.resourceService.findOne(id, req.user.tenantId);
  }

  @RequirePagePermission('settings-operations')
  @Patch(':id')
  update(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() updateResourceDto: UpdateResourceDto,
  ) {
    return this.resourceService.update(
      id,
      req.user.tenantId,
      updateResourceDto,
    );
  }

  @Delete(':id')
  @Roles(Role.OWNER, Role.ADMIN) // Restrict delete to admins
  remove(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    return this.resourceService.remove(id, req.user.tenantId);
  }
}
