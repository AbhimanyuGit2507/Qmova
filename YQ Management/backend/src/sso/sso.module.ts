import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { AuditModule } from '../audit/audit.module';
import { SubscriptionModule } from '../subscription/subscription.module';
import { SsoService } from './sso.service';
import { SsoAdminController } from './sso-admin.controller';
import { SsoAuthController } from './sso-auth.controller';
import { SsoStateStore } from './sso-state.store';
import { OidcClient } from './oidc.client';
import { SamlClient } from './saml.client';

/** Per-tenant enterprise SSO (OIDC + SAML). Nothing else imports this module. */
@Module({
  imports: [AuthModule, UsersModule, AuditModule, SubscriptionModule],
  controllers: [SsoAdminController, SsoAuthController],
  providers: [SsoService, SsoStateStore, OidcClient, SamlClient],
})
export class SsoModule {}
