import {
  Controller,
  Post,
  Body,
  Headers,
  UseGuards,
  Request,
  Get,
  Req,
} from '@nestjs/common';
import { GeneratePaymentLinkDto } from './dto/payment.dto';
import { PaystackVerifyDto } from '../tenant-payments/dto/public-payment.dto';
import { PaymentsService } from './payments.service';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { Role } from '@prisma/client';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('detect-geo')
  detectGeo(@Req() req: any) {
    return this.paymentsService.detectGeo(req);
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Post('generate-link')
  async generatePaymentLink(
    @Req() req: any,
    @Body() body: GeneratePaymentLinkDto,
  ) {
    const tenantId = req.user.tenantId;
    return this.paymentsService.generatePaymentLink(
      tenantId,
      body.planId,
      body.billingInterval ?? 'monthly',
      body.provider,
      body.countryCode,
      body.currency,
      body.mode,
    );
  }

  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Post('cancel')
  async cancelPayment(
    @Req() req: any,
    @Body() body: { transactionRef?: string; transactionId?: string },
  ) {
    const tenantId = req.user.tenantId;
    return this.paymentsService.cancelTransaction(
      tenantId,
      body?.transactionRef,
      body?.transactionId,
    );
  }

  /** Asks Paystack about a plan payment when the owner comes back from it. */
  @UseGuards(AuthGuard('jwt'), RolesGuard)
  @Roles(Role.OWNER, Role.SUPER_ADMIN, Role.ADMIN)
  @Post('paystack/confirm')
  confirmPaystackPayment(@Req() req: any, @Body() body: PaystackVerifyDto) {
    return this.paymentsService.confirmPaystackPayment(
      req.user.tenantId,
      body.reference,
    );
  }

  @Post('webhook')
  async handleWebhook(
    @Body() body: any,
    @Headers() headers: any,
    @Req() req: any,
  ) {
    return this.paymentsService.handleWebhook(body, headers);
  }

  @Post('razorpay/webhook')
  async handleRazorpayWebhook(
    @Body() body: any,
    @Headers('x-razorpay-signature') signature: string,
    @Headers('x-razorpay-event-id') eventId: string,
    @Req() req: any,
  ) {
    const rawBody = req.rawBody || JSON.stringify(body);
    return this.paymentsService.handleRazorpayWebhook(
      rawBody,
      signature,
      eventId,
    );
  }

  @Post('stripe/webhook')
  async handleStripeWebhook(
    @Body() body: any,
    @Headers('stripe-signature') signature: string,
    @Req() req: any,
  ) {
    const rawBody = req.rawBody || JSON.stringify(body);
    return this.paymentsService.handleStripeWebhook(rawBody, signature);
  }
}
