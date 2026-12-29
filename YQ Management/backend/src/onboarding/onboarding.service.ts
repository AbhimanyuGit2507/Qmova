import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import {
  readWeek,
  resolveCanonicalIndustry,
  type SetupQuestion,
  suggestedWeek,
} from '@yq/shared';
import { fieldsOf } from './setup/plan-steps';
import { PrismaService } from '../prisma/prisma.service';
import {
  BUSINESS_CATALOG,
  startingStages,
  startsWithPartySize,
} from '../service-flow/business-catalog';

export interface OnboardingServiceItem {
  name: string;
  description?: string;
  expectedDuration?: number;
  allowAppointments?: boolean;
  /** People can join the line without a booking. Default true. */
  walkIn?: boolean;
  /** In cents. Nothing when there is no set price. */
  basePrice?: number | null;
  priceCurrency?: string;
  /** Left out: what is usual for this kind of business. */
  asksPartySize?: boolean;
  /** How many customers can have the same time. */
  concurrentSlots?: number;
  /** Asked while booking. */
  questions?: SetupQuestion[];
}

export interface OnboardingLocationPayload {
  name: string;
  address?: string;
  businessType: string;
  operatingMode?: string;
  services: OnboardingServiceItem[];
  /** IANA time zone, e.g. Africa/Johannesburg. Defaults to UTC. */
  timezone?: string;
  /** Opening hours per day. Defaults to what is usual for this business. */
  businessHours?: unknown;
}

export interface MultiLocationProvisionPayload {
  locations: OnboardingLocationPayload[];
  planId?: string;
}

@Injectable()
export class OnboardingService {
  private readonly logger = new Logger(OnboardingService.name);

  constructor(private readonly prisma: PrismaService) {}

  getBusinessCatalog() {
    return BUSINESS_CATALOG.map((industry) => ({
      key: industry.key,
      name: industry.name,
      description: industry.description,
      icon: industry.icon,
      subTypes: industry.subTypes.map((sub) => ({
        key: sub.key,
        name: sub.name,
        description: sub.description,
        services: sub.services,
        stages: sub.stages,
        flowTemplateKey: sub.flowTemplateKey,
      })),
    }));
  }

  /**
   * Check which plan best fits the user's intended resource usage.
   * Returns sorted plan fit results from cheapest to most expensive.
   */
  async checkPlanFit(
    totalLocations: number,
    totalServices: number,
    currency?: string,
  ) {
    const plans = await this.prisma.plan.findMany({
      where: { active: true },
      include: { prices: true },
      orderBy: [{ sortOrder: 'asc' }, { price: 'asc' }],
    });

    const requestedCurrency = currency?.trim().toUpperCase();

    const results = plans.map((plan) => {
      let limits: Record<string, any> = {};
      try {
        limits =
          typeof plan.limits === 'string'
            ? JSON.parse(plan.limits)
            : (plan.limits as any) || {};
      } catch {
        limits = {};
      }

      const maxLocations = limits.maxLocations ?? Infinity;
      const maxServices = limits.maxServices ?? Infinity;
      const fitsLocations = totalLocations <= maxLocations;
      const fitsServices = totalServices <= maxServices;
      const fits = fitsLocations && fitsServices;
      const isTrial = plan.price === 0 || plan.type === 'TRIAL';
      const regional =
        !isTrial && requestedCurrency
          ? (plan.prices || []).find(
              (p) => p.currency?.toUpperCase() === requestedCurrency,
            )
          : undefined;

      return {
        plan: {
          id: plan.id,
          name: plan.name,
          type: plan.type,
          price: regional ? regional.monthlyPrice : plan.price,
          currency: regional ? regional.currency : plan.currency,
          limits,
          features: plan.features,
          sortOrder: plan.sortOrder,
        },
        fits,
        fitsLocations,
        fitsServices,
        isTrial,
        shortfall: {
          locations: Math.max(
            0,
            totalLocations - (maxLocations === Infinity ? 0 : maxLocations),
          ),
          services: Math.max(
            0,
            totalServices - (maxServices === Infinity ? 0 : maxServices),
          ),
        },
      };
    });

    const recommendedResult = results.find((r) => r.fits);
    const trialFits = results.find((r) => r.isTrial && r.fits) !== undefined;

    return {
      requirements: { locations: totalLocations, services: totalServices },
      trialFits,
      recommendedPlanId: recommendedResult?.plan.id ?? null,
      plans: results,
    };
  }

  /**
   * Provision multiple locations at once (new multi-location provisioning).
   * Validates plan quota limits against live DB plan configuration.
   * Activates trial subscription if plan is trial/free.
   * Returns a map of { locationId, serviceIds[], staged[] } per location.
   */
  async provisionMulti(
    tenantId: string,
    payload: MultiLocationProvisionPayload,
  ) {
    if (!payload.locations?.length) {
      throw new BadRequestException('At least one location is required.');
    }

    const totalLocations = payload.locations.length;
    const totalServices = payload.locations.reduce(
      (sum, loc) => sum + (loc.services?.length || 0),
      0,
    );

    // Resolve target plan for validation and subscription assignment
    let plan = payload.planId
      ? await this.prisma.plan.findUnique({ where: { id: payload.planId } })
      : null;

    if (!plan) {
      // Default to the active trial plan if none specified
      plan = await this.prisma.plan.findFirst({
        where: {
          active: true,
          OR: [{ price: 0 }, { type: 'TRIAL' }],
        },
        orderBy: { sortOrder: 'asc' },
      });
    }

    if (plan) {
      let limits: Record<string, any> = {};
      try {
        limits =
          typeof plan.limits === 'string'
            ? JSON.parse(plan.limits)
            : (plan.limits as any) || {};
      } catch {
        limits = {};
      }

      const maxLocations = limits.maxLocations ?? Infinity;
      const maxServices = limits.maxServices ?? Infinity;

      if (totalLocations > maxLocations) {
        throw new BadRequestException(
          `Your setup has ${totalLocations} location(s), but the selected plan (${plan.name}) allows a maximum of ${maxLocations}. Please choose a plan that accommodates your setup or reduce the number of locations.`,
        );
      }

      if (totalServices > maxServices) {
        throw new BadRequestException(
          `Your setup has ${totalServices} service(s), but the selected plan (${plan.name}) allows a maximum of ${maxServices}. Please choose a plan that accommodates your setup or deselect some services.`,
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      // 1. Assign or update subscription for this tenant if plan was determined
      if (plan) {
        const isTrial = plan.price === 0 || plan.type === 'TRIAL';
        const now = new Date();
        const trialEndDate = isTrial
          ? new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000)
          : null;

        await tx.subscription.upsert({
          where: { tenantId },
          create: {
            tenantId,
            planId: plan.id,
            status: isTrial ? 'TRIAL' : 'ACTIVE',
            trialStartDate: isTrial ? now : null,
            trialEndDate,
            currentPeriodStart: now,
            currentPeriodEnd:
              trialEndDate ||
              new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
          },
          update: {
            planId: plan.id,
            status: isTrial ? 'TRIAL' : 'ACTIVE',
            trialStartDate: isTrial ? now : undefined,
            trialEndDate,
            currentPeriodEnd:
              trialEndDate ||
              new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000),
          },
        });
      }

      const provisionedLocations: Array<{
        locationId: string;
        locationName: string;
        serviceIds: string[];
        /** Services that start with stages, to be applied once saved. */
        staged: { serviceId: string; templateKey: string; stages: string[] }[];
      }> = [];

      for (const locPayload of payload.locations) {
        // 2. Create Location
        const location = await tx.location.create({
          data: {
            tenantId,
            name: locPayload.name,
            address: locPayload.address,
            // Without this every new location ran on UTC, so slots and the
            // end-of-day sweep were hours off for ZA/IN/GB businesses.
            timezone: validTimeZone(locPayload.timezone) ?? 'UTC',
            businessHours:
              readWeek(locPayload.businessHours) ??
              suggestedWeek(
                resolveCanonicalIndustry(locPayload.businessType).id,
              ),
          },
        });

        const serviceIds: string[] = [];
        const staged: (typeof provisionedLocations)[number]['staged'] = [];

        // 3. Create Services and Queues
        for (const svc of locPayload.services) {
          const service = await tx.service.create({
            data: {
              tenantId,
              locationId: location.id,
              name: svc.name,
              description: svc.description || '',
              allowAppointments: svc.allowAppointments ?? true,
              expectedDuration: svc.expectedDuration ?? 30,
              basePrice: svc.basePrice ?? null,
              ...(svc.priceCurrency
                ? { priceCurrency: svc.priceCurrency }
                : {}),
              asksPartySize:
                svc.asksPartySize ??
                startsWithPartySize(locPayload.businessType, svc.name),
              concurrentSlots: svc.concurrentSlots ?? 1,
              ...(svc.questions?.length
                ? { formConfig: fieldsOf(svc.questions) }
                : {}),
              communicationConfig: { walkInEnabled: svc.walkIn ?? true },
            },
          });

          serviceIds.push(service.id);
          const start = startingStages(locPayload.businessType, svc.name);
          if (start) staged.push({ serviceId: service.id, ...start });

          await tx.queue.create({
            data: {
              tenantId,
              locationId: location.id,
              name: svc.name,
              status: 'ACTIVE',
              services: { connect: [{ id: service.id }] },
            },
          });
        }

        // 4. Update Tenant settings per-location business type (first location defines tenant defaults)
        if (provisionedLocations.length === 0) {
          const tenant = await tx.tenant.findUnique({
            where: { id: tenantId },
          });
          if (tenant) {
            const validModes = ['QUEUE_ONLY', 'APPOINTMENTS', 'JOURNEY'];
            const resolvedMode = validModes.includes(
              locPayload.operatingMode ?? '',
            )
              ? locPayload.operatingMode
              : tenant.operatingMode || 'QUEUE_ONLY';

            await tx.tenant.update({
              where: { id: tenantId },
              data: {
                businessType: locPayload.businessType,
                operatingMode: resolvedMode as any,
                setupComplete: true,
              },
            });
          }
        }

        provisionedLocations.push({
          locationId: location.id,
          locationName: locPayload.name,
          serviceIds,
          staged,
        });
      }

      return { success: true, locations: provisionedLocations };
    });
  }
}

/** Returns the zone if it is a valid IANA time zone name, else null. */
function validTimeZone(tz: unknown): string | null {
  if (typeof tz !== 'string' || !tz) return null;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return tz;
  } catch {
    return null;
  }
}
