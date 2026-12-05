import { paginationQuerySchema } from '@carebridge/shared-validation';
import { UserRole } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import type { IdorGuardService } from '../../middleware/idorGuards.js';
import { validateRequest } from '../../middleware/validate.js';
import { asyncHandler, sendSuccess } from '../../utils/http.js';
import type { ProfilesService } from './profiles.service.js';
import {
  adminReviewAssociateBodySchema,
  adminReviewDocBodySchema,
  createAddressBodySchema,
  createCarePlanBodySchema,
  createFamilyMemberBodySchema,
  docIdParamSchema,
  listAssociatesQuerySchema,
  registerAssociateDocBodySchema,
  replaceAvailabilityBodySchema,
  updateAddressBodySchema,
  updateAssociateProfileBodySchema,
  updateCarePlanBodySchema,
  updateCustomerProfileSchema,
  updateFamilyMemberBodySchema,
  uuidParamSchema,
} from './profiles.validation.js';

const carePlanQuerySchema = z.object({
  familyMemberId: z.string().uuid().optional(),
});

export function createProfilesRouter(params: {
  profilesService: ProfilesService;
  idorGuards: IdorGuardService;
  authenticate: RequestHandler;
  requireRole: (...roles: UserRole[]) => RequestHandler;
}): Router {
  const router = Router();
  const { profilesService, idorGuards, authenticate, requireRole } = params;

  // --- Customer Profile ---
  router.get(
    '/customer/profile',
    authenticate,
    requireRole(UserRole.CUSTOMER),
    asyncHandler(async (req, res) => {
      const profile = await profilesService.getCustomerProfile(req.auth!);
      sendSuccess(res, profile);
    })
  );

  router.patch(
    '/customer/profile',
    authenticate,
    requireRole(UserRole.CUSTOMER),
    validateRequest({ body: updateCustomerProfileSchema }),
    asyncHandler(async (req, res) => {
      const updated = await profilesService.updateCustomerProfile(req.auth!, req.body);
      sendSuccess(res, updated);
    })
  );

  // --- Family Members ---
  router.get(
    '/family-members',
    authenticate,
    validateRequest({ query: paginationQuerySchema }),
    asyncHandler(async (req, res) => {
      const { page, limit } = req.query as unknown as z.infer<typeof paginationQuerySchema>;
      const data = await profilesService.listFamilyMembers(req.auth!, page, limit);
      sendSuccess(res, data);
    })
  );

  router.post(
    '/family-members',
    authenticate,
    requireRole(UserRole.CUSTOMER),
    validateRequest({ body: createFamilyMemberBodySchema }),
    asyncHandler(async (req, res) => {
      const created = await profilesService.createFamilyMember(req.auth!, req.body, {
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      sendSuccess(res, created, 201);
    })
  );

  router.get(
    '/family-members/:id',
    authenticate,
    validateRequest({ params: uuidParamSchema }),
    asyncHandler(async (req, res) => {
      const member = await idorGuards.assertFamilyMemberAccess(
        req.auth!,
        String(req.params.id),
        'READ'
      );
      sendSuccess(res, member);
    })
  );

  router.patch(
    '/family-members/:id',
    authenticate,
    validateRequest({ params: uuidParamSchema, body: updateFamilyMemberBodySchema }),
    asyncHandler(async (req, res) => {
      const updated = await profilesService.updateFamilyMember(
        req.auth!,
        String(req.params.id),
        req.body,
        { ipAddress: req.ip, requestId: req.requestId }
      );
      sendSuccess(res, updated);
    })
  );

  router.delete(
    '/family-members/:id',
    authenticate,
    validateRequest({ params: uuidParamSchema }),
    asyncHandler(async (req, res) => {
      const result = await profilesService.softDeleteFamilyMember(
        req.auth!,
        String(req.params.id),
        { ipAddress: req.ip, requestId: req.requestId }
      );
      sendSuccess(res, result);
    })
  );

  router.get(
    '/family-members/:id/gap-snapshot',
    authenticate,
    validateRequest({ params: uuidParamSchema }),
    asyncHandler(async (req, res) => {
      const snapshot = await profilesService.getGapSnapshot(req.auth!, String(req.params.id));
      sendSuccess(res, snapshot);
    })
  );

  // --- Customer Addresses ---
  router.get(
    '/addresses',
    authenticate,
    requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
    asyncHandler(async (req, res) => {
      const addresses = await profilesService.listAddresses(req.auth!);
      sendSuccess(res, addresses);
    })
  );

  router.post(
    '/addresses',
    authenticate,
    requireRole(UserRole.CUSTOMER),
    validateRequest({ body: createAddressBodySchema }),
    asyncHandler(async (req, res) => {
      const created = await profilesService.createAddress(req.auth!, req.body);
      sendSuccess(res, created, 201);
    })
  );

  router.patch(
    '/addresses/:id',
    authenticate,
    requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
    validateRequest({ params: uuidParamSchema, body: updateAddressBodySchema }),
    asyncHandler(async (req, res) => {
      const updated = await profilesService.updateAddress(
        req.auth!,
        String(req.params.id),
        req.body
      );
      sendSuccess(res, updated);
    })
  );

  router.delete(
    '/addresses/:id',
    authenticate,
    requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
    validateRequest({ params: uuidParamSchema }),
    asyncHandler(async (req, res) => {
      const result = await profilesService.deleteAddress(req.auth!, String(req.params.id));
      sendSuccess(res, result);
    })
  );

  // --- Care Plans ---
  router.get(
    '/care-plans',
    authenticate,
    validateRequest({ query: carePlanQuerySchema }),
    asyncHandler(async (req, res) => {
      const { familyMemberId } = req.query as unknown as z.infer<typeof carePlanQuerySchema>;
      const plans = await profilesService.listCarePlans(req.auth!, familyMemberId);
      sendSuccess(res, plans);
    })
  );

  router.post(
    '/care-plans',
    authenticate,
    requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
    validateRequest({ body: createCarePlanBodySchema }),
    asyncHandler(async (req, res) => {
      const plan = await profilesService.createCarePlan(req.auth!, req.body);
      sendSuccess(res, plan, 201);
    })
  );

  router.patch(
    '/care-plans/:id',
    authenticate,
    requireRole(UserRole.CUSTOMER, UserRole.ADMIN),
    validateRequest({ params: uuidParamSchema, body: updateCarePlanBodySchema }),
    asyncHandler(async (req, res) => {
      const plan = await profilesService.updateCarePlan(
        req.auth!,
        String(req.params.id),
        req.body
      );
      sendSuccess(res, plan);
    })
  );

  // --- Associate Profile, Documents & Availability ---
  router.get(
    '/associates/me',
    authenticate,
    requireRole(UserRole.ASSOCIATE),
    asyncHandler(async (req, res) => {
      const profile = await profilesService.getAssociateMe(req.auth!);
      sendSuccess(res, profile);
    })
  );

  router.put(
    '/associates/me',
    authenticate,
    requireRole(UserRole.ASSOCIATE),
    validateRequest({ body: updateAssociateProfileBodySchema }),
    asyncHandler(async (req, res) => {
      const updated = await profilesService.updateAssociateMe(req.auth!, req.body);
      sendSuccess(res, updated);
    })
  );

  router.post(
    '/associates/me/documents',
    authenticate,
    requireRole(UserRole.ASSOCIATE),
    validateRequest({ body: registerAssociateDocBodySchema }),
    asyncHandler(async (req, res) => {
      const doc = await profilesService.registerAssociateDocument(req.auth!, req.body, {
        ipAddress: req.ip,
        requestId: req.requestId,
      });
      sendSuccess(res, doc, 201);
    })
  );

  router.put(
    '/associates/me/availability',
    authenticate,
    requireRole(UserRole.ASSOCIATE),
    validateRequest({ body: replaceAvailabilityBodySchema }),
    asyncHandler(async (req, res) => {
      const slots = await profilesService.replaceAssociateAvailability(req.auth!, req.body);
      sendSuccess(res, slots);
    })
  );

  // --- Admin Associate Verification & Directory ---
  router.get(
    '/admin/associates',
    authenticate,
    requireRole(UserRole.ADMIN),
    validateRequest({ query: listAssociatesQuerySchema }),
    asyncHandler(async (req, res) => {
      const query = req.query as unknown as z.infer<typeof listAssociatesQuerySchema>;
      const data = await profilesService.adminListAssociates(query);
      sendSuccess(res, data);
    })
  );

  router.get(
    '/admin/associates/:id',
    authenticate,
    requireRole(UserRole.ADMIN),
    validateRequest({ params: uuidParamSchema }),
    asyncHandler(async (req, res) => {
      const associate = await profilesService.adminGetAssociateById(String(req.params.id));
      sendSuccess(res, associate);
    })
  );

  router.patch(
    '/admin/associates/:id/documents/:docId',
    authenticate,
    requireRole(UserRole.ADMIN),
    validateRequest({ params: docIdParamSchema, body: adminReviewDocBodySchema }),
    asyncHandler(async (req, res) => {
      const doc = await profilesService.adminReviewDocument(
        req.auth!,
        String(req.params.id),
        String(req.params.docId),
        req.body,
        { ipAddress: req.ip, requestId: req.requestId }
      );
      sendSuccess(res, doc);
    })
  );

  router.patch(
    '/admin/associates/:id/verification',
    authenticate,
    requireRole(UserRole.ADMIN),
    validateRequest({ params: uuidParamSchema, body: adminReviewAssociateBodySchema }),
    asyncHandler(async (req, res) => {
      const updated = await profilesService.adminReviewAssociateVerification(
        req.auth!,
        String(req.params.id),
        req.body,
        { ipAddress: req.ip, requestId: req.requestId }
      );
      sendSuccess(res, updated);
    })
  );

  return router;
}
