import { Injectable, NotFoundException } from '@nestjs/common';
import { planFeaturesOf, planLook, ratingsInPlan } from '@yq/shared';
import { sampleVisits } from '../onboarding/sample-data.service';
import { PrismaService } from '../prisma/prisma.service';
import { setupStatus } from './setup-status';

@Injectable()
export class SetupStatusService {
  constructor(private readonly prisma: PrismaService) {}

  async forTenant(tenantId: string) {
    const mine = { tenantId };
    const db = this.prisma;
    const [
      tenant,
      locations,
      services,
      users,
      invitations,
      allVisits,
      samples,
      portalOpens,
      stages,
      rooms,
      waitAlerts,
      feePolicies,
      cappedLines,
      waitlist,
      apiKeys,
      webhooks,
      sso,
    ] = await Promise.all([
      db.tenant.findUnique({
        where: { id: tenantId },
        select: {
          branding: true,
          customerExperience: true,
          staffViewLayout: true,
          selfServeModeEnabled: true,
          enableSmartReviews: true,
          chatbotEnabled: true,
          whatsappConnected: true,
          customPortalDomainStatus: true,
          subscriptions: { include: { plan: true } },
          paymentAccount: {
            select: {
              accountStatus: true,
              paystackSubaccountCode: true,
              chargesEnabled: true,
            },
          },
          emailSettings: {
            select: {
              isEmailPaused: true,
              replyToEmail: true,
              googleReviewUrl: true,
            },
          },
        },
      }),
      db.location.findMany({
        where: mine,
        select: {
          businessHours: true,
          googlePlaceId: true,
          googleCalendarId: true,
        },
      }),
      db.service.findMany({
        where: { ...mine, isArchived: false },
        select: { allowAppointments: true, formConfig: true },
      }),
      db.user.count({ where: mine }),
      db.invitation.count({
        where: {
          ...mine,
          used: false,
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
      }),
      db.visit.count({ where: mine }),
      db.visit.count({ where: sampleVisits(tenantId) }),
      db.portalEvent.count({ where: mine }),
      db.flowStepTemplate.count({
        where: { flow: { ...mine, serviceId: { not: null } } },
      }),
      db.resource.count({ where: mine }),
      db.slaPolicy.count({ where: { ...mine, services: { some: {} } } }),
      db.cancellationPolicy.count({ where: { ...mine, isActive: true } }),
      db.queue.count({ where: { ...mine, maxCapacity: { not: null } } }),
      db.waitlistEntry.count({ where: mine }),
      db.apiKey.count({ where: { ...mine, revokedAt: null } }),
      db.webhookEndpoint.count({ where: mine }),
      db.ssoConnection.count({ where: { ...mine, enabled: true } }),
    ]);
    if (!tenant) throw new NotFoundException('Business not found');
    const features = planFeaturesOf(tenant);

    return setupStatus({
      tenant,
      features: {
        ...features,
        customBranding: planLook(tenant).customBranding,
        reviewAuditing: ratingsInPlan(tenant),
      },
      locations,
      services,
      counts: {
        users,
        invitations,
        visits: allVisits - samples,
        portalOpens,
        stages,
        rooms,
        waitAlerts,
        feePolicies,
        cappedLines,
        waitlist,
        apiKeys,
        webhooks,
        sso,
      },
    });
  }
}
