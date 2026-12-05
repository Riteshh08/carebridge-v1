import type { PrismaClient } from '@prisma/client';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { prisma as defaultPrisma } from './config/prisma.js';
import { openApiSpec } from './config/swagger.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { csrfProtection } from './middleware/csrf.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { IdorGuardService } from './middleware/idorGuards.js';
import { createRateLimiters, type RateLimitOverrides } from './middleware/rateLimiter.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { createAdminRouter } from './modules/admin/admin.routes.js';
import { createAiRouter } from './modules/ai/ai.routes.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { createBookingsRouter } from './modules/bookings/bookings.routes.js';
import { BookingsService } from './modules/bookings/bookings.service.js';
import { createCoreRouter } from './modules/core/core.routes.js';
import { createNotificationsRouter } from './modules/notifications/notifications.routes.js';
import { createPaymentsRouter } from './modules/payments/payments.routes.js';
import { PaymentsService, type RazorpayGatewayAdapter } from './modules/payments/payments.service.js';
import { createProfilesRouter } from './modules/profiles/profiles.routes.js';
import { ProfilesService } from './modules/profiles/profiles.service.js';
import { createServicesRouter } from './modules/services/services.routes.js';
import { createSosRouter } from './modules/sos/sos.routes.js';
import { SosService } from './modules/sos/sos.service.js';
import { createStorageRouter } from './modules/storage/storage.routes.js';
import { createVisitsRouter } from './modules/visits/visits.routes.js';
import { VisitsService } from './modules/visits/visits.service.js';
import { AiGovernanceService, type AiModelClient } from './services/ai.service.js';
import { AuditLogService } from './services/auditLog.service.js';
import {
  type ExternalAlertAdapters,
  NotificationsService,
} from './services/notifications.service.js';
import { PrivateStorageService, type StorageSigner } from './services/storage.service.js';

export interface CreateAppOptions {
  prisma?: PrismaClient;
  storageSigner?: StorageSigner;
  alertAdapters?: ExternalAlertAdapters;
  aiModelClient?: AiModelClient;
  razorpayGateway?: RazorpayGatewayAdapter;
  rateLimitOverrides?: RateLimitOverrides;
}

export function createApp(options: CreateAppOptions = {}): Express {
  const prisma = options.prisma ?? defaultPrisma;
  const app = express();

  const allowedOrigins = env.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.set('trust proxy', 1);
  app.use(requestIdMiddleware);
  app.use(
    helmet({
      contentSecurityPolicy: false,
    })
  );
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    })
  );
  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );
  app.use(cookieParser());
  app.use(
    pinoHttp({
      logger,
      customProps: (req) => ({ requestId: req.requestId }),
    })
  );

  app.use(csrfProtection);

  const limiters = createRateLimiters(options.rateLimitOverrides);
  app.use(env.API_PREFIX, limiters.apiLimiter);

  // Swagger OpenAPI docs
  app.get('/api/docs.json', (_req, res) => {
    res.json(openApiSpec);
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiSpec));

  // Core services & middleware
  const auditLog = new AuditLogService(prisma);
  const idorGuards = new IdorGuardService(prisma);
  const notificationsService = new NotificationsService(prisma, options.alertAdapters);
  const authService = new AuthService(prisma, auditLog);
  const profilesService = new ProfilesService(prisma, auditLog, idorGuards);
  const bookingsService = new BookingsService(prisma, auditLog, idorGuards);
  const visitsService = new VisitsService(prisma, auditLog, idorGuards, profilesService);
  const sosService = new SosService(prisma, auditLog, idorGuards, notificationsService);
  const aiService = new AiGovernanceService(
    prisma,
    auditLog,
    idorGuards,
    notificationsService,
    options.aiModelClient
  );
  const paymentsService = new PaymentsService(
    prisma,
    auditLog,
    idorGuards,
    notificationsService,
    options.razorpayGateway
  );
  const storageService = new PrivateStorageService(prisma, options.storageSigner);
  const { authenticate, requireRole, requireApprovedAssociate } = createAuthMiddleware(prisma);

  // Mount v1 modules
  app.use(
    `${env.API_PREFIX}/auth`,
    createAuthRouter({
      authService,
      authenticate,
      limiters,
    })
  );

  app.use(
    `${env.API_PREFIX}/storage`,
    createStorageRouter({
      storageService,
      auditLog,
      authenticate,
    })
  );

  app.use(
    `${env.API_PREFIX}/services`,
    createServicesRouter({
      prisma,
      auditLog,
      authenticate,
      requireRole,
    })
  );

  app.use(
    env.API_PREFIX,
    createProfilesRouter({
      profilesService,
      idorGuards,
      authenticate,
      requireRole,
    })
  );

  app.use(
    env.API_PREFIX,
    createBookingsRouter({
      bookingsService,
      authenticate,
      requireRole,
      requireApprovedAssociate,
    })
  );

  app.use(
    env.API_PREFIX,
    createVisitsRouter({
      visitsService,
      authenticate,
      requireRole,
      requireApprovedAssociate,
    })
  );

  app.use(
    env.API_PREFIX,
    createNotificationsRouter({
      notificationsService,
      auditLog,
      authenticate,
      requireRole,
    })
  );

  app.use(
    env.API_PREFIX,
    createSosRouter({
      sosService,
      authenticate,
      requireRole,
      sosLimiter: limiters.sosLimiter,
    })
  );

  app.use(
    env.API_PREFIX,
    createAiRouter({
      aiService,
      authenticate,
      requireRole,
    })
  );

  app.use(
    env.API_PREFIX,
    createPaymentsRouter({
      paymentsService,
      authenticate,
      requireRole,
    })
  );

  app.use(
    env.API_PREFIX,
    createAdminRouter({
      prisma,
      authenticate,
      requireRole,
    })
  );

  app.use(
    env.API_PREFIX,
    createCoreRouter({
      prisma,
      auditLog,
      authenticate,
      requireRole,
    })
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
