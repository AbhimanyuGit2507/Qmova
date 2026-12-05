import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { MembershipService } from './membership.service';
import { MembershipController } from './membership.controller';
import { BranchScopeService } from './branch-scope.service';
import { BranchScopeGuard } from './branch-scope.guard';

/** Global so any controller can use BranchScopeGuard / BranchScopeService without importing it. */
@Global()
@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [MembershipController],
  providers: [MembershipService, BranchScopeService, BranchScopeGuard],
  exports: [MembershipService, BranchScopeService, BranchScopeGuard],
})
export class MembershipModule {}
