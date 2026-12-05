import { Module } from '@nestjs/common';
import { CustomerService } from './customer.service';
import { CustomerController } from './customer.controller';
import { CustomerCrmService } from './customer-crm.service';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [AuditModule],
  controllers: [CustomerController],
  providers: [CustomerService, CustomerCrmService],
  exports: [CustomerService, CustomerCrmService],
})
export class CustomerModule {}
