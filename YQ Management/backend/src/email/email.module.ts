import { Module, Global } from '@nestjs/common';
import { EmailService } from './email.service';
import { MultiTenantEmailService } from './multi-tenant-email.service';

@Global()
@Module({
  providers: [EmailService, MultiTenantEmailService],
  exports: [EmailService, MultiTenantEmailService],
})
export class EmailModule {}
