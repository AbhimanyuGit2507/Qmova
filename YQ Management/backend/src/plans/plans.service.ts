import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePlanDto } from './dto/plan.dto';
import { UpdatePlanDto } from './dto/plan.dto';
import { Plan } from '@prisma/client';
import { PriceBookEntry, resolvePlanPrice } from './plan-prices';
import {
  DEFAULT_PLAN_CATALOG,
  DEFAULT_REGIONAL_PRICES,
  mapCountryToRegionalCurrency,
  parseSignupPlan,
} from '@yq/shared';

@Injectable()
export class PlansService {
  private readonly logger = new Logger(PlansService.name);

  constructor(private readonly prisma: PrismaService) {}

  async listPlans(
    statusFilter?: string,
    offset = 0,
    limit = 50,
  ): Promise<Plan[]> {
    const where: Record<string, unknown> = {};
    if (statusFilter) {
      where.active = statusFilter === 'ACTIVE';
    }
    let plans = await this.prisma.plan.findMany({
      where,
      skip: offset,
      take: limit,
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      include: { prices: { orderBy: { currency: 'asc' } } },
    });

    if (!plans || plans.length === 0) {
      this.logger.log(
        'No plans found in database. Seeding default SaaS pricing plans...',
      );
      try {
        for (const plan of DEFAULT_PLAN_CATALOG) {
          const created = await this.createPlan({
            ...plan,
            billingInterval: 'monthly' as any,
            status: 'ACTIVE',
          });
          const tier = parseSignupPlan(plan.type);
          const regional = tier ? DEFAULT_REGIONAL_PRICES[tier] : [];
          if (regional.length > 0) {
            await this.prisma.planPrice.createMany({
              data: regional.map((r) => ({ planId: created.id, ...r })),
              skipDuplicates: true,
            });
          }
        }
        plans = await this.prisma.plan.findMany({
          where,
          skip: offset,
          take: limit,
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
          include: { prices: { orderBy: { currency: 'asc' } } },
        });
      } catch (error) {
        this.logger.error(
          'Failed to auto-seed default SaaS plans',
          error as Error,
        );
      }
    }

    return plans;
  }

  /**
   * Active plans priced for one currency or ISO country code.
   * Plans with no price-book row for it keep their own price and currency.
   */
  async listForCurrency(currency?: string, country?: string) {
    const resolvedCurrency =
      currency?.trim().toUpperCase() ||
      (country ? mapCountryToRegionalCurrency(country) : undefined);
    const plans = await this.listPlans('ACTIVE', 0, 50);
    const rows = await this.prisma.planPrice.findMany({
      where: { planId: { in: plans.map((p) => p.id) } },
    });
    const bookFor = (planId: string): PriceBookEntry[] =>
      rows
        .filter((r) => r.planId === planId)
        .map((r) => ({
          currency: r.currency,
          monthlyPrice: r.monthlyPrice,
          annualPrice: r.annualPrice,
        }));
    return plans.map((plan) => {
      const book = bookFor(plan.id);
      return {
        ...plan,
        ...resolvePlanPrice(plan, book, resolvedCurrency),
        availableCurrencies: [
          ...new Set([plan.currency, ...book.map((b) => b.currency)]),
        ],
      };
    });
  }

  async getPlan(id: string): Promise<Plan> {
    const plan = await this.prisma.plan.findUnique({ where: { id } });
    if (!plan) {
      throw new NotFoundException(`Plan with id ${id} not found`);
    }
    return plan;
  }

  async createPlan(dto: CreatePlanDto): Promise<Plan> {
    const plan = await this.prisma.plan.create({
      data: {
        name: dto.name,
        description: dto.description,
        type: dto.type || 'standard',
        active: (dto.status || 'ACTIVE') === 'ACTIVE',
        billingInterval: dto.billingInterval || 'monthly',
        price: dto.price ?? 0,
        annualPrice: dto.annualPrice ?? 0,
        currency: dto.currency || 'ZAR',
        trialDays: dto.trialDays ?? 0,
        features: (dto.features ?? null) as any,
        limits: (dto.limits ?? null) as any,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
    this.logger.log(`Plan created: ${plan.name} (${plan.id})`);
    return plan;
  }

  async updatePlan(id: string, dto: UpdatePlanDto): Promise<Plan> {
    const existing = await this.getPlan(id);
    const data: Record<string, unknown> = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.billingInterval !== undefined)
      data.billingInterval = dto.billingInterval;
    if (dto.price !== undefined) data.price = dto.price;
    if (dto.annualPrice !== undefined) data.annualPrice = dto.annualPrice;
    if (dto.currency !== undefined) data.currency = dto.currency;
    if (dto.trialDays !== undefined) data.trialDays = dto.trialDays;
    if (dto.features !== undefined) data.features = dto.features;
    if (dto.limits !== undefined) data.limits = dto.limits;
    if (dto.sortOrder !== undefined) data.sortOrder = dto.sortOrder;
    if (dto.type !== undefined) data.type = dto.type;
    if (dto.active !== undefined) data.active = dto.active;

    const updated = await this.prisma.plan.update({
      where: { id },
      data,
    });
    this.logger.log(`Plan updated: ${updated.name} (${updated.id})`);
    return updated;
  }

  async changePlanStatus(id: string, status: string | boolean): Promise<Plan> {
    const existing = await this.getPlan(id);
    const normalized =
      typeof status === 'string'
        ? status.toUpperCase()
        : status
          ? 'ACTIVE'
          : 'INACTIVE';
    const updated = await this.prisma.plan.update({
      where: { id },
      data: { active: normalized === 'ACTIVE' },
    });
    this.logger.log(`Plan ${id} status changed to ${normalized}`);
    return updated;
  }

  async duplicatePlan(id: string, newName: string): Promise<Plan> {
    const existing = await this.getPlan(id);
    const duplicated = await this.prisma.plan.create({
      data: {
        name: newName,
        description: existing.description ?? undefined,
        type: existing.type,
        billingInterval: existing.billingInterval,
        price: existing.price,
        annualPrice: existing.annualPrice,
        currency: existing.currency,
        trialDays: existing.trialDays,
        features: existing.features ?? undefined,
        limits: existing.limits ?? undefined,
        active: true,
        sortOrder: existing.sortOrder,
      },
    });
    this.logger.log(`Plan duplicated: ${existing.name} -> ${duplicated.name}`);
    return duplicated;
  }

  async deletePlan(id: string): Promise<Plan> {
    const existing = await this.getPlan(id);

    // Check if any subscriptions are using this plan
    const subCount = await this.prisma.subscription.count({
      where: { planId: id },
    });

    if (subCount > 0) {
      throw new Error(
        `Cannot delete plan because it is currently assigned to ${subCount} subscriptions. Please reassign them first or archive the plan instead.`,
      );
    }

    const deleted = await this.prisma.plan.delete({
      where: { id },
    });
    this.logger.log(
      `Plan permanently deleted: ${deleted.name} (${deleted.id})`,
    );
    return deleted;
  }
}
