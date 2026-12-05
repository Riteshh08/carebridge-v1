import { CarePackType, Prisma, type PrismaClient, UserRole } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { validateRequest } from '../../middleware/validate.js';
import type { AuditLogService } from '../../services/auditLog.service.js';
import { ConflictError, NotFoundError } from '../../utils/errors.js';
import { asyncHandler, sendSuccess } from '../../utils/http.js';

const serviceIdParamSchema = z.object({
  id: z.string().uuid(),
});

const listServicesQuerySchema = z.object({
  carePackType: z.nativeEnum(CarePackType).optional(),
  includeInactive: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

const createServiceBodySchema = z.object({
  code: z.string().trim().min(3).max(64).toUpperCase(),
  name: z.string().trim().min(3).max(150),
  description: z.string().trim().min(10).max(2000),
  carePackType: z.nativeEnum(CarePackType),
  visitsIncluded: z.number().int().min(1).max(3).default(1),
  durationMinutes: z.number().int().min(30).max(720),
  basePrice: z.number().positive().max(100000),
  taxRatePercent: z.number().min(0).max(28).default(18),
  sacCode: z.string().trim().min(4).max(16).default('999319'),
  isActive: z.boolean().default(true),
});

const updateServiceBodySchema = createServiceBodySchema.omit({ code: true }).partial();

export function createServicesRouter(params: {
  prisma: PrismaClient;
  auditLog: AuditLogService;
  authenticate: RequestHandler;
  requireRole: (...roles: UserRole[]) => RequestHandler;
}): Router {
  const router = Router();

  router.get(
    '/',
    validateRequest({ query: listServicesQuerySchema }),
    asyncHandler(async (req, res) => {
      const { carePackType, includeInactive } = req.query as unknown as z.infer<
        typeof listServicesQuerySchema
      >;
      const services = await params.prisma.careService.findMany({
        where: {
          ...(carePackType ? { carePackType } : {}),
          ...(includeInactive ? {} : { isActive: true }),
        },
        orderBy: [{ carePackType: 'asc' }, { basePrice: 'asc' }],
      });
      sendSuccess(res, services);
    })
  );

  router.get(
    '/:id',
    validateRequest({ params: serviceIdParamSchema }),
    asyncHandler(async (req, res) => {
      const service = await params.prisma.careService.findUnique({
        where: { id: String(req.params.id) },
      });
      if (!service) {
        throw new NotFoundError('Care service not found');
      }
      sendSuccess(res, service);
    })
  );

  router.post(
    '/',
    params.authenticate,
    params.requireRole(UserRole.ADMIN),
    validateRequest({ body: createServiceBodySchema }),
    asyncHandler(async (req, res) => {
      const existing = await params.prisma.careService.findUnique({
        where: { code: req.body.code },
      });
      if (existing) {
        throw new ConflictError(`CareService with code ${req.body.code} already exists`);
      }

      const created = await params.prisma.careService.create({
        data: {
          ...req.body,
          basePrice: new Prisma.Decimal(req.body.basePrice.toFixed(2)),
          taxRatePercent: new Prisma.Decimal(req.body.taxRatePercent.toFixed(2)),
        },
      });

      await params.auditLog.record({
        actorUserId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'ADMIN_CREATE_CARE_SERVICE',
        entityType: 'CareService',
        entityId: created.id,
        metadata: { code: created.code },
        ipAddress: req.ip,
        requestId: req.requestId,
      });

      sendSuccess(res, created, 201);
    })
  );

  router.patch(
    '/:id',
    params.authenticate,
    params.requireRole(UserRole.ADMIN),
    validateRequest({ params: serviceIdParamSchema, body: updateServiceBodySchema }),
    asyncHandler(async (req, res) => {
      const id = String(req.params.id);
      const existing = await params.prisma.careService.findUnique({ where: { id } });
      if (!existing) {
        throw new NotFoundError('Care service not found');
      }

      const updated = await params.prisma.careService.update({
        where: { id },
        data: {
          ...req.body,
          basePrice:
            req.body.basePrice !== undefined
              ? new Prisma.Decimal(req.body.basePrice.toFixed(2))
              : undefined,
          taxRatePercent:
            req.body.taxRatePercent !== undefined
              ? new Prisma.Decimal(req.body.taxRatePercent.toFixed(2))
              : undefined,
        },
      });

      await params.auditLog.record({
        actorUserId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'ADMIN_UPDATE_CARE_SERVICE',
        entityType: 'CareService',
        entityId: updated.id,
        ipAddress: req.ip,
        requestId: req.requestId,
      });

      sendSuccess(res, updated);
    })
  );

  return router;
}
