import { Module, forwardRef } from '@nestjs/common';
import { TenantPaymentsController } from './tenant-payments.controller';
import { TenantPaymentsService } from './tenant-payments.service';
import { PaystackService } from './paystack.service';
import { TakeRateService } from './take-rate.service';
import { TakeRateController } from './take-rate.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { VisitStepModule } from '../visit-step/visit-step.module';
import { InvoiceModule } from '../invoice/invoice.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { QueueModule } from '../queue/queue.module';

@Module({
  imports: [
    PrismaModule,
    VisitStepModule,
    InvoiceModule,
    forwardRef(() => WhatsappModule),
    forwardRef(() => QueueModule),
  ],
  controllers: [TenantPaymentsController, TakeRateController],
  providers: [TenantPaymentsService, PaystackService, TakeRateService],
  exports: [TenantPaymentsService, PaystackService, TakeRateService],
})
export class TenantPaymentsModule {}
