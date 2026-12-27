import { Module, Global, forwardRef } from '@nestjs/common';
import { TenantService } from './tenant.service';
import { SetupStatusService } from './setup-status.service';
import { TenantController } from './tenant.controller';
import { CustomDomainService } from './custom-domain.service';
import { OwnDomainCron } from './own-domain.cron';
import { ServiceModule } from '../service/service.module';
import { ServiceFlowModule } from '../service-flow/service-flow.module';

@Global()
@Module({
  imports: [
    forwardRef(() => ServiceModule),
    forwardRef(() => ServiceFlowModule),
  ],
  providers: [
    TenantService,
    SetupStatusService,
    CustomDomainService,
    OwnDomainCron,
  ],
  controllers: [TenantController],
  exports: [TenantService, CustomDomainService],
})
export class TenantModule {}
