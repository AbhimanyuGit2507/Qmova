import { RedisService } from './redis/redis.service';
import { RedisThrottlerStorage } from './common/throttler-redis.storage';
import { Module, MiddlewareConsumer, NestModule } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { ScheduleModule } from '@nestjs/schedule';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { EventsModule } from './events/events.module';
import type { Request } from 'express';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { CacheModule } from '@nestjs/cache-manager';
import * as redisStore from 'cache-manager-redis-store';
import { APP_GUARD, APP_INTERCEPTOR, APP_FILTER } from '@nestjs/core';
import { CacheInterceptor } from '@nestjs/cache-manager';
import { LoggerModule } from 'nestjs-pino';
import createLogRoutingTransport from './config/log-routing';
import { AppController } from './app.controller';
import { HealthModule } from './health/health.module';
import { KeepAliveService } from './health/keep-alive.service';
import { callerOf } from './common/caller';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { PlainInputMiddleware } from './common/middleware/plain-input.middleware';
import { AppService } from './app.service';
import { TenantModule } from './tenant/tenant.module';
import { PrismaModule } from './prisma/prisma.module';
import { FieldCryptoModule } from './crypto/field-crypto.module';
import { SsoModule } from './sso/sso.module';
import { TenantContextMiddleware } from './tenant/middlewares/tenant-context/tenant-context.middleware';
import { UsersModule } from './users/users.module';
import { InvitationModule } from './invitation/invitation.module';
import { AuthModule } from './auth/auth.module';
import { QueueModule } from './queue/queue.module';
import { redisConnection } from './redis/redis-connection';
import { RedisModule } from './redis/redis.module';
import { NotificationsModule } from './notifications/notifications.module';
import { WhatsappModule } from './whatsapp/whatsapp.module';
import { PaymentsModule } from './payments/payments.module';
import { PlansModule } from './plans/plans.module';
import { SuperAdminModule } from './super-admin/super-admin.module';
import { EmailModule } from './email/email.module';
import { CommunicationModule } from './communication/communication.module';
import { WebhooksModule } from './webhooks/webhooks.module';
import { UploadModule } from './upload/upload.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { MessagesModule } from './messages/messages.module';
import { AuditInterceptor } from './audit/audit.interceptor';
import { AuditModule } from './audit/audit.module';
import { DeveloperModule } from './developer/developer.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { VisitModule } from './visit/visit.module';
import { AppointmentModule } from './appointment/appointment.module';
import { BookingSchedulingModule } from './booking-rules/booking-scheduling.module';
import { BlockOffModule } from './block-off/block-off.module';
import { LocationModule } from './location/location.module';
import { AiModule } from './ai/ai.module';
import { ServiceModule } from './service/service.module';
import { ServiceCatalogModule } from './service-catalog/service-catalog.module';
import { StaffModule } from './staff/staff.module';
import { ResourceModule } from './resource/resource.module';
import { CustomerModule } from './customer/customer.module';
import { TasksModule } from './tasks/tasks.module';
import { SystemLogModule } from './system-log/system-log.module';
import { PoliciesModule } from './policies/policies.module';
import { GoogleModule } from './integrations/google/google.module';
import { EmailNewsModule } from './email-news/email-news.module';
import { SeatingModule } from './seating/seating.module';
import { BlogsModule } from './blogs/blogs.module';
import { PublicCheckinModule } from './public-checkin/public-checkin.module';
import { SlaPolicyModule } from './sla-policy/sla-policy.module';
import { ServiceFlowModule } from './service-flow/service-flow.module';
import { VisitStepModule } from './visit-step/visit-step.module';
import { TenantPaymentsModule } from './tenant-payments/tenant-payments.module';
import { PaystackWebhookModule } from './paystack-webhook/paystack-webhook.module';
import { OnboardingModule } from './onboarding/onboarding.module';
import { CopilotModule } from './copilot/copilot.module';
import { BranchAccessInterceptor } from './membership/branch-access.interceptor';
import { MembershipModule } from './membership/membership.module';
import { TtsModule } from './tts/tts.module';
import { TeamAlertsModule } from './team-alerts/team-alerts.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    LoggerModule.forRoot({
      pinoHttp: {
        level:
          process.env.LOG_LEVEL ||
          (process.env.NODE_ENV === 'production' ? 'info' : 'debug'),
        stream: createLogRoutingTransport(),
        genReqId: (req) => {
          return req.headers['x-request-id'] || require('crypto').randomUUID();
        },
        // SECURITY: never write credentials to logs.
        redact: {
          paths: [
            'req.headers.authorization',
            'req.headers.cookie',
            'req.headers["x-api-key"]',
            'res.headers["set-cookie"]',
          ],
          censor: '[REDACTED]',
        },
        serializers: {
          // Request bodies are NOT logged: they carry passwords, OTPs,
          // tokens and customer PII.
          req: (req: any) => ({
            id: req.id,
            method: req.method,
            // Query strings can carry secrets/tokens (e.g. ?secret=, ?tokens=).
            url: typeof req.url === 'string' ? req.url.split('?')[0] : req.url,
            params: req.params,
            remoteAddress: req.remoteAddress,
          }),
          res: (res: any) => ({
            statusCode: res.statusCode,
          }),
        },
        customSuccessMessage: (req: any, res: any, responseTime: number) => {
          return `HTTP ${req.method} ${String(req.url).split('?')[0]} -> Status ${res.statusCode} (${responseTime}ms)`;
        },
        customErrorMessage: (req: any, res: any, err: Error) => {
          return `HTTP ${req.method} ${String(req.url).split('?')[0]} -> ERROR: ${err.message}`;
        },
      },
    }),
    ThrottlerModule.forRootAsync({
      inject: [RedisService],
      useFactory: (redis: RedisService) => ({
        // Counted per caller and per action.
        throttlers: [
          {
            ttl: 60000,
            limit: (ctx) => callerOf(ctx.switchToHttp().getRequest()).perMinute,
          },
        ],
        getTracker: (req) => callerOf(req as Request).id,
        // Shared across replicas; see RedisThrottlerStorage.
        storage: new RedisThrottlerStorage(redis.client),
      }),
    }),
    BullModule.forRoot({
      connection: {
        ...redisConnection(),
        maxRetriesPerRequest: null,
      },
    }),
    CacheModule.register({
      isGlobal: true,
      store: redisStore,
      ...redisConnection(),
      ttl: 60, // Default 60 seconds
    }),
    // Tests call the jobs they are about. One that starts by the clock would
    // still be running when a test closes the app.
    ScheduleModule.forRoot({ cronJobs: process.env.NODE_ENV !== 'test' }),
    EventEmitterModule.forRoot(),
    EventsModule,
    TenantModule,
    PrismaModule,
    FieldCryptoModule,
    HealthModule,
    UsersModule,
    InvitationModule,
    AuthModule,
    SsoModule,
    QueueModule,
    RedisModule,
    NotificationsModule,
    WhatsappModule,
    PaymentsModule,
    PlansModule,
    SuperAdminModule,
    EmailModule,
    CommunicationModule,
    WebhooksModule,
    UploadModule,
    AnalyticsModule,
    MessagesModule,
    AuditModule,
    DeveloperModule,
    VisitModule,
    AppointmentModule,
    BookingSchedulingModule,
    BlockOffModule,
    LocationModule,
    AiModule,
    ServiceModule,
    ServiceCatalogModule,
    StaffModule,
    ResourceModule,
    CustomerModule,
    TasksModule,
    SystemLogModule,
    PoliciesModule,
    GoogleModule,
    EmailNewsModule,
    SeatingModule,
    BlogsModule,
    PublicCheckinModule,
    SlaPolicyModule,
    ServiceFlowModule,
    VisitStepModule,
    TenantPaymentsModule,
    PaystackWebhookModule,
    OnboardingModule,
    CopilotModule,
    MembershipModule,
    TtsModule,
    TeamAlertsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    KeepAliveService,
    {
      provide: APP_INTERCEPTOR,
      useClass: AuditInterceptor,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: BranchAccessInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware, PlainInputMiddleware).forRoutes('*');
    consumer
      .apply(TenantContextMiddleware)
      .exclude('/health', '/auth/*path')
      .forRoutes('*');
  }
}
