import { Module, Global } from '@nestjs/common';
import { EmailService } from './email.service';
import { MultiTenantEmailService } from './multi-tenant-email.service';
import { EmailTemplateEngineService } from './templates/email-template-engine.service';

@Global()
@Module({
  providers: [
    EmailService,
    MultiTenantEmailService,
    EmailTemplateEngineService,
  ],
  exports: [EmailService, MultiTenantEmailService, EmailTemplateEngineService],
})
export class EmailModule {}
