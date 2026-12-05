import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { validateRequest } from '../../middleware/validate.js';
import type { AuditLogService } from '../../services/auditLog.service.js';
import type { PrivateStorageService } from '../../services/storage.service.js';
import { asyncHandler, sendSuccess } from '../../utils/http.js';

const presignUploadBodySchema = z.object({
  entityType: z.enum(['ASSOCIATE_DOCUMENT', 'VISIT_PHOTO']),
  entityId: z.string().uuid(),
  contentType: z.string().min(3).max(100),
  fileSizeBytes: z.number().int(),
  fileName: z.string().max(150).optional(),
});

const presignDownloadBodySchema = z.object({
  entityType: z.enum(['ASSOCIATE_DOCUMENT', 'VISIT_PHOTO', 'INVOICE_PDF']),
  recordId: z.string().uuid(),
});

export function createStorageRouter(params: {
  storageService: PrivateStorageService;
  auditLog: AuditLogService;
  authenticate: RequestHandler;
}): Router {
  const router = Router();

  router.post(
    '/presign-upload',
    params.authenticate,
    validateRequest({ body: presignUploadBodySchema }),
    asyncHandler(async (req, res) => {
      const result = await params.storageService.createPresignedUploadUrl(req.auth!, req.body);
      await params.auditLog.record({
        actorUserId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'STORAGE_PRESIGN_UPLOAD',
        entityType: req.body.entityType,
        entityId: req.body.entityId,
        metadata: {
          storageKey: result.storageKey,
          contentType: req.body.contentType,
          fileSizeBytes: req.body.fileSizeBytes,
        },
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      sendSuccess(res, result);
    })
  );

  router.post(
    '/presign-download',
    params.authenticate,
    validateRequest({ body: presignDownloadBodySchema }),
    asyncHandler(async (req, res) => {
      const result = await params.storageService.createPresignedDownloadUrl(req.auth!, req.body);
      await params.auditLog.record({
        actorUserId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'STORAGE_PRESIGN_DOWNLOAD',
        entityType: req.body.entityType,
        entityId: req.body.recordId,
        metadata: { storageKey: result.storageKey },
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      sendSuccess(res, result);
    })
  );

  return router;
}
