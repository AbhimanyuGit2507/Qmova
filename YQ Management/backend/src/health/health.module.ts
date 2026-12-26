import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { DiagnosticsController } from './diagnostics.controller';
import { HealthController } from './health.controller';
import {
  DiagnosticsTokenGuard,
  MetricsTokenGuard,
} from './metrics-token.guard';
import { OpsAlertsService } from './ops-alerts.service';
import { OPS_QUEUES, OpsMetricsService } from './ops-metrics.service';
import { PrismaModule } from '../prisma/prisma.module';
import { TenantModule } from '../tenant/tenant.module';

@Module({
  imports: [
    PrismaModule,
    TenantModule,
    BullModule.registerQueue(...OPS_QUEUES.map((name) => ({ name }))),
  ],
  controllers: [HealthController, DiagnosticsController],
  providers: [
    OpsMetricsService,
    OpsAlertsService,
    MetricsTokenGuard,
    DiagnosticsTokenGuard,
  ],
})
export class HealthModule {}
