import { UpdateBillDto } from './dto/update-bill.dto';
import { mayWaivePayment } from '../visit/payment-gate';
import {
  Controller,
  Get,
  Post,
  Param,
  UseGuards,
  Req,
  Query,
  Body,
} from '@nestjs/common';
import { InvoiceService } from './invoice.service';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { WorkspaceGuard } from '../auth/workspace.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';
import type { AuthenticatedRequest } from '../auth/types/auth.types';

@Controller('invoice')
export class InvoiceController {
  constructor(private readonly invoiceService: InvoiceService) {}

  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @Get('visit/:visitId')
  async getVisitInvoice(
    @Req() req: AuthenticatedRequest,
    @Param('visitId') visitId: string,
  ) {
    await this.invoiceService.assertVisitInScope(
      req.user,
      req.user.tenantId,
      visitId,
    );
    // Attempt to generate/fetch the invoice for the visit
    return this.invoiceService.generateVisitInvoice(visitId, req.user.tenantId);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN)
  @Get()
  async listInvoices(
    @Req() req: AuthenticatedRequest,
    @Query('offset') offset?: string,
    @Query('limit') limit?: string,
  ) {
    const o = parseInt(offset || '0', 10);
    const l = parseInt(limit || '50', 10);
    return this.invoiceService.listInvoices(req.user.tenantId, o, l);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard, WorkspaceGuard)
  @Roles(Role.SUPER_ADMIN, Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @Post('visit/:visitId')
  async updateVisitInvoice(
    @Req() req: AuthenticatedRequest,
    @Param('visitId') visitId: string,
    @Body() body: UpdateBillDto,
  ) {
    await this.invoiceService.assertVisitInScope(
      req.user,
      req.user.tenantId,
      visitId,
    );
    return this.invoiceService.updateVisitInvoice(
      visitId,
      body.lineItems,
      req.user.tenantId,
      mayWaivePayment(req.user),
    );
  }
}
