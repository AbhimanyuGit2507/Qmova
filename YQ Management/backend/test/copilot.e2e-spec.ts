import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { JwtService } from '@nestjs/jwt';
import { DraftsService } from '../src/copilot/drafts/drafts.service';
import { OperationsTools } from '../src/copilot/tools/operations.tools';
import { AnalyticsTools } from '../src/copilot/tools/analytics.tools';
import { OnboardingTools } from '../src/copilot/tools/onboarding.tools';
import { AnalyticsService } from '../src/analytics/analytics.service';
import { OnboardingService } from '../src/onboarding/onboarding.service';

jest.setTimeout(45000);

describe('Qmova AI Copilot Engine (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let jwtService: JwtService;
  let draftsService: DraftsService;
  let analyticsService: AnalyticsService;
  let onboardingService: OnboardingService;
  let operationsTools: OperationsTools;
  let analyticsTools: AnalyticsTools;
  let onboardingTools: OnboardingTools;

  let authToken: string;
  let superAdminToken: string;
  let tenantId: string;
  let userId: string;
  let superAdminUserId: string;
  let locationId: string;
  let serviceId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.init();

    prisma = app.get<PrismaService>(PrismaService);
    jwtService = app.get<JwtService>(JwtService);
    draftsService = app.get<DraftsService>(DraftsService);
    analyticsService = app.get<AnalyticsService>(AnalyticsService);
    onboardingService = app.get<OnboardingService>(OnboardingService);

    operationsTools = new OperationsTools(prisma, draftsService);
    analyticsTools = new AnalyticsTools(prisma, analyticsService);
    onboardingTools = new OnboardingTools(prisma, onboardingService);

    // 1. Setup Test Tenant and Admin User
    const timestamp = Date.now();
    const tenant = await prisma.tenant.create({
      data: {
        name: 'Copilot Test Org',
        subdomain: `copilot-test-${timestamp}`,
      },
    });
    tenantId = tenant.id;

    const user = await prisma.user.create({
      data: {
        email: `copilot-${timestamp}@test.com`,
        password: 'hashed-password',
        role: 'ADMIN',
        tenantId,
      },
    });
    userId = user.id;

    authToken = jwtService.sign({
      sub: user.id,
      email: user.email,
      tenantId,
      role: 'ADMIN',
    });

    const superAdmin = await prisma.user.create({
      data: {
        email: `superadmin-${timestamp}@qmova.com`,
        password: 'hashed-password',
        role: 'SUPER_ADMIN',
        tenantId,
      },
    });
    superAdminUserId = superAdmin.id;

    superAdminToken = jwtService.sign({
      sub: superAdmin.id,
      email: superAdmin.email,
      tenantId,
      role: 'SUPER_ADMIN',
    });

    // 2. Setup Test Location & Service
    const location = await prisma.location.create({
      data: {
        tenantId,
        name: 'Downtown Clinic',
        address: '100 Main St, Johannesburg',
        timezone: 'Africa/Johannesburg',
      },
    });
    locationId = location.id;

    const service = await prisma.service.create({
      data: {
        tenantId,
        locationId,
        name: 'General Consultation',
        basePrice: 5000, // R50.00
        expectedDuration: 20,
      },
    });
    serviceId = service.id;
  });

  afterAll(async () => {
    // Cleanup created test records
    try {
      if (tenantId) {
        await prisma.copilotActionDraft.deleteMany({ where: { tenantId } });
        await prisma.copilotMessage.deleteMany({
          where: { thread: { tenantId } },
        });
        await prisma.copilotThread.deleteMany({ where: { tenantId } });
        await prisma.service.deleteMany({ where: { tenantId } });
        await prisma.location.deleteMany({ where: { tenantId } });
        await prisma.user.deleteMany({ where: { tenantId } });
        await prisma.tenant.delete({ where: { id: tenantId } });
      }
    } catch (e) {
      console.warn('Cleanup error:', e);
    }
    await app.close();
  });

  // ── TEST 1: CHAT ENDPOINT & THREAD CREATION ──────────────────────────────
  describe('POST /copilot/chat', () => {
    it('should reject unauthenticated requests with 401', async () => {
      await request(app.getHttpServer())
        .post('/copilot/chat')
        .send({
          scope: 'operations',
          message: 'Hello Copilot',
        })
        .expect(401);
    });

    it('should process chat in operations scope and create thread', async () => {
      const res = await request(app.getHttpServer())
        .post('/copilot/chat')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          scope: 'operations',
          routeContext: '/dashboard/settings/operations',
          message: 'Inspect the current services and base pricing',
        })
        .expect(201);

      expect(res.body).toHaveProperty('threadId');
      expect(res.body).toHaveProperty('reply');
      expect(res.body).toHaveProperty('modelUsed');

      // Verify thread is persisted in database
      const dbThread = await prisma.copilotThread.findUnique({
        where: { id: res.body.threadId },
      });
      expect(dbThread).toBeDefined();
      expect(dbThread?.tenantId).toBe(tenantId);
    });

    it('should process chat in analytics scope', async () => {
      const res = await request(app.getHttpServer())
        .post('/copilot/chat')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          scope: 'analytics',
          routeContext: '/dashboard/analytics',
          message: 'Show me total visits and average wait times today',
        })
        .expect(201);

      expect(res.body).toHaveProperty('threadId');
      expect(res.body).toHaveProperty('reply');
    });

    it('should process chat in onboarding scope', async () => {
      const res = await request(app.getHttpServer())
        .post('/copilot/chat')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          scope: 'onboarding',
          routeContext: '/onboarding',
          message:
            'We run a barber shop with 3 chairs and standard haircut R120',
        })
        .expect(201);

      expect(res.body).toHaveProperty('threadId');
      expect(res.body).toHaveProperty('reply');
    });
  });

  // ── TEST 2: OPERATIONS TOOLS & DRAFT CONFIRM / ROLLBACK ─────────────────
  describe('Drafts Engine & Staged Mutations', () => {
    let stagedDraftId: string;
    let testThreadId: string;

    beforeAll(async () => {
      const thread = await prisma.copilotThread.create({
        data: {
          tenantId,
          userId,
          scope: 'operations',
          title: 'Drafts Test Thread',
        },
      });
      testThreadId = thread.id;
    });

    it('should stage a service update safely without mutating database immediately', async () => {
      const draftResult = await operationsTools.stageServiceUpdate(
        tenantId,
        userId,
        testThreadId,
        {
          serviceId,
          patch: {
            basePrice: 75, // R75.00 (was R50.00)
            expectedDuration: 25,
          },
          changeSummary: 'Price hike to R75 and increased duration to 25 mins',
        },
      );

      expect(draftResult).toHaveProperty('draftId');
      expect(draftResult.status).toBe('PENDING');
      stagedDraftId = draftResult.draftId!;

      // Verify database service is NOT mutated yet
      const unchangedService = await prisma.service.findUnique({
        where: { id: serviceId },
      });
      expect(unchangedService?.basePrice).toBe(5000); // Still 5000 cents
      expect(unchangedService?.expectedDuration).toBe(20);
    });

    it('should confirm the draft and apply the mutation transactionally', async () => {
      const res = await request(app.getHttpServer())
        .post(`/copilot/drafts/${stagedDraftId}/confirm`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.status).toBe('APPLIED');

      // Verify database service IS mutated now
      const updatedService = await prisma.service.findUnique({
        where: { id: serviceId },
      });
      expect(updatedService?.basePrice).toBe(7500); // R75.00 = 7500 cents
      expect(updatedService?.expectedDuration).toBe(25);
    });

    it('should rollback the draft and revert the service back to beforeSnapshot', async () => {
      const res = await request(app.getHttpServer())
        .post(`/copilot/drafts/${stagedDraftId}/rollback`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(201);

      expect(res.body.success).toBe(true);
      expect(res.body.status).toBe('UNDONE');

      // Verify database service is restored
      const revertedService = await prisma.service.findUnique({
        where: { id: serviceId },
      });
      expect(revertedService?.basePrice).toBe(5000); // Restored to 5000 cents
      expect(revertedService?.expectedDuration).toBe(20);
    });
  });

  // ── TEST 3: ANALYTICS TOOLS DIRECT EXECUTION ─────────────────────────────
  describe('Analytics Intelligence Tools', () => {
    it('should execute getKpiOverview without runtime errors', async () => {
      const kpis = await analyticsTools.getKpiOverview(tenantId, {
        timeframe: 'today',
      });
      expect(kpis).toHaveProperty('kpis');
      expect(kpis.kpis).toHaveProperty('totalVisits');
      expect(kpis.kpis).toHaveProperty('avgWaitTimeMins');
    });

    it('should execute getStageLatencyBreakdown without runtime errors', async () => {
      const breakdown = await analyticsTools.getStageLatencyBreakdown(
        tenantId,
        {
          serviceId,
          days: 7,
        },
      );
      expect(breakdown).toHaveProperty('stages');
      expect(breakdown).toHaveProperty('lookbackDays', 7);
    });

    it('should execute getConfoundingContext without runtime errors', async () => {
      const causal = await analyticsTools.getConfoundingContext(tenantId, {
        metricName: 'avg_wait_time',
      });
      expect(causal).toHaveProperty('investigatedMetric', 'avg_wait_time');
      expect(causal).toHaveProperty('rootCauseSynthesis');
      expect(causal).toHaveProperty('volumeSurgeFactor');
    });

    it('should execute semanticSearchReviews without runtime errors', async () => {
      const reviews = await analyticsTools.semanticSearchReviews(tenantId, {
        query: 'slow service',
        limit: 5,
      });
      expect(reviews).toHaveProperty('matchCount');
      expect(reviews).toHaveProperty('results');
    });

    it('should execute searchCustomerRecords without runtime errors', async () => {
      const customers = await analyticsTools.searchCustomerRecords(tenantId, {
        limit: 5,
      });
      expect(customers).toHaveProperty('totalFound');
      expect(customers).toHaveProperty('customers');
    });
  });

  // ── TEST 4: ONBOARDING BLUEPRINT TOOLS ───────────────────────────────────
  describe('Onboarding Intelligence Tools', () => {
    it('should match industry templates correctly', async () => {
      const foodMatch = await onboardingTools.matchIndustryTemplate({
        businessDescription: 'Burgers, milkshakes, fast food counter',
      });
      expect(foodMatch.matchedTemplate).toBe('FOOD_QSR_CATALOG');
      expect(foodMatch.name).toContain('QSR');

      const clinicMatch = await onboardingTools.matchIndustryTemplate({
        businessDescription:
          'Dental clinic with two dentists and booking slots',
      });
      expect(clinicMatch.matchedTemplate).toBe('HEALTHCARE_MULTI_STAGE');
    });

    it('should validate quality gates accurately', async () => {
      const validGate = await onboardingTools.validateQualityGate({
        draft: {
          operatingMode: 'QUEUE_ONLY',
          locations: [
            {
              name: 'Main Branch',
              timezone: 'Africa/Johannesburg',
              services: [
                {
                  name: 'Haircut',
                  expectedDuration: 30,
                  basePrice: 100,
                  paymentMode: 'NONE',
                },
              ],
            },
          ],
        },
      });
      expect(validGate.canLaunch).toBe(true);

      const invalidGate = await onboardingTools.validateQualityGate({
        draft: {
          operatingMode: 'QUEUE_ONLY',
          locations: [],
        },
      });
      expect(invalidGate.canLaunch).toBe(false);
      expect(invalidGate.errors.length).toBeGreaterThan(0);
    });
  });

  // ── TEST 5: THREAD LISTING & DELETION ────────────────────────────────────
  describe('GET & DELETE /copilot/threads', () => {
    it('should return persistent threads for the authenticated tenant', async () => {
      const res = await request(app.getHttpServer())
        .get('/copilot/threads')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(Array.isArray(res.body)).toBe(true);
      expect(res.body.length).toBeGreaterThan(0);
    });

    it('should delete a thread and cascade delete its messages', async () => {
      const threadsRes = await request(app.getHttpServer())
        .get('/copilot/threads')
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      const targetThread = threadsRes.body[0];
      expect(targetThread).toBeDefined();

      await request(app.getHttpServer())
        .delete(`/copilot/threads/${targetThread.id}`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      const verifyRes = await request(app.getHttpServer())
        .get(`/copilot/threads/${targetThread.id}/messages`)
        .set('Authorization', `Bearer ${authToken}`)
        .expect(200);

      expect(verifyRes.body.length).toBe(0);
    });
  });

  // ── TEST 6: SUPER ADMIN TELEMETRY & TENANT QUOTA MANAGEMENT ──────────────
  describe('Super Admin Copilot Intelligence & Quotas', () => {
    it('should reject non-super-admin access to admin stats with 401', async () => {
      await request(app.getHttpServer())
        .get('/copilot/admin/stats')
        .set('Authorization', `Bearer ${authToken}`) // ADMIN role, not SUPER_ADMIN
        .expect(401);
    });

    it('should return platform-wide stats and engine telemetry for SUPER_ADMIN', async () => {
      const res = await request(app.getHttpServer())
        .get('/copilot/admin/stats')
        .set('Authorization', `Bearer ${superAdminToken}`)
        .expect(200);

      expect(res.body).toHaveProperty('summary');
      expect(res.body.summary).toHaveProperty('totalRequests');
      expect(res.body.summary).toHaveProperty('totalTokens');
      expect(res.body.summary).toHaveProperty('avgLatencyMs');
      expect(res.body).toHaveProperty('engines');
      expect(Array.isArray(res.body.engines)).toBe(true);
      expect(res.body.engines.length).toBeGreaterThanOrEqual(3);
      expect(res.body).toHaveProperty('tenantUsage');
      expect(Array.isArray(res.body.tenantUsage)).toBe(true);
      expect(res.body).toHaveProperty('recentLogs');
      expect(Array.isArray(res.body.recentLogs)).toBe(true);
    });

    it('should allow SUPER_ADMIN to adjust tenant credit quotas', async () => {
      const res = await request(app.getHttpServer())
        .post(`/copilot/admin/tenant/${tenantId}/quota`)
        .set('Authorization', `Bearer ${superAdminToken}`)
        .send({
          monthlyTokenQuota: 750000,
          monthlyRequestQuota: 1500,
        })
        .expect(201);

      expect(res.body).toHaveProperty('id', tenantId);
      expect(res.body.aiConfig).toHaveProperty('monthlyTokenQuota', 750000);
      expect(res.body.aiConfig).toHaveProperty('monthlyRequestQuota', 1500);
    });
  });
});
