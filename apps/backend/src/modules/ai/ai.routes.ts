import { AiReviewDecision, UserRole } from '@prisma/client';
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { validateRequest } from '../../middleware/validate.js';
import type { AiGovernanceService } from '../../services/ai.service.js';
import { asyncHandler, sendSuccess } from '../../utils/http.js';

const visitIdParamSchema = z.object({
  id: z.string().uuid(),
});

const reviewAiSummaryBodySchema = z.object({
  decision: z.nativeEnum(AiReviewDecision),
  editedText: z.string().trim().min(20).max(4000).optional(),
  highlights: z.array(z.string().trim().min(2).max(300)).max(10).optional(),
  followUpObservations: z.array(z.string().trim().min(2).max(300)).max(10).optional(),
  reviewNotes: z.string().trim().max(500).optional(),
  publishToFamily: z.boolean().default(true),
});

export function createAiRouter(params: {
  aiService: AiGovernanceService;
  authenticate: RequestHandler;
  requireRole: (...roles: UserRole[]) => RequestHandler;
}): Router {
  const router = Router();
  const { aiService, authenticate, requireRole } = params;

  router.post(
    '/visits/:id/ai-summary/generate',
    authenticate,
    requireRole(UserRole.ASSOCIATE, UserRole.ADMIN),
    validateRequest({ params: visitIdParamSchema }),
    asyncHandler(async (req, res) => {
      const result = await aiService.generateVisitSummaryDraft(
        req.auth!,
        String(req.params.id),
        { ipAddress: req.ip, requestId: req.requestId }
      );
      sendSuccess(res, result, 201);
    })
  );

  router.get(
    '/admin/ai-summaries/pending',
    authenticate,
    requireRole(UserRole.ADMIN),
    asyncHandler(async (_req, res) => {
      const queue = await aiService.listPendingReviewQueue();
      sendSuccess(res, queue);
    })
  );

  router.post(
    '/visits/:id/ai-summary/review',
    authenticate,
    requireRole(UserRole.ASSOCIATE, UserRole.ADMIN),
    validateRequest({ params: visitIdParamSchema, body: reviewAiSummaryBodySchema }),
    asyncHandler(async (req, res) => {
      const reviewed = await aiService.reviewAndPublishSummary(
        req.auth!,
        String(req.params.id),
        req.body,
        { ipAddress: req.ip, requestId: req.requestId }
      );
      sendSuccess(res, reviewed);
    })
  );

  return router;
}
