import {
  Controller,
  Get,
  Post,
  Patch,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ServiceFlowService } from './service-flow.service';
import { CheckedBody } from '../common/checked-body';
import { ApplyTemplateDto } from './dto/apply-template.dto';
import { SimulateFlowDto } from './dto/simulate-flow.dto';
import { CreateFlowDto } from './dto/create-flow.dto';
import { UpdateFlowDto } from './dto/update-flow.dto';
import { CreateStepDto } from './dto/create-step.dto';
import { UpdateStepDto } from './dto/update-step.dto';
import { ReorderStepsDto } from './dto/reorder-steps.dto';
import { SaveStepsDto } from './dto/save-steps.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';

@UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
@Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER)
@RequirePagePermission('service-flow')
@Controller(['service-flows', 'service-flow'])
export class ServiceFlowController {
  constructor(private readonly serviceFlowService: ServiceFlowService) {}

  @Post()
  async createFlow(@Req() req: any, @Body() dto: CreateFlowDto) {
    await this.serviceFlowService.assertServiceInScope(
      req.user,
      req.user.tenantId,
      dto.serviceId,
    );
    return this.serviceFlowService.createFlow(req.user.tenantId, dto);
  }

  @Get()
  getAllFlows(@Req() req: any) {
    return this.serviceFlowService.getAllFlows(req.user.tenantId, req.user);
  }

  @Get('by-service/:serviceId')
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @RequirePagePermission('')
  async getFlowByService(
    @Req() req: any,
    @Param('serviceId') serviceId: string,
  ) {
    await this.serviceFlowService.assertServiceInScope(
      req.user,
      req.user.tenantId,
      serviceId,
    );
    return this.serviceFlowService.getFlowByServiceId(
      req.user.tenantId,
      serviceId,
    );
  }

  /** Save every stage and connection of one offering atomically. */
  @Put('by-service/:serviceId/steps')
  async saveSteps(
    @Req() req: any,
    @Param('serviceId') serviceId: string,
    @Body() dto: SaveStepsDto,
  ) {
    await this.serviceFlowService.assertServiceInScope(
      req.user,
      req.user.tenantId,
      serviceId,
    );
    await this.serviceFlowService.assertStageRefsInScope(
      req.user,
      req.user.tenantId,
      dto.steps ?? [],
    );
    return this.serviceFlowService.saveStepsForService(
      req.user.tenantId,
      serviceId,
      dto,
    );
  }

  @Get('templates/list')
  async listTemplates(@Req() req: any) {
    return this.serviceFlowService.listIndustryTemplates(req.user.tenantId);
  }

  @Post('templates/:templateKey/apply')
  async applyTemplate(
    @Req() req: any,
    @Param('templateKey') templateKey: string,
    @Query('serviceId') serviceId: string,
    @CheckedBody(ApplyTemplateDto) body?: ApplyTemplateDto,
  ) {
    await this.serviceFlowService.assertServiceInScope(
      req.user,
      req.user.tenantId,
      serviceId,
    );
    return this.serviceFlowService.applyIndustryTemplate(
      req.user.tenantId,
      serviceId,
      templateKey,
      body?.includedStepNames,
    );
  }

  @Get(':flowId')
  async getFlow(@Req() req: any, @Param('flowId') flowId: string) {
    await this.serviceFlowService.assertFlowInScope(
      req.user,
      req.user.tenantId,
      flowId,
    );
    return this.serviceFlowService.getFlowWithSteps(req.user.tenantId, flowId);
  }

  @Patch(':flowId')
  async updateFlow(
    @Req() req: any,
    @Param('flowId') flowId: string,
    @Body() dto: UpdateFlowDto,
  ) {
    await this.serviceFlowService.assertFlowInScope(
      req.user,
      req.user.tenantId,
      flowId,
    );
    await this.serviceFlowService.assertServiceInScope(
      req.user,
      req.user.tenantId,
      dto.serviceId,
    );
    return this.serviceFlowService.updateFlow(req.user.tenantId, flowId, dto);
  }

  @Delete(':flowId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteFlow(@Req() req: any, @Param('flowId') flowId: string) {
    await this.serviceFlowService.assertFlowInScope(
      req.user,
      req.user.tenantId,
      flowId,
    );
    return this.serviceFlowService.deleteFlow(req.user.tenantId, flowId);
  }

  @Post(':flowId/duplicate')
  async duplicateFlow(@Req() req: any, @Param('flowId') flowId: string) {
    await this.serviceFlowService.assertFlowInScope(
      req.user,
      req.user.tenantId,
      flowId,
    );
    return this.serviceFlowService.duplicateFlow(req.user.tenantId, flowId);
  }

  @Post(':flowId/simulate')
  async simulateFlow(
    @Req() req: any,
    @Param('flowId') flowId: string,
    @CheckedBody(SimulateFlowDto) input: SimulateFlowDto,
  ) {
    await this.serviceFlowService.assertFlowInScope(
      req.user,
      req.user.tenantId,
      flowId,
    );
    return this.serviceFlowService.simulateFlow(
      req.user.tenantId,
      flowId,
      input,
    );
  }

  @Post(':flowId/steps')
  async createStep(
    @Req() req: any,
    @Param('flowId') flowId: string,
    @Body() dto: CreateStepDto,
  ) {
    await this.serviceFlowService.assertFlowInScope(
      req.user,
      req.user.tenantId,
      flowId,
    );
    await this.serviceFlowService.assertStageRefsInScope(
      req.user,
      req.user.tenantId,
      [dto],
    );
    return this.serviceFlowService.createStep(req.user.tenantId, flowId, dto);
  }

  @Patch(':flowId/steps/:stepId')
  async updateStep(
    @Req() req: any,
    @Param('stepId') stepId: string,
    @Body() dto: UpdateStepDto,
  ) {
    await this.serviceFlowService.assertStepInScope(
      req.user,
      req.user.tenantId,
      stepId,
    );
    await this.serviceFlowService.assertStageRefsInScope(
      req.user,
      req.user.tenantId,
      [dto],
    );
    return this.serviceFlowService.updateStep(req.user.tenantId, stepId, dto);
  }

  @Delete(':flowId/steps/:stepId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteStep(@Req() req: any, @Param('stepId') stepId: string) {
    await this.serviceFlowService.assertStepInScope(
      req.user,
      req.user.tenantId,
      stepId,
    );
    return this.serviceFlowService.deleteStep(req.user.tenantId, stepId);
  }

  @Post(':flowId/steps/reorder')
  async reorderSteps(
    @Req() req: any,
    @Param('flowId') flowId: string,
    @Body() dto: ReorderStepsDto,
  ) {
    await this.serviceFlowService.assertFlowInScope(
      req.user,
      req.user.tenantId,
      flowId,
    );
    return this.serviceFlowService.reorderSteps(
      req.user.tenantId,
      flowId,
      dto.orderedStepIds,
    );
  }
}
