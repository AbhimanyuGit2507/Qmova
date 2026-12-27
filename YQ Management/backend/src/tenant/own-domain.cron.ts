import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SingleInstance } from '../common/cron/single-instance.decorator';
import { MultiTenantEmailService } from '../email/multi-tenant-email.service';
import { PrismaService } from '../prisma/prisma.service';
import { CustomDomainService } from './custom-domain.service';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
/** Each look can take some seconds, and the next round is minutes away. */
const PER_ROUND = 20;
const AT_ONCE = 5;

/**
 * Whether it is time to look again: often just after someone added it, when
 * they are waiting; seldom later; never again when nobody finished it.
 */
export function isDue(
  waiting: boolean,
  addedAt: Date | null,
  checkedAt: Date | null,
  now = Date.now(),
): boolean {
  if (!checkedAt) return true;
  const last = now - checkedAt.getTime();
  if (!waiting) return last >= 30 * MINUTE;
  const age = now - (addedAt?.getTime() ?? 0);
  if (age > 14 * DAY) return false;
  return last >= (age < 2 * 60 * MINUTE ? 2 : 30) * MINUTE;
}

/** Looks after web addresses and sending domains that businesses own. */
@Injectable()
export class OwnDomainCron {
  private readonly logger = new Logger(OwnDomainCron.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly domains: CustomDomainService,
    private readonly emails: MultiTenantEmailService,
  ) {}

  private async each(ids: string[], check: (id: string) => Promise<void>) {
    const todo = ids.slice(0, PER_ROUND);
    for (let i = 0; i < todo.length; i += AT_ONCE) {
      await Promise.all(
        todo.slice(i, i + AT_ONCE).map((id) =>
          check(id).catch((err: Error) => {
            this.logger.error(`Domain check for ${id} failed: ${err.message}`);
          }),
        ),
      );
    }
  }

  @Cron('20 */2 * * * *')
  @SingleInstance('tenant.ownWebAddress', 110)
  async webAddresses() {
    const rows = await this.prisma.tenant.findMany({
      where: { customPortalDomain: { not: null } },
      select: {
        id: true,
        customPortalDomainStatus: true,
        customPortalDomainLastCheckedAt: true,
        customPortalDomainMeta: true,
      },
      orderBy: {
        customPortalDomainLastCheckedAt: { sort: 'asc', nulls: 'first' },
      },
    });
    const due = rows.filter((t) => {
      const { addedAt } = (t.customPortalDomainMeta ?? {}) as {
        addedAt?: string;
      };
      return isDue(
        t.customPortalDomainStatus === 'PENDING_DNS',
        addedAt ? new Date(addedAt) : null,
        t.customPortalDomainLastCheckedAt,
      );
    });
    await this.each(
      due.map((t) => t.id),
      async (id) => {
        const { from, to } = await this.domains.checkDomain(id);
        if (from === to) return;
        this.logger.log(`Web address of ${id}: ${from} to ${to}`);
        await this.domains.tellOwners(id, to);
      },
    );
  }

  @Cron('50 */2 * * * *')
  @SingleInstance('tenant.ownSendingDomain', 110)
  async sendingDomains() {
    const rows = await this.prisma.tenantEmailSettings.findMany({
      where: { customDomain: { not: null } },
      select: {
        tenantId: true,
        sesVerificationStatus: true,
        domainAddedAt: true,
        domainCheckedAt: true,
      },
      orderBy: { domainCheckedAt: { sort: 'asc', nulls: 'first' } },
    });
    const due = rows.filter((s) =>
      isDue(
        s.sesVerificationStatus !== 'SUCCESS',
        s.domainAddedAt,
        s.domainCheckedAt,
      ),
    );
    await this.each(
      due.map((s) => s.tenantId),
      (id) => this.emails.recheckDomain(id),
    );
  }
}
