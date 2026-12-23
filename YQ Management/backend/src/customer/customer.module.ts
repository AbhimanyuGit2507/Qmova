import { Module } from '@nestjs/common';
import { CustomerService } from './customer.service';
import { CustomerController } from './customer.controller';
import { CustomerCrmService } from './customer-crm.service';
import { UploadModule } from '../upload/upload.module';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule, UploadModule],
  controllers: [CustomerController],
  providers: [CustomerService, CustomerCrmService],
  exports: [CustomerService, CustomerCrmService],
})
export class CustomerModule {}
