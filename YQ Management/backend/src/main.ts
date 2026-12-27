import { resolveTrustProxy } from './config/trust-proxy';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import passport from 'passport';
import compression from 'compression';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { RedisIoAdapter } from './redis/redis-io.adapter';
import * as express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { join, posix } from 'path';
import * as Sentry from '@sentry/node';
import { nodeProfilingIntegration } from '@sentry/profiling-node';
import { validateEnvOrExit } from './config/env.validation';
import { createGracefulShutdown } from './common/shutdown/graceful-shutdown';
import { CustomDomainService } from './tenant/custom-domain.service';
import { mayUseSession } from './common/platform-origin';

// Ensure BigInt values from database raw queries serialize safely to JSON
(BigInt.prototype as any).toJSON = function () {
  return Number(this);
};

async function bootstrap() {
  // Refuse to start in production with a fail-open configuration.
  validateEnvOrExit();

  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
    rawBody: true,
  });

  // Trust only loopback/private hops (Caddy, the frontend's SSR calls) so we
  // get real client IPs and a public address can never spoof one.
  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.set('trust proxy', resolveTrustProxy());

  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    integrations: [nodeProfilingIntegration()],
    // Full sampling in production is expensive and slows requests.
    tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
    profilesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,
  });

  app.use(
    express.json({
      limit: '15mb',
      verify: (req: any, _res, buf) => {
        req.rawBody = buf;
      },
    }),
  );
  app.use(express.urlencoded({ extended: true, limit: '15mb' }));
  // Amazon SNS posts its signed envelope as text/plain.
  app.use(
    '/notifications/webhooks/ses-sns',
    express.text({ type: 'text/plain', limit: '256kb' }),
  );
  // Public assets (logos, catalog images) are served statically. Private
  // proofs (payment proofs, IDs, insurance cards) are NOT: normalize the
  // decoded path first so `/uploads/./proofs/` or `/uploads/public/../proofs/`
  // cannot bypass this guard into express.static.
  const staticUploads = express.static(join(process.cwd(), 'uploads'), {
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  });
  expressApp.use('/uploads', (req: any, res: any, next: any) => {
    let decoded = req.path || '';
    try {
      decoded = decodeURIComponent(decoded);
    } catch {
      return next();
    }
    const normalized = posix.normalize(decoded.replace(/\\/g, '/'));
    if (
      normalized === '/proofs' ||
      normalized.startsWith('/proofs/') ||
      normalized.includes('..')
    ) {
      return next();
    }
    return staticUploads(req, res, next);
  });

  const redisIoAdapter = new RedisIoAdapter(app);
  await redisIoAdapter.connectToRedis();
  app.useWebSocketAdapter(redisIoAdapter);

  app.useLogger(app.get(Logger));
  app.use(
    helmet({
      crossOriginResourcePolicy: false,
      crossOriginOpenerPolicy: false,
      // @ts-expect-error permissionsPolicy may not exist in current @types/helmet
      permissionsPolicy: false,
    }),
  );
  app.use(compression());
  app.use(cookieParser());
  // Only our own pages act for signed-in staff: see platform-origin.ts.
  app.use((req: Request, _res: Response, next: NextFunction) => {
    if (!mayUseSession(req.headers.origin)) {
      delete (req.cookies as Record<string, unknown>).token;
    }
    next();
  });
  app.use(passport.initialize());

  const customDomainService = app.get(CustomDomainService);
  app.enableCors({
    origin: async (
      origin: string,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      callback(
        null,
        mayUseSession(origin) ||
          // Customers' pages on an address a business has shown to be its own.
          (await customDomainService.isKnownCustomDomainOrigin(origin)),
      );
    },
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    credentials: true,
    optionsSuccessStatus: 204,
    maxAge: 86400,
  });
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
  );
  // NOTE: AllExceptionsFilter is registered globally via APP_FILTER in app.module.ts
  // with PrismaService injected. Do NOT also register it here — that would create
  // two competing error handlers with different capabilities.

  // The error handler must be registered before any other error middleware and after all controllers
  Sentry.setupExpressErrorHandler(expressApp);

  const server = await app.listen(process.env.PORT ?? 3000);

  // Drain (readiness -> 503), then close. See common/shutdown/graceful-shutdown.ts
  // for why this is used instead of app.enableShutdownHooks().
  const logger = app.get(Logger);
  const shutdown = createGracefulShutdown({
    app,
    server: server,
    drainMs: Number(process.env.SHUTDOWN_DRAIN_MS ?? 8000),
    forceExitMs: Number(process.env.SHUTDOWN_FORCE_EXIT_MS ?? 25000),
    exit: (code) => process.exit(code),
    log: (msg) => logger.log(msg),
  });
  // One forgotten promise must not close the doors for every business.
  process.on('unhandledRejection', (reason) => {
    logger.error(
      `Unhandled rejection: ${reason instanceof Error ? (reason.stack ?? reason.message) : String(reason)}`,
    );
    Sentry.captureException(reason);
  });
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}
bootstrap();
