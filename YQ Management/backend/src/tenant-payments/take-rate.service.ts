import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  computePlatformFee,
  TakeRateConfig,
  TakeRateResult,
  validateTakeRateConfig,
} from './take-rate';

export interface TakeRateView extends TakeRateConfig {
  tenantId: string;
  /** False when no take-rate is set for the tenant (legacy fee applies). */
  configured: boolean;
}

@Injectable()
export class TakeRateService {
  constructor(private readonly prisma: PrismaService) {}

  async get(tenantId: string): Promise<TakeRateView> {
    const row = await this.prisma.tenantTakeRate.findUnique({
      where: { tenantId },
    });
    return {
      tenantId,
      configured: !!row,
      bps: row?.bps ?? 0,
      fixedMinor: row?.fixedMinor ?? 0,
      capMinor: row?.capMinor ?? null,
    };
  }

  async set(
    tenantId: string,
    config: TakeRateConfig,
    actorId: string | null,
  ): Promise<TakeRateView> {
    try {
      validateTakeRateConfig(config);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { id: true },
    });
    if (!tenant) throw new BadRequestException('Tenant not found');
    const data = {
      bps: config.bps,
      fixedMinor: config.fixedMinor,
      capMinor: config.capMinor ?? null,
      updatedBy: actorId,
    };
    await this.prisma.tenantTakeRate.upsert({
      where: { tenantId },
      update: data,
      create: { tenantId, ...data },
    });
    return this.get(tenantId);
  }

  /**
   * Fee for an online payment. Uses the tenant's take-rate when set, otherwise
   * the legacy per-account percent + fixed so existing tenants are unchanged.
   */
  async feeFor(
    tenantId: string,
    amountMinor: number,
    legacy: { percent: number; fixed: number },
  ): Promise<TakeRateResult> {
    const row = await this.prisma.tenantTakeRate.findUnique({
      where: { tenantId },
    });
    if (row) {
      return computePlatformFee(amountMinor, {
        bps: row.bps,
        fixedMinor: row.fixedMinor,
        capMinor: row.capMinor,
      });
    }
    const fee = Math.min(
      amountMinor,
      Math.round(amountMinor * (legacy.percent / 100) + legacy.fixed),
    );
    return { fee, net: amountMinor - fee };
  }
}
