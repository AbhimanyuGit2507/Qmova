import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { CancellationFeeType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { FeePolicy } from './fee-calculator';

export interface PolicyInput {
  freeCancelWindowHours?: number;
  lateCancelFeeType?: CancellationFeeType;
  lateCancelFeeValue?: number;
  noShowFeeType?: CancellationFeeType;
  noShowFeeValue?: number;
  depositPercent?: number;
  isActive?: boolean;
}

const policySelect = {
  id: true,
  serviceId: true,
  freeCancelWindowHours: true,
  lateCancelFeeType: true,
  lateCancelFeeValue: true,
  noShowFeeType: true,
  noShowFeeValue: true,
  depositPercent: true,
  isActive: true,
  updatedAt: true,
} satisfies Prisma.CancellationPolicySelect;

export type PolicyView = Prisma.CancellationPolicyGetPayload<{
  select: typeof policySelect;
}>;

export const MAX_FREE_CANCEL_WINDOW_HOURS = 24 * 30;
export const MAX_FIXED_FEE = 100_000_000;

function assertFee(
  label: string,
  type: CancellationFeeType | undefined,
  value: number | undefined,
) {
  if (value === undefined) return;
  if (!Number.isInteger(value) || value < 0) {
    throw new BadRequestException(
      `${label} must be a non-negative whole number`,
    );
  }
  if (type === 'PERCENT' && value > 100) {
    throw new BadRequestException(`${label} cannot be more than 100 percent`);
  }
  if (type === 'FIXED' && value > MAX_FIXED_FEE) {
    throw new BadRequestException(`${label} is too large`);
  }
}

/** Throws BadRequestException for out-of-range values. */
export function assertPolicyInput(input: PolicyInput): void {
  const w = input.freeCancelWindowHours;
  if (
    w !== undefined &&
    (!Number.isInteger(w) || w < 0 || w > MAX_FREE_CANCEL_WINDOW_HOURS)
  ) {
    throw new BadRequestException(
      `freeCancelWindowHours must be a whole number from 0 to ${MAX_FREE_CANCEL_WINDOW_HOURS}`,
    );
  }
  assertFee(
    'lateCancelFeeValue',
    input.lateCancelFeeType,
    input.lateCancelFeeValue,
  );
  assertFee('noShowFeeValue', input.noShowFeeType, input.noShowFeeValue);
  const d = input.depositPercent;
  if (d !== undefined && (!Number.isInteger(d) || d < 0 || d > 100)) {
    throw new BadRequestException(
      'depositPercent must be a whole number from 0 to 100',
    );
  }
}

@Injectable()
export class CancellationPolicyService {
  constructor(private readonly prisma: PrismaService) {}

  /** The business default and every per-service override. */
  async list(tenantId: string) {
    const rows = await this.prisma.cancellationPolicy.findMany({
      where: { tenantId },
      select: policySelect,
      orderBy: { createdAt: 'asc' },
    });
    return {
      default: rows.find((r) => r.serviceId === null) ?? null,
      overrides: rows.filter((r) => r.serviceId !== null),
    };
  }

  /**
   * The policy that applies to a service. A per-service row wins over the
   * business default, even when it is switched off (that is how one service
   * is made fee-free). Returns null when no fees apply.
   */
  async resolve(
    tenantId: string,
    serviceId: string,
  ): Promise<PolicyView | null> {
    const override = await this.prisma.cancellationPolicy.findFirst({
      where: { tenantId, serviceId },
      select: policySelect,
    });
    if (override) return override.isActive ? override : null;
    const fallback = await this.prisma.cancellationPolicy.findFirst({
      where: { tenantId, serviceId: null },
      select: policySelect,
    });
    return fallback?.isActive ? fallback : null;
  }

  /** Maps a stored policy to the pure calculator's input. */
  static toFeePolicy(p: PolicyView): FeePolicy {
    return {
      freeCancelWindowHours: p.freeCancelWindowHours,
      lateCancelFeeType: p.lateCancelFeeType,
      lateCancelFeeValue: p.lateCancelFeeValue,
      noShowFeeType: p.noShowFeeType,
      noShowFeeValue: p.noShowFeeValue,
      depositPercent: p.depositPercent,
    };
  }

  /** Creates or updates the default (serviceId null) or one service's override. */
  async upsert(
    tenantId: string,
    serviceId: string | null,
    input: PolicyInput,
  ): Promise<PolicyView> {
    assertPolicyInput(input);
    if (serviceId) {
      const service = await this.prisma.service.findFirst({
        where: { id: serviceId, tenantId },
        select: { id: true },
      });
      if (!service) throw new BadRequestException('Service not found');
    }

    const existing = await this.prisma.cancellationPolicy.findFirst({
      where: { tenantId, serviceId },
      select: policySelect,
    });

    // Validate the final values, so a type change cannot leave a fixed-fee
    // amount sitting in a percent field.
    assertPolicyInput({
      lateCancelFeeType: 'PERCENT',
      noShowFeeType: 'PERCENT',
      ...existing,
      ...input,
    });

    if (existing) {
      return this.prisma.cancellationPolicy.update({
        where: { id: existing.id },
        data: { ...input },
        select: policySelect,
      });
    }
    try {
      return await this.prisma.cancellationPolicy.create({
        data: { ...input, tenantId, serviceId },
        select: policySelect,
      });
    } catch (e) {
      if ((e as { code?: string })?.code !== 'P2002') throw e;
      // Created by a concurrent request: update that row instead.
      const row = await this.prisma.cancellationPolicy.findFirstOrThrow({
        where: { tenantId, serviceId },
        select: { id: true },
      });
      return this.prisma.cancellationPolicy.update({
        where: { id: row.id },
        data: { ...input },
        select: policySelect,
      });
    }
  }

  /** Removes one service's override so it follows the default again. */
  async removeOverride(tenantId: string, serviceId: string): Promise<void> {
    const { count } = await this.prisma.cancellationPolicy.deleteMany({
      where: { tenantId, serviceId },
    });
    if (count === 0)
      throw new NotFoundException('No override for this service');
  }
}
