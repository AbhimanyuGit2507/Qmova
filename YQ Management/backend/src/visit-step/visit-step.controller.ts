import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';
import { VisitStepService } from './visit-step.service';
import { AdvanceStepDto } from './dto/advance-step.dto';
import { RedeemEntitlementDto } from './dto/redeem-entitlement.dto';
import { ScanStepDto } from './dto/scan-step.dto';
import {
  RecordCounterPaymentDto,
  SubmitFormDto,
  SubmitOrderDto,
  SkipStepDto,
} from './dto/step-input.dto';
import { CheckedBody } from '../common/checked-body';
import { mayWaivePayment } from '../visit/payment-gate';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';
import { BranchRecord } from '../membership/branch-scope.decorator';

@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('visit-steps')
@BranchRecord({ stepId: 'visitStep' })
export class VisitStepController {
  constructor(private readonly visitStepService: VisitStepService) {}

  private getActorId(req: any): string {
    return (
      req.user?.staffId ||
      req.user?.userId ||
      req.user?.id ||
      req.user?.sub ||
      'SYSTEM'
    );
  }

  @Get('by-visit/:visitId')
  async getVisitSteps(@Req() req: any, @Param('visitId') visitId: string) {
    await this.visitStepService.assertVisitInScope(
      req.user,
      req.user.tenantId,
      visitId,
    );
    return this.visitStepService.getVisitSteps(req.user.tenantId, visitId);
  }

  @Post('scan')
  async handleScan(@Req() req: any, @Body() dto: ScanStepDto) {
    await this.visitStepService.assertAccessTokenInScope(
      req.user,
      req.user.tenantId,
      dto.accessToken,
    );
    return this.visitStepService.handleScan(
      req.user.tenantId,
      dto.accessToken,
      this.getActorId(req),
      dto.targetStepId,
    );
  }

  @Post(':stepId/activate')
  async activateStep(@Req() req: any, @Param('stepId') stepId: string) {
    await this.visitStepService.assertStepInScope(
      req.user,
      req.user.tenantId,
      stepId,
    );
    return this.visitStepService.activateStep(
      req.user.tenantId,
      stepId,
      this.getActorId(req),
    );
  }

  @Post(':stepId/advance')
  @RequirePagePermission('flow:advance')
  async advanceStep(
    @Req() req: any,
    @Param('stepId') stepId: string,
    @Body() dto: AdvanceStepDto,
  ) {
    await this.visitStepService.assertStepInScope(
      req.user,
      req.user.tenantId,
      stepId,
    );
    return this.visitStepService.advanceStep(
      req.user.tenantId,
      stepId,
      this.getActorId(req),
      { ...dto, allowUnpaid: dto.allowUnpaid && mayWaivePayment(req.user) },
    );
  }

  @Post(':stepId/redeem')
  @RequirePagePermission('flow:redeem')
  async redeemCollection(
    @Req() req: any,
    @Param('stepId') stepId: string,
    @Body() dto: RedeemEntitlementDto,
  ) {
    await this.visitStepService.assertStepInScope(
      req.user,
      req.user.tenantId,
      stepId,
    );
    return this.visitStepService.redeemCollection(
      req.user.tenantId,
      stepId,
      this.getActorId(req),
      dto,
    );
  }

  @Post(':stepId/submit-form')
  async submitForm(
    @Req() req: any,
    @Param('stepId') stepId: string,
    @CheckedBody(SubmitFormDto) dto: SubmitFormDto,
  ) {
    await this.visitStepService.assertStepInScope(
      req.user,
      req.user.tenantId,
      stepId,
    );
    return this.visitStepService.submitForm(
      req.user.tenantId,
      stepId,
      this.getActorId(req),
      dto.formData,
    );
  }

  @Post(':stepId/submit-order')
  async submitOrder(
    @Req() req: any,
    @Param('stepId') stepId: string,
    @CheckedBody(SubmitOrderDto) dto: SubmitOrderDto,
  ) {
    await this.visitStepService.assertStepInScope(
      req.user,
      req.user.tenantId,
      stepId,
    );
    return this.visitStepService.submitOrder(
      req.user.tenantId,
      stepId,
      this.getActorId(req),
      dto.selectedItems,
    );
  }

  @Post(':stepId/skip')
  @RequirePagePermission('flow:skip')
  async skipStep(
    @Req() req: any,
    @Param('stepId') stepId: string,
    @CheckedBody(SkipStepDto) body: SkipStepDto,
  ) {
    await this.visitStepService.assertStepInScope(
      req.user,
      req.user.tenantId,
      stepId,
    );
    return this.visitStepService.skipStep(
      req.user.tenantId,
      stepId,
      this.getActorId(req),
      body.reason,
    );
  }

  @Post(':stepId/revert')
  @RequirePagePermission('flow:revert')
  async revertStep(@Req() req: any, @Param('stepId') stepId: string) {
    await this.visitStepService.assertStepInScope(
      req.user,
      req.user.tenantId,
      stepId,
    );
    return this.visitStepService.revertStep(
      req.user.tenantId,
      stepId,
      this.getActorId(req),
    );
  }

  /**
   * POST /visit-steps/visits/:visitId/record-payment
   * Staff records a counter payment for a visit with PENDING_COUNTER status.
   * This unblocks subsequent QR scans / step advancement.
   */
  @Post('visits/:visitId/record-payment')
  @RequirePagePermission('payments:record')
  async recordCounterPayment(
    @Req() req: any,
    @Param('visitId') visitId: string,
    @CheckedBody(RecordCounterPaymentDto) dto: RecordCounterPaymentDto,
  ) {
    await this.visitStepService.assertVisitInScope(
      req.user,
      req.user.tenantId,
      visitId,
    );
    return this.visitStepService.recordCounterPayment(
      req.user.tenantId,
      visitId,
      this.getActorId(req),
      dto,
    );
  }
}
