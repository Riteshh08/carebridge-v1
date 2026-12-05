import { paginationQuerySchema } from '@carebridge/shared-validation';
import { DevicePlatform, UserRole } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { validateRequest } from '../../middleware/validate.js';
import type { AuditLogService } from '../../services/auditLog.service.js';
import type { NotificationsService } from '../../services/notifications.service.js';
import { asyncHandler, sendSuccess } from '../../utils/http.js';

const notificationIdParamSchema = z.object({
  id: z.string().uuid(),
});

const listNotificationsQuerySchema = paginationQuerySchema.extend({
  unreadOnly: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

const updatePreferencesBodySchema = z.object({
  pushEnabled: z.boolean().optional(),
  smsEnabled: z.boolean().optional(),
  emailEnabled: z.boolean().optional(),
  whatsappEnabled: z.boolean().optional(),
  sosVoiceEnabled: z.boolean().optional(),
  quietHoursStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().nullable(),
  quietHoursEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).optional().nullable(),
});

const registerDeviceTokenBodySchema = z.object({
  platform: z.nativeEnum(DevicePlatform),
  token: z.string().trim().min(10).max(512),
  deviceName: z.string().trim().max(120).optional().nullable(),
});

const adminBroadcastBodySchema = z.object({
  title: z.string().trim().min(3).max(150),
  body: z.string().trim().min(5).max(1000),
  targetRole: z.nativeEnum(UserRole).optional(),
});

export function createNotificationsRouter(params: {
  notificationsService: NotificationsService;
  auditLog: AuditLogService;
  authenticate: RequestHandler;
  requireRole: (...roles: UserRole[]) => RequestHandler;
}): Router {
  const router = Router();
  const { notificationsService, auditLog, authenticate, requireRole } = params;

  router.get(
    '/notifications',
    authenticate,
    validateRequest({ query: listNotificationsQuerySchema }),
    asyncHandler(async (req, res) => {
      const { page, limit, unreadOnly } = req.query as unknown as z.infer<
        typeof listNotificationsQuerySchema
      >;
      const data = await notificationsService.listForUser(req.auth!.userId, page, limit, unreadOnly);
      sendSuccess(res, data);
    })
  );

  router.post(
    '/notifications/read-all',
    authenticate,
    asyncHandler(async (req, res) => {
      const result = await notificationsService.markAllAsRead(req.auth!.userId);
      sendSuccess(res, result);
    })
  );

  router.patch(
    '/notifications/:id/read',
    authenticate,
    validateRequest({ params: notificationIdParamSchema }),
    asyncHandler(async (req, res) => {
      const updated = await notificationsService.markAsRead(
        req.auth!.userId,
        String(req.params.id)
      );
      sendSuccess(res, updated);
    })
  );

  router.get(
    '/notifications/preferences',
    authenticate,
    asyncHandler(async (req, res) => {
      const prefs = await notificationsService.getPreferences(req.auth!.userId);
      sendSuccess(res, prefs);
    })
  );

  router.put(
    '/notifications/preferences',
    authenticate,
    validateRequest({ body: updatePreferencesBodySchema }),
    asyncHandler(async (req, res) => {
      const prefs = await notificationsService.updatePreferences(req.auth!.userId, req.body);
      sendSuccess(res, prefs);
    })
  );

  router.post(
    '/notifications/device-tokens',
    authenticate,
    validateRequest({ body: registerDeviceTokenBodySchema }),
    asyncHandler(async (req, res) => {
      const tokenRecord = await notificationsService.registerDeviceToken(req.auth!.userId, req.body);
      sendSuccess(res, tokenRecord, 201);
    })
  );

  router.post(
    '/admin/notifications/broadcast',
    authenticate,
    requireRole(UserRole.ADMIN),
    validateRequest({ body: adminBroadcastBodySchema }),
    asyncHandler(async (req, res) => {
      const result = await notificationsService.broadcastToRole(req.body);
      await auditLog.record({
        actorUserId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'ADMIN_NOTIFICATION_BROADCAST',
        entityType: 'Notification',
        entityId: req.auth!.userId,
        metadata: { targetRole: req.body.targetRole ?? 'ALL', recipientCount: result.recipientCount },
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      sendSuccess(res, result, 201);
    })
  );

  return router;
}
