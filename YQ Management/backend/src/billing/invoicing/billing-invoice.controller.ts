import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Role } from '@prisma/client';
import { Roles } from '../../auth/roles.decorator';
import { RolesGuard } from '../../auth/roles.guard';
import type { AuthenticatedRequest } from '../../auth/types/auth.types';
import { WorkspaceGuard } from '../../auth/workspace.guard';
import { BillingInvoiceService } from './billing-invoice.service';
import { BillingProfileDto } from './billing-profile.dto';

@Controller('billing')
@UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
@Roles(Role.OWNER, Role.ADMIN)
export class BillingInvoiceController {
  constructor(private readonly invoices: BillingInvoiceService) {}

  @Get('profile')
  async getProfile(@Req() req: AuthenticatedRequest) {
    return { profile: await this.invoices.getProfile(tenantOf(req)) };
  }

  @Put('profile')
  async saveProfile(
    @Req() req: AuthenticatedRequest,
    @Body() dto: BillingProfileDto,
  ) {
    return { profile: await this.invoices.saveProfile(tenantOf(req), dto) };
  }

  /** Invoice or receipt for one of the workspace's own payments. */
  @Get('transactions/:transactionId/invoice')
  async getInvoice(
    @Req() req: AuthenticatedRequest,
    @Param('transactionId') transactionId: string,
  ) {
    return this.invoices.getDocument(tenantOf(req), transactionId);
  }
}

function tenantOf(req: AuthenticatedRequest): string {
  if (!req.user.tenantId) throw new BadRequestException('No workspace');
  return req.user.tenantId;
}
