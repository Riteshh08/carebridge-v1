import { UserRole } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import type { z } from 'zod';
import { validateRequest } from '../../middleware/validate.js';
import { asyncHandler, sendSuccess } from '../../utils/http.js';
import type { VisitsService } from './visits.service.js';
import {
  addVisitNoteBodySchema,
  adminGeofenceOverrideBodySchema,
  checkInVisitBodySchema,
  checkOutVisitBodySchema,
  listVisitsQuerySchema,
  recordMedicationBodySchema,
  recordVitalsBodySchema,
  registerVisitPhotoBodySchema,
  updateVisitTaskBodySchema,
  visitIdParamSchema,
  visitTaskParamSchema,
} from './visits.validation.js';

export function createVisitsRouter(params: {
  visitsService: VisitsService;
  authenticate: RequestHandler;
  requireRole: (...roles: UserRole[]) => RequestHandler;
  requireApprovedAssociate: RequestHandler;
}): Router {
  const router = Router();
  const { visitsService, authenticate, requireRole, requireApprovedAssociate } = params;

  router.get(
    '/visits',
    authenticate,
    validateRequest({ query: listVisitsQuerySchema }),
    asyncHandler(async (req, res) => {
      const query = req.query as unknown as z.infer<typeof listVisitsQuerySchema>;
      const data = await visitsService.listVisits(req.auth!, query);
      sendSuccess(res, data);
    })
  );

  router.get(
    '/visits/:id',
    authenticate,
    validateRequest({ params: visitIdParamSchema }),
    asyncHandler(async (req, res) => {
      const visit = await visitsService.getVisitById(req.auth!, String(req.params.id));
      sendSuccess(res, visit);
    })
  );

  router.get(
    '/visits/:id/gap-snapshot',
    authenticate,
    validateRequest({ params: visitIdParamSchema }),
    asyncHandler(async (req, res) => {
      const snapshot = await visitsService.getVisitGapSnapshot(req.auth!, String(req.params.id));
      sendSuccess(res, snapshot);
    })
  );

  router.post(
    '/visits/:id/check-in',
    authenticate,
    requireRole(UserRole.ASSOCIATE),
    requireApprovedAssociate,
    validateRequest({ params: visitIdParamSchema, body: checkInVisitBodySchema }),
    asyncHandler(async (req, res) => {
      const visit = await visitsService.checkIn(req.auth!, String(req.params.id), req.body, {
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      sendSuccess(res, visit);
    })
  );

  router.post(
    '/visits/:id/check-out',
    authenticate,
    requireRole(UserRole.ASSOCIATE),
    requireApprovedAssociate,
    validateRequest({ params: visitIdParamSchema, body: checkOutVisitBodySchema }),
    asyncHandler(async (req, res) => {
      const visit = await visitsService.checkOut(req.auth!, String(req.params.id), req.body, {
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      sendSuccess(res, visit);
    })
  );

  router.post(
    '/admin/visits/:id/geofence-override',
    authenticate,
    requireRole(UserRole.ADMIN),
    validateRequest({ params: visitIdParamSchema, body: adminGeofenceOverrideBodySchema }),
    asyncHandler(async (req, res) => {
      const visit = await visitsService.adminGeofenceOverride(
        req.auth!,
        String(req.params.id),
        req.body,
        { ipAddress: req.ip, requestId: req.requestId }
      );
      sendSuccess(res, visit);
    })
  );

  router.patch(
    '/visits/:id/tasks/:taskId',
    authenticate,
    requireRole(UserRole.ASSOCIATE, UserRole.ADMIN),
    validateRequest({ params: visitTaskParamSchema, body: updateVisitTaskBodySchema }),
    asyncHandler(async (req, res) => {
      const task = await visitsService.updateVisitTask(
        req.auth!,
        String(req.params.id),
        String(req.params.taskId),
        req.body
      );
      sendSuccess(res, task);
    })
  );

  router.post(
    '/visits/:id/vitals',
    authenticate,
    requireRole(UserRole.ASSOCIATE, UserRole.ADMIN),
    validateRequest({ params: visitIdParamSchema, body: recordVitalsBodySchema }),
    asyncHandler(async (req, res) => {
      const record = await visitsService.recordVitals(req.auth!, String(req.params.id), req.body);
      sendSuccess(res, record, 201);
    })
  );

  router.post(
    '/visits/:id/medications',
    authenticate,
    requireRole(UserRole.ASSOCIATE, UserRole.ADMIN),
    validateRequest({ params: visitIdParamSchema, body: recordMedicationBodySchema }),
    asyncHandler(async (req, res) => {
      const record = await visitsService.recordMedication(
        req.auth!,
        String(req.params.id),
        req.body
      );
      sendSuccess(res, record, 201);
    })
  );

  router.post(
    '/visits/:id/notes',
    authenticate,
    requireRole(UserRole.ASSOCIATE, UserRole.ADMIN),
    validateRequest({ params: visitIdParamSchema, body: addVisitNoteBodySchema }),
    asyncHandler(async (req, res) => {
      const note = await visitsService.addNote(req.auth!, String(req.params.id), req.body);
      sendSuccess(res, note, 201);
    })
  );

  router.post(
    '/visits/:id/photos',
    authenticate,
    requireRole(UserRole.ASSOCIATE, UserRole.ADMIN),
    validateRequest({ params: visitIdParamSchema, body: registerVisitPhotoBodySchema }),
    asyncHandler(async (req, res) => {
      const photo = await visitsService.registerPhoto(req.auth!, String(req.params.id), req.body);
      sendSuccess(res, photo, 201);
    })
  );

  return router;
}
