import { paginationQuerySchema } from '@carebridge/shared-validation';
import { type PrismaClient, UserRole } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { validateRequest } from '../../middleware/validate.js';
import type { AuditLogService } from '../../services/auditLog.service.js';
import { asyncHandler, sendSuccess } from '../../utils/http.js';

const auditQuerySchema = paginationQuerySchema.extend({
  action: z.string().max(100).optional(),
  entityType: z.string().max(64).optional(),
});

export function createCoreRouter(params: {
  prisma: PrismaClient;
  auditLog: AuditLogService;
  authenticate: RequestHandler;
  requireRole: (...roles: UserRole[]) => RequestHandler;
}): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    sendSuccess(res, {
      status: 'ok',
      service: 'carebridge-backend',
      city: 'Pune',
      timestamp: new Date().toISOString(),
    });
  });

  router.get(
    '/health/ready',
    asyncHandler(async (_req, res) => {
      await params.prisma.$queryRaw`SELECT 1`;
      sendSuccess(res, { status: 'ready', database: 'mysql' });
    })
  );

  router.get(
    '/admin/audit-logs',
    params.authenticate,
    params.requireRole(UserRole.ADMIN),
    validateRequest({ query: auditQuerySchema }),
    asyncHandler(async (req, res) => {
      const { page, limit, action, entityType } = req.query as unknown as z.infer<
        typeof auditQuerySchema
      >;
      const data = await params.auditLog.list({ page, limit, action, entityType });
      sendSuccess(res, data);
    })
  );

  return router;
}
