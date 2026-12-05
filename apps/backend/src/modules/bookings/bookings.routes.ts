import { UserRole } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import type { z } from 'zod';
import { validateRequest } from '../../middleware/validate.js';
import { asyncHandler, sendSuccess } from '../../utils/http.js';
import type { BookingsService } from './bookings.service.js';
import {
  assignBookingBodySchema,
  associateResponseBodySchema,
  bookingIdParamSchema,
  cancelBookingBodySchema,
  createBookingBodySchema,
  listBookingsQuerySchema,
  markPaymentReceivedBodySchema,
} from './bookings.validation.js';

export function createBookingsRouter(params: {
  bookingsService: BookingsService;
  authenticate: RequestHandler;
  requireRole: (...roles: UserRole[]) => RequestHandler;
  requireApprovedAssociate: RequestHandler;
}): Router {
  const router = Router();
  const { bookingsService, authenticate, requireRole, requireApprovedAssociate } = params;

  router.post(
    '/bookings',
    authenticate,
    requireRole(UserRole.CUSTOMER),
    validateRequest({ body: createBookingBodySchema }),
    asyncHandler(async (req, res) => {
      const created = await bookingsService.createBookingPack(req.auth!, req.body, {
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      sendSuccess(res, created, 201);
    })
  );

  router.get(
    '/bookings',
    authenticate,
    validateRequest({ query: listBookingsQuerySchema }),
    asyncHandler(async (req, res) => {
      const query = req.query as unknown as z.infer<typeof listBookingsQuerySchema>;
      const data = await bookingsService.listBookings(req.auth!, query);
      sendSuccess(res, data);
    })
  );

  router.get(
    '/bookings/:id',
    authenticate,
    validateRequest({ params: bookingIdParamSchema }),
    asyncHandler(async (req, res) => {
      const booking = await bookingsService.getBookingById(req.auth!, String(req.params.id));
      sendSuccess(res, booking);
    })
  );

  router.post(
    '/bookings/:id/confirm-payment',
    authenticate,
    requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
    validateRequest({ params: bookingIdParamSchema, body: markPaymentReceivedBodySchema }),
    asyncHandler(async (req, res) => {
      const updated = await bookingsService.markPaymentReceived(
        req.auth!,
        String(req.params.id),
        req.body,
        { ipAddress: req.ip, requestId: req.requestId }
      );
      sendSuccess(res, updated);
    })
  );

  router.post(
    '/bookings/:id/cancel',
    authenticate,
    requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
    validateRequest({ params: bookingIdParamSchema, body: cancelBookingBodySchema }),
    asyncHandler(async (req, res) => {
      const updated = await bookingsService.cancelBooking(
        req.auth!,
        String(req.params.id),
        req.body,
        { ipAddress: req.ip, requestId: req.requestId }
      );
      sendSuccess(res, updated);
    })
  );

  router.post(
    '/bookings/:id/associate-response',
    authenticate,
    requireRole(UserRole.ASSOCIATE),
    requireApprovedAssociate,
    validateRequest({ params: bookingIdParamSchema, body: associateResponseBodySchema }),
    asyncHandler(async (req, res) => {
      const updated = await bookingsService.respondAsAssociate(
        req.auth!,
        String(req.params.id),
        req.body,
        { ipAddress: req.ip, requestId: req.requestId }
      );
      sendSuccess(res, updated);
    })
  );

  router.get(
    '/admin/bookings/:id/matching-associates',
    authenticate,
    requireRole(UserRole.ADMIN),
    validateRequest({ params: bookingIdParamSchema }),
    asyncHandler(async (req, res) => {
      const matches = await bookingsService.getMatchingAssociates(String(req.params.id));
      sendSuccess(res, matches);
    })
  );

  router.post(
    '/admin/bookings/:id/assign',
    authenticate,
    requireRole(UserRole.ADMIN),
    validateRequest({ params: bookingIdParamSchema, body: assignBookingBodySchema }),
    asyncHandler(async (req, res) => {
      const assigned = await bookingsService.assignAssociate(
        req.auth!,
        String(req.params.id),
        req.body,
        { ipAddress: req.ip, requestId: req.requestId }
      );
      sendSuccess(res, assigned);
    })
  );

  return router;
}
