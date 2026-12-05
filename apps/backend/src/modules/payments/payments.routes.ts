import { paginationQuerySchema } from '@carebridge/shared-validation';
import { UserRole } from '@prisma/client';
import { Router, type Request, type RequestHandler } from 'express';
import { z } from 'zod';
import { validateRequest } from '../../middleware/validate.js';
import { asyncHandler, sendSuccess } from '../../utils/http.js';
import type { PaymentsService } from './payments.service.js';

const uuidParamSchema = z.object({
  id: z.string().uuid(),
});

const createOrderBodySchema = z
  .object({
    bookingId: z.string().uuid().optional(),
    recurrenceGroupId: z.string().uuid().optional(),
    idempotencyKey: z.string().trim().min(8).max(128),
  })
  .refine((v) => Boolean(v.bookingId || v.recurrenceGroupId), {
    message: 'Either bookingId or recurrenceGroupId is required',
  });

const refundBodySchema = z.object({
  amount: z.number().positive().max(200000),
  reason: z.string().trim().min(5).max(300),
});

export function createPaymentsRouter(params: {
  paymentsService: PaymentsService;
  authenticate: RequestHandler;
  requireRole: (...roles: UserRole[]) => RequestHandler;
}): Router {
  const router = Router();
  const { paymentsService, authenticate, requireRole } = params;

  router.post(
    '/payments/orders',
    authenticate,
    requireRole(UserRole.CUSTOMER),
    validateRequest({ body: createOrderBodySchema }),
    asyncHandler(async (req, res) => {
      const result = await paymentsService.createOrder(req.auth!, req.body, {
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      sendSuccess(res, result, 201);
    })
  );

  // Public signed webhook endpoint from Razorpay (verifies HMAC-SHA256)
  router.post(
    '/payments/webhook/razorpay',
    asyncHandler(async (req: Request & { rawBody?: Buffer }, res) => {
      const rawBody = req.rawBody ?? JSON.stringify(req.body);
      const signature = req.header('x-razorpay-signature');
      const result = await paymentsService.handleRazorpayWebhook({
        rawBody,
        signature,
        payload: req.body,
        requestId: req.requestId,
        ipAddress: req.ip,
      });
      sendSuccess(res, result);
    })
  );

  router.post(
    '/payments/:id/sandbox-capture',
    authenticate,
    requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
    validateRequest({ params: uuidParamSchema }),
    asyncHandler(async (req, res) => {
      const result = await paymentsService.sandboxCapture(req.auth!, String(req.params.id), {
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      sendSuccess(res, result);
    })
  );

  router.get(
    '/payments',
    authenticate,
    requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
    validateRequest({ query: paginationQuerySchema }),
    asyncHandler(async (req, res) => {
      const { page, limit } = req.query as unknown as z.infer<typeof paginationQuerySchema>;
      const data = await paymentsService.listPayments(req.auth!, page, limit);
      sendSuccess(res, data);
    })
  );

  router.get(
    '/invoices',
    authenticate,
    requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
    validateRequest({ query: paginationQuerySchema }),
    asyncHandler(async (req, res) => {
      const { page, limit } = req.query as unknown as z.infer<typeof paginationQuerySchema>;
      const data = await paymentsService.listInvoices(req.auth!, page, limit);
      sendSuccess(res, data);
    })
  );

  router.get(
    '/invoices/:id',
    authenticate,
    requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
    validateRequest({ params: uuidParamSchema }),
    asyncHandler(async (req, res) => {
      const invoice = await paymentsService.getInvoiceById(req.auth!, String(req.params.id));
      sendSuccess(res, invoice);
    })
  );

  router.post(
    '/admin/payments/:id/refund',
    authenticate,
    requireRole(UserRole.ADMIN),
    validateRequest({ params: uuidParamSchema, body: refundBodySchema }),
    asyncHandler(async (req, res) => {
      const refund = await paymentsService.initiateRefund(
        req.auth!,
        String(req.params.id),
        req.body,
        { ipAddress: req.ip, requestId: req.requestId }
      );
      sendSuccess(res, refund, 201);
    })
  );

  return router;
}
