import { coordinatesSchema, paginationQuerySchema } from '@carebridge/shared-validation';
import { SosSeverity, SosStatus, UserRole } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { validateRequest } from '../../middleware/validate.js';
import { asyncHandler, sendSuccess } from '../../utils/http.js';
import type { SosService } from './sos.service.js';

const sosIdParamSchema = z.object({
  id: z.string().uuid(),
});

const triggerSosBodySchema = z
  .object({
    familyMemberId: z.string().uuid(),
    visitId: z.string().uuid().optional().nullable(),
    severity: z.nativeEnum(SosSeverity).default(SosSeverity.CRITICAL),
    reason: z.string().trim().min(3).max(500),
  })
  .merge(coordinatesSchema.partial());

const listSosQuerySchema = paginationQuerySchema.extend({
  status: z.nativeEnum(SosStatus).optional(),
  severity: z.nativeEnum(SosSeverity).optional(),
});

const ackSosBodySchema = z.object({
  note: z.string().trim().max(300).optional(),
});

const resolveSosBodySchema = z.object({
  status: z.enum([SosStatus.RESOLVED, SosStatus.FALSE_ALARM]),
  resolutionNotes: z.string().trim().min(5).max(1000),
});

export function createSosRouter(params: {
  sosService: SosService;
  authenticate: RequestHandler;
  requireRole: (...roles: UserRole[]) => RequestHandler;
  sosLimiter: RequestHandler;
}): Router {
  const router = Router();
  const { sosService, authenticate, requireRole, sosLimiter } = params;

  router.post(
    '/sos',
    sosLimiter,
    authenticate,
    validateRequest({ body: triggerSosBodySchema }),
    asyncHandler(async (req, res) => {
      const result = await sosService.triggerSos(req.auth!, req.body, {
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      sendSuccess(res, result, 201);
    })
  );

  router.get(
    '/sos',
    authenticate,
    validateRequest({ query: listSosQuerySchema }),
    asyncHandler(async (req, res) => {
      const query = req.query as unknown as z.infer<typeof listSosQuerySchema>;
      const data = await sosService.listSosEvents(req.auth!, query);
      sendSuccess(res, data);
    })
  );

  router.get(
    '/sos/:id',
    authenticate,
    validateRequest({ params: sosIdParamSchema }),
    asyncHandler(async (req, res) => {
      const event = await sosService.getSosEventById(req.auth!, String(req.params.id));
      sendSuccess(res, event);
    })
  );

  router.post(
    '/sos/:id/acknowledge',
    authenticate,
    validateRequest({ params: sosIdParamSchema, body: ackSosBodySchema }),
    asyncHandler(async (req, res) => {
      const ack = await sosService.acknowledgeSos(
        req.auth!,
        String(req.params.id),
        req.body.note,
        { ipAddress: req.ip, requestId: req.requestId }
      );
      sendSuccess(res, ack, 201);
    })
  );

  router.post(
    '/sos/:id/resolve',
    authenticate,
    requireRole(UserRole.ADMIN),
    validateRequest({ params: sosIdParamSchema, body: resolveSosBodySchema }),
    asyncHandler(async (req, res) => {
      const resolved = await sosService.resolveSos(
        req.auth!,
        String(req.params.id),
        req.body,
        { ipAddress: req.ip, requestId: req.requestId }
      );
      sendSuccess(res, resolved);
    })
  );

  return router;
}
