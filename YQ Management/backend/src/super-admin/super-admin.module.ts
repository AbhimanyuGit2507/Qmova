import { Module } from '@nestjs/common';
import { SuperAdminController } from './super-admin.controller';
import { SuperAdminService } from './super-admin.service';
import { SuperAdminAnalyticsService } from './super-admin-analytics.service';
import { PaymentsModule } from '../payments/payments.module';
import { PrismaModule } from '../prisma/prisma.module';
import { WhatsappModule } from '../whatsapp/whatsapp.module';
import { EmailModule } from '../email/email.module';

@Module({
  imports: [PaymentsModule, PrismaModule, WhatsappModule, EmailModule],
  controllers: [SuperAdminController],
  providers: [SuperAdminService, SuperAdminAnalyticsService],
  exports: [SuperAdminService, SuperAdminAnalyticsService],
})
export class SuperAdminModule {}
