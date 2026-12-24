import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Optional,
} from '@nestjs/common';
import { SubscriptionService } from '../subscription/subscription.service';
import { UsageService } from '../usage/usage.service';

/** The plan must include API access; counts the call. Runs after ApiKeyGuard. */
@Injectable()
export class ApiPlanGuard implements CanActivate {
  constructor(
    private readonly subscriptions: SubscriptionService,
    @Optional() private readonly usage?: UsageService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const { user } = context
      .switchToHttp()
      .getRequest<{ user: { tenantId: string } }>();
    await this.subscriptions.requireFeature(
      user.tenantId,
      'apiAccess',
      'Developer API Access',
    );
    void this.usage?.recordUsage(user.tenantId, { apiCalls: 1 });
    return true;
  }
}
