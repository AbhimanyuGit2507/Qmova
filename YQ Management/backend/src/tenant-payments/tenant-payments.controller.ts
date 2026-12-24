import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  UseGuards,
  Param,
  Query,
  Headers,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { TenantPaymentsService } from './tenant-payments.service';
import {
  CompletePublicPaymentDto,
  PaystackVerifyDto,
} from './dto/public-payment.dto';
import { RefundPaymentDto } from './dto/refund.dto';
import { Role } from '@prisma/client';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePagePermission } from '../auth/permissions.decorator';

/** STAFF can read the ledger only with a page grant (mirrors frontend AdminLayout hasPageAccess('payments')). */
const LEDGER_PAGES = ['payments', 'people', 'customers'];

@Controller('tenant-payments')
export class TenantPaymentsController {
  constructor(private readonly tenantPaymentsService: TenantPaymentsService) {}

  private needsAccount(dto: { accountNumber?: string; bankCode?: string }) {
    if (!dto.accountNumber?.trim() || !dto.bankCode?.trim()) {
      throw new BadRequestException(
        'Choose a bank and enter the account number.',
      );
    }
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @RequirePagePermission('payments:record')
  @Get('records')
  listPayments(
    @Req() req: any,
    @Query('locationId') locationId?: string,
    @Query('serviceId') serviceId?: string,
    @Query('status') status?: string,
    @Query('method') method?: string,
    @Query('timeframe') timeframe?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('search') search?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    if (
      req.user.role === Role.STAFF &&
      !LEDGER_PAGES.some((p) => req.user.allowedPages?.includes(p))
    ) {
      throw new ForbiddenException(
        'You do not have access to payment records.',
      );
    }
    return this.tenantPaymentsService.listPayments(req.user.tenantId, {
      locationId,
      serviceId,
      status,
      method,
      timeframe,
      startDate,
      endDate,
      search,
      limit: limit ? parseInt(limit, 10) : undefined,
      offset: offset ? parseInt(offset, 10) : undefined,
    });
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @Post('connect')
  createConnectAccount(@Req() req: any) {
    return this.tenantPaymentsService.createConnectAccount(req.user.tenantId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @Get('status')
  getAccountStatus(@Req() req: any) {
    return this.tenantPaymentsService.getAccountStatus(req.user.tenantId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @Post('reset')
  resetConnectAccount(@Req() req: any) {
    return this.tenantPaymentsService.resetConnectAccount(req.user.tenantId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @Post('toggle-enabled')
  toggleOnlinePayments(@Req() req: any, @Body() body: { enabled: boolean }) {
    return this.tenantPaymentsService.toggleOnlinePayments(
      req.user.tenantId,
      body.enabled,
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @Post('select-provider')
  setActiveProvider(
    @Req() req: any,
    @Body() body: { provider: 'stripe' | 'paystack' },
  ) {
    return this.tenantPaymentsService.setActiveProvider(
      req.user.tenantId,
      body.provider,
    );
  }

  // ── Paystack Direct Bank Payout Endpoints ─────────────────────────────────

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @Get('banks')
  listSouthAfricanBanks() {
    return this.tenantPaymentsService.listSouthAfricanBanks();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @Post('paystack/verify-bank')
  verifyBankAccount(@Body() dto: { accountNumber: string; bankCode: string }) {
    this.needsAccount(dto);
    return this.tenantPaymentsService.verifyBankAccount(dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @Post('paystack/connect')
  connectPaystackBank(
    @Req() req: any,
    @Body()
    dto: {
      bankCode: string;
      bankName: string;
      accountNumber: string;
      accountName: string;
    },
  ) {
    this.needsAccount(dto);
    return this.tenantPaymentsService.connectPaystackBank(
      req.user.tenantId,
      dto,
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN)
  @Post('paystack/reset')
  resetPaystackAccount(@Req() req: any) {
    return this.tenantPaymentsService.resetPaystackAccount(req.user.tenantId);
  }

  @Post('public/paystack/verify')
  verifyPublicPaystackPayment(@Body() body: PaystackVerifyDto) {
    return this.tenantPaymentsService.verifyPublicPaystackPayment(
      body.reference,
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @Post('intent')
  createPaymentIntent(
    @Req() req: any,
    @Body()
    dto: {
      amount: number;
      visitId?: string;
      visitStepId?: string;
      appointmentId?: string;
      description?: string;
      customerEmail?: string;
      customerName?: string;
      customerPhone?: string;
      returnOrigin?: string;
    },
  ) {
    return this.tenantPaymentsService.createPaymentIntent(
      req.user.tenantId,
      dto.amount,
      {
        visitId: dto.visitId,
        visitStepId: dto.visitStepId,
        appointmentId: dto.appointmentId,
        description: dto.description,
        customerEmail: dto.customerEmail,
        customerName: dto.customerName,
        customerPhone: dto.customerPhone,
        returnOrigin: dto.returnOrigin,
      },
    );
  }

  /** A page where the customer pays what they still owe, to show as a QR. */
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @Post('pay-link')
  createPayLink(
    @Req() req: any,
    @Body() dto: { visitId: string; visitStepId?: string },
  ) {
    return this.tenantPaymentsService.payLink(
      req.user,
      dto.visitId,
      dto.visitStepId,
    );
  }

  @Post('public/intent')
  createPublicPaymentIntent(
    @Body()
    dto: {
      tenantId: string;
      amount: number;
      visitId?: string;
      visitStepId?: string;
      appointmentId?: string;
      description?: string;
      customerEmail?: string;
      customerName?: string;
      customerPhone?: string;
      returnOrigin?: string;
    },
  ) {
    // For public bookings, they pass the tenantId in the body
    return this.tenantPaymentsService.createPaymentIntent(
      dto.tenantId,
      dto.amount,
      {
        visitId: dto.visitId,
        visitStepId: dto.visitStepId,
        appointmentId: dto.appointmentId,
        description: dto.description,
        customerEmail: dto.customerEmail,
        customerName: dto.customerName,
        customerPhone: dto.customerPhone,
        returnOrigin: dto.returnOrigin,
      },
    );
  }

  @Get('public/payment/:id')
  getPayment(@Param('id') id: string) {
    return this.tenantPaymentsService.getPublicPayment(id);
  }

  /**
   * PUBLIC: customers may only complete a payment the provider (Stripe /
   * Paystack) has confirmed. Client-supplied method/staffId are ignored.
   */
  @Post('public/payment/:id/complete')
  completePaymentPublic(
    @Param('id') id: string,
    @Body() body: CompletePublicPaymentDto,
  ) {
    return this.tenantPaymentsService.completePaymentPublic(id, {
      settledByPaymentId: body?.settledByPaymentId,
    });
  }

  /** STAFF: record a manual/counter payment for the caller's own tenant. */
  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @RequirePagePermission('payments:record')
  @Post('payment/:id/complete')
  completePaymentAsStaff(
    @Req() req: any,
    @Param('id') id: string,
    @Body()
    body: {
      method?: string;
      proofUrl?: string;
      description?: string;
      sendWhatsAppReceipt?: boolean;
    },
  ) {
    return this.tenantPaymentsService.completePaymentAsStaff(
      req.user.tenantId,
      req.user.userId || req.user.id,
      id,
      body?.method,
      {
        proofUrl: body?.proofUrl,
        description: body?.description,
        sendWhatsAppReceipt: body?.sendWhatsAppReceipt,
      },
    );
  }

  @Post('webhook')
  async handleStripeWebhook(
    @Headers('stripe-signature') signature: string,
    @Req() req: any,
  ) {
    const rawBody =
      req.rawBody ||
      (Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(req.body ? JSON.stringify(req.body) : ''));
    return this.tenantPaymentsService.handleStripeWebhook(signature, rawBody);
  }

  @Post('stripe-webhook')
  async handleStripeWebhookAlias(
    @Headers('stripe-signature') signature: string,
    @Req() req: any,
  ) {
    const rawBody =
      req.rawBody ||
      (Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(req.body ? JSON.stringify(req.body) : ''));
    return this.tenantPaymentsService.handleStripeWebhook(signature, rawBody);
  }

  @Post('webhook/stripe')
  async handleStripeWebhookExplicit(
    @Headers('stripe-signature') signature: string,
    @Req() req: any,
  ) {
    const rawBody =
      req.rawBody ||
      (Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(req.body ? JSON.stringify(req.body) : ''));
    return this.tenantPaymentsService.handleStripeWebhook(signature, rawBody);
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER, Role.STAFF)
  @RequirePagePermission('payments:record')
  @Post('manual')
  recordManualPayment(
    @Req() req: any,
    @Body()
    body: {
      visitId: string;
      amount: number;
      method: string;
      description?: string;
      source?: 'CHECKIN' | 'CHECKOUT';
      proofUrl?: string;
      sendWhatsAppReceipt?: boolean;
    },
  ) {
    return this.tenantPaymentsService.recordManualPayment(
      req.user.tenantId,
      body.visitId,
      body.amount,
      body.method,
      body.description,
      {
        source: body.source,
        staffId: req.user.userId,
        proofUrl: body.proofUrl,
        sendWhatsAppReceipt: body.sendWhatsAppReceipt,
      },
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard, PermissionsGuard)
  @Roles(Role.OWNER, Role.ADMIN, Role.MANAGER)
  @RequirePagePermission('payments:record')
  @Post(':id/refund')
  refundPayment(
    @Req() req: any,
    @Param('id') id: string,
    @Body() body: RefundPaymentDto,
  ) {
    return this.tenantPaymentsService.refundPayment(
      req.user.tenantId,
      id,
      body,
      req.user.id ?? req.user.userId,
    );
  }
}
