import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
  Req,
} from '@nestjs/common';
import { SlaPolicyService } from './sla-policy.service';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import { CreateSlaPolicyDto, UpdateSlaPolicyDto } from './dto/sla-policy.dto';

const SLA_EDITORS = [
  Role.OWNER,
  Role.SUPER_ADMIN,
  Role.ADMIN,
  Role.MANAGER,
] as const;

@Controller('sla-policies')
@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
export class SlaPolicyController {
  constructor(private readonly slaPolicyService: SlaPolicyService) {}

  @Get()
  findAll(@Req() req: AuthenticatedRequest) {
    return this.slaPolicyService.findAll(req.user.tenantId);
  }

  @Post()
  @Roles(...SLA_EDITORS)
  @RequirePagePermission('settings-operations')
  create(@Req() req: AuthenticatedRequest, @Body() data: CreateSlaPolicyDto) {
    return this.slaPolicyService.create(req.user.tenantId, data);
  }

  @Patch(':id')
  @Roles(...SLA_EDITORS)
  @RequirePagePermission('settings-operations')
  update(
    @Param('id') id: string,
    @Req() req: AuthenticatedRequest,
    @Body() data: UpdateSlaPolicyDto,
  ) {
    return this.slaPolicyService.update(id, req.user.tenantId, data);
  }

  @Delete(':id')
  @Roles(...SLA_EDITORS)
  @RequirePagePermission('settings-operations')
  remove(@Param('id') id: string, @Req() req: AuthenticatedRequest) {
    return this.slaPolicyService.remove(id, req.user.tenantId);
  }
}
