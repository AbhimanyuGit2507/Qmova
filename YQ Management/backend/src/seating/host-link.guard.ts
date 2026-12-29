import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { isOpenByDate } from './seating.limits';
import type { Who } from './seating.service';

export const HOST_KEY_HEADER = 'x-host-key';

export interface HostRequest extends Request {
  /** Which list the link opens, and nothing else. */
  eventHost: { planId: string; who: Who };
}

/**
 * The couple's own link to their guest list. The secret comes in a header, and
 * opens this one list: which one is taken from the link, never from the address.
 */
@Injectable()
export class HostLinkGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<HostRequest>();
    const key = req.headers[HOST_KEY_HEADER];
    const plan =
      typeof key === 'string' && key.length >= 20 && key.length <= 64
        ? await this.prisma.seatingPlan.findUnique({
            where: { hostToken: key },
            select: { id: true, tenantId: true, eventDate: true },
          })
        : null;
    if (!plan || !isOpenByDate(plan.eventDate))
      throw new ForbiddenException(
        'This link does not work any more. Ask the people who sent it for a new one.',
      );
    req.eventHost = {
      planId: plan.id,
      // Every branch of this business, but only ever used with the list above.
      who: { tenantId: plan.tenantId, role: 'OWNER' },
    };
    return true;
  }
}
