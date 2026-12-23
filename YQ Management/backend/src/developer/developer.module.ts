import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { SubscriptionModule } from '../subscription/subscription.module';
import { ApiKeyGuard } from './api-key.guard';
import { ApiKeyService } from './api-key.service';
import { ApiPlanGuard } from './api-plan.guard';
import { ApiRateLimitGuard } from './api-rate-limit.guard';
import { DeveloperController } from './developer.controller';
import { PublicApiController } from './public-api.controller';
import { PublicApiService } from './public-api.service';
import { VisitModule } from '../visit/visit.module';

@Module({
  imports: [PrismaModule, SubscriptionModule, VisitModule],
  controllers: [DeveloperController, PublicApiController],
  providers: [
    ApiKeyService,
    ApiKeyGuard,
    ApiPlanGuard,
    ApiRateLimitGuard,
    PublicApiService,
  ],
  exports: [ApiKeyService],
})
export class DeveloperModule {}
