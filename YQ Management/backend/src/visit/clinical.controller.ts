import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { hasClinicalAccess } from '../auth/clinical-access.util';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import type { AuthenticatedRequest } from '../auth/types/auth.types';
import {
  isBranchRestricted,
  scopeWhere,
} from '../membership/branch-scope.util';
import { PrismaService } from '../prisma/prisma.service';
import { actorOf } from './clinical-actor.util';
import { CheckedBody } from '../common/checked-body';
import { MedicalProfileDto } from './dto/clinical.dto';
import { VisitClinicalService } from './visit-clinical.service';
import { VisitService } from './visit.service';
import { BranchRecord } from '../membership/branch-scope.decorator';

/** Patient-level clinical information: profile, earlier versions, who looked. */
@Controller('clinical')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
export class ClinicalController {
  constructor(
    private readonly clinical: VisitClinicalService,
    private readonly visits: VisitService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('customers/:id/medical-profile')
  async getProfile(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    await this.authorizeCustomer(req, id, 'read');
    return this.clinical.getMedicalProfile(
      id,
      req.user.tenantId,
      actorOf(req.user),
    );
  }

  @Put('customers/:id/medical-profile')
  async saveProfile(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @CheckedBody(MedicalProfileDto) body: MedicalProfileDto,
  ) {
    await this.authorizeCustomer(req, id, 'write');
    return this.clinical.saveMedicalProfile(
      id,
      req.user.tenantId,
      body,
      actorOf(req.user),
    );
  }

  @Get('customers/:id/access-log')
  @Roles(Role.OWNER, Role.ADMIN)
  async getAccessLog(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
  ) {
    return this.clinical.getAccessLog(id, req.user.tenantId);
  }

  @BranchRecord('visit')
  @Get('visits/:id/clinical-history')
  async getHistory(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    if (!hasClinicalAccess(req.user, 'read')) {
      throw new ForbiddenException('Clinical access required');
    }
    await this.visits.assertVisitInScope(req.user, req.user.tenantId, id);
    return this.clinical.getHistory(id, req.user.tenantId, actorOf(req.user));
  }

  private async authorizeCustomer(
    req: AuthenticatedRequest,
    customerId: string,
    mode: 'read' | 'write',
  ) {
    if (!hasClinicalAccess(req.user, mode)) {
      throw new ForbiddenException('Clinical access required');
    }
    if (!isBranchRestricted(req.user)) return;
    const seenHere = await this.prisma.visit.count({
      where: scopeWhere(req.user, {
        tenantId: req.user.tenantId,
        customerId,
      }),
    });
    if (!seenHere) throw new NotFoundException('Customer not found');
  }
}
