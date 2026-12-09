import { Module, Global, forwardRef } from '@nestjs/common';
import { TenantService } from './tenant.service';
import { TenantController } from './tenant.controller';
import { CustomDomainService } from './custom-domain.service';
import { ServiceModule } from '../service/service.module';
import { ServiceFlowModule } from '../service-flow/service-flow.module';

@Global()
@Module({
  imports: [
    forwardRef(() => ServiceModule),
    forwardRef(() => ServiceFlowModule),
  ],
  providers: [TenantService, CustomDomainService],
  controllers: [TenantController],
  exports: [TenantService, CustomDomainService],
})
export class TenantModule {}
