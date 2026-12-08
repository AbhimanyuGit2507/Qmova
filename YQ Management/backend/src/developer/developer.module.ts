import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { SubscriptionModule } from '../subscription/subscription.module';
import { ApiKeyGuard } from './api-key.guard';
import { ApiKeyService } from './api-key.service';
import { DeveloperController } from './developer.controller';
import { PublicApiController } from './public-api.controller';

@Module({
  imports: [PrismaModule, SubscriptionModule],
  controllers: [DeveloperController, PublicApiController],
  providers: [ApiKeyService, ApiKeyGuard],
  exports: [ApiKeyService],
})
export class DeveloperModule {}
