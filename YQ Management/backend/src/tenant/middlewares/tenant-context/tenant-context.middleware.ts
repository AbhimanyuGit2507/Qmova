import {
  Injectable,
  NestMiddleware,
  BadRequestException,
} from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { TenantService } from '../../tenant.service';

export interface RequestWithTenant extends Request {
  tenant: any;
}

@Injectable()
export class TenantContextMiddleware implements NestMiddleware {
  constructor(private readonly tenantService: TenantService) {}

  async use(req: RequestWithTenant, res: Response, next: NextFunction) {
    const host = req.headers.host;
    if (!host) {
      throw new BadRequestException('Host header is missing');
    }

    const manualSubdomain = req.headers['x-tenant-subdomain'] as string;
    let subdomain = manualSubdomain;

    if (!subdomain) {
      const forwardedHost =
        (req.headers['x-forwarded-host'] as string) || host;
      const cleanHost = forwardedHost.split(':')[0].toLowerCase();
      if (
        cleanHost &&
        !cleanHost.includes('localhost') &&
        !cleanHost.includes('127.0.0.1')
      ) {
        try {
          const byCustomHost =
            await this.tenantService.getTenantByPortalHost(cleanHost);
          if (byCustomHost) {
            req.tenant = byCustomHost;
            return next();
          }
        } catch {
          // Not a custom portal host; proceed to subdomain check
        }
      }

      if (!host.includes('localhost') && !host.includes('127.0.0.1')) {
        const parts = cleanHost.split('.');
        if (parts.length > 1) {
          const potentialSubdomain = parts[0];
          // Reserved subdomains that are not tenants
          const reservedSubdomains = ['api', 'app', 'www', 'qmova'];
          if (!reservedSubdomains.includes(potentialSubdomain.toLowerCase())) {
            subdomain = potentialSubdomain;
          }
        }
      }
    }

    if (!subdomain) {
      return next(); // Don't block requests without subdomain, as admin routes use JWT
    }

    try {
      const tenant = await this.tenantService.getTenantBySubdomain(subdomain);
      req.tenant = tenant;
      next();
    } catch (err) {
      next(err);
    }
  }
}
