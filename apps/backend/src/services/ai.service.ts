import { GoogleGenAI } from '@google/genai';
import {
  AiRequestStatus,
  AiReviewDecision,
  NotificationChannel,
  Prisma,
  type PrismaClient,
  UserRole,
} from '@prisma/client';
import { env } from '../config/env.js';
import type { IdorGuardService } from '../middleware/idorGuards.js';
import type { AuthContext } from '../types/express.d.js';
import { ConflictError, ForbiddenError, NotFoundError } from '../utils/errors.js';
import type { AuditLogService } from './auditLog.service.js';
import type { NotificationsService } from './notifications.service.js';

export const AI_DISCLAIMER_LABEL =
  'AI-assisted summary for family convenience. Not medical advice.';

export interface SanitizeInputContext {
  elderName: string;
  associateName?: string | null;
  handoverNote?: string | null;
  notes?: string[];
  vitalsSummary: string;
  tasksCompleted: string[];
  medicationObservations: string[];
  addressStringsToStrip?: string[];
}

export interface SanitizedAiPayload {
  sanitizedPromptText: string;
  redactionCount: number;
}

export interface AiGeneratedDraft {
  summaryText: string;
  highlights: string[];
  followUpObservations: string[];
  modelUsed: string;
  tokenUsage?: Record<string, unknown>;
}

export interface AiModelClient {
  generateSummaryDraft(sanitizedPrompt: string): Promise<AiGeneratedDraft>;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function replaceNameTokens(text: string, fullName: string, placeholder: string): { text: string; hits: number } {
  let hits = 0;
  let result = text;
  const parts = [
    fullName.trim(),
    ...fullName
      .trim()
      .split(/\s+/)
      .filter((p) => p.length >= 3),
  ];

  // Replace longest matches first so full names are replaced before single tokens
  const uniqueParts = [...new Set(parts)].sort((a, b) => b.length - a.length);
  for (const token of uniqueParts) {
    const regex = new RegExp(`\\b${escapeRegExp(token)}\\b`, 'gi');
    const matches = result.match(regex);
    if (matches) {
      hits += matches.length;
      result = result.replace(regex, placeholder);
    }
  }
  return { text: result, hits };
}

/**
 * Strips all direct PII (names, phone numbers, emails, street addresses/pincodes, DOBs)
 * before sending any care observations to Google Gemini.
 */
export function sanitizeForAi(ctx: SanitizeInputContext): SanitizedAiPayload {
  let redactionCount = 0;

  const scrub = (raw: string): string => {
    let out = raw;

    const elderSub = replaceNameTokens(out, ctx.elderName, '[ELDER]');
    out = elderSub.text;
    redactionCount += elderSub.hits;

    if (ctx.associateName) {
      const assocSub = replaceNameTokens(out, ctx.associateName, '[ASSOCIATE]');
      out = assocSub.text;
      redactionCount += assocSub.hits;
    }

    for (const addrToken of ctx.addressStringsToStrip ?? []) {
      if (addrToken.trim().length >= 3) {
        const re = new RegExp(escapeRegExp(addrToken.trim()), 'gi');
        const m = out.match(re);
        if (m) {
          redactionCount += m.length;
          out = out.replace(re, '[ADDRESS]');
        }
      }
    }

    // Emails
    out = out.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, () => {
      redactionCount += 1;
      return '[EMAIL]';
    });

    // Phone numbers (+91 / 10-digit Indian mobile / spaced numbers)
    out = out.replace(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, () => {
      redactionCount += 1;
      return '[PHONE]';
    });

    // DOB patterns & 6-digit Indian pincodes
    out = out.replace(/\b(?:DOB|Date of Birth)\s*[:=-]?\s*\d{1,4}[-/]\d{1,2}[-/]\d{1,4}\b/gi, () => {
      redactionCount += 1;
      return '[DOB]';
    });
    out = out.replace(/\b[1-9]\d{5}\b/g, () => {
      redactionCount += 1;
      return '[PINCODE]';
    });

    // Flat / Apartment street prefixes
    out = out.replace(/\b(?:Flat|Apt|Apartment|House|Bungalow|Plot)\s*(?:No\.?)?\s*[A-Z0-9-]+\b/gi, () => {
      redactionCount += 1;
      return '[ADDRESS]';
    });

    return out;
  };

  const lines = [
    `Subject: [ELDER] wellness check-in conducted by [ASSOCIATE].`,
    `Tasks Completed: ${ctx.tasksCompleted.map(scrub).join('; ') || 'Standard wellness check'}`,
    `Vitals Recorded: ${scrub(ctx.vitalsSummary)}`,
    `Medication Intake Documentation (non-prescribing): ${ctx.medicationObservations.map(scrub).join('; ') || 'None recorded'}`,
    `Handover Note: ${ctx.handoverNote ? scrub(ctx.handoverNote) : 'None'}`,
    `Visit Notes: ${(ctx.notes ?? []).map(scrub).join(' | ') || 'None'}`,
  ];

  return {
    sanitizedPromptText: lines.join('\n'),
    redactionCount,
  };
}

export class GeminiAiModelClient implements AiModelClient {
  async generateSummaryDraft(sanitizedPrompt: string): Promise<AiGeneratedDraft> {
    if (!env.GEMINI_ENABLED || !env.GEMINI_API_KEY) {
      // Deterministic non-network local fallback when Gemini is not enabled
      return {
        modelUsed: `${env.GEMINI_MODEL} (local-fallback)`,
        summaryText:
          'Routine wellness check-in was completed for [ELDER] by [ASSOCIATE]. Vitals and scheduled medication intake observations were documented for family review. Please review the recorded metrics and handover notes below.',
        highlights: [
          'Wellness visit checklist and scheduled observations documented.',
          'Vitals and medication adherence logged for longitudinal tracking.',
        ],
        followUpObservations: [
          'Review handover notes and refill reminders prior to the next scheduled visit.',
        ],
      };
    }

    const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
    const interaction = await ai.interactions.create({
      model: env.GEMINI_MODEL,
      store: false,
      system_instruction:
        'You summarize eldercare wellness visit observations for family members in warm, clear English. ' +
        'STRICT SAFETY RULES: Never diagnose medical conditions, never prescribe or change medications, ' +
        'never alter care plans, and keep placeholders [ELDER] and [ASSOCIATE] intact.',
      input:
        `Summarize these anonymized visit observations into JSON with keys summaryText, highlights (array), followUpObservations (array):\n\n${sanitizedPrompt}`,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summaryText: { type: 'string' },
            highlights: { type: 'array', items: { type: 'string' } },
            followUpObservations: { type: 'array', items: { type: 'string' } },
          },
          required: ['summaryText', 'highlights', 'followUpObservations'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text ?? '{}') as {
      summaryText?: string;
      highlights?: string[];
      followUpObservations?: string[];
    };

    return {
      modelUsed: env.GEMINI_MODEL,
      summaryText:
        parsed.summaryText ??
        'Wellness check-in observations recorded for family review.',
      highlights: Array.isArray(parsed.highlights) ? parsed.highlights : [],
      followUpObservations: Array.isArray(parsed.followUpObservations)
        ? parsed.followUpObservations
        : [],
    };
  }
}

export class AiGovernanceService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auditLog: AuditLogService,
    private readonly idorGuards: IdorGuardService,
    private readonly notifications: NotificationsService,
    private readonly aiClient: AiModelClient = new GeminiAiModelClient()
  ) {}

  async generateVisitSummaryDraft(
    auth: AuthContext,
    visitId: string,
    meta: { ipAddress?: string; requestId?: string }
  ) {
    if (auth.role === UserRole.CUSTOMER) {
      throw new ForbiddenError('Only assigned associates or admins can generate AI summaries');
    }

    await this.idorGuards.assertVisitAccess(auth, visitId, 'WRITE');

    const visit = await this.prisma.visit.findUnique({
      where: { id: visitId },
      include: {
        familyMember: true,
        associate: { include: { user: { select: { fullName: true } } } },
        booking: { include: { address: true } },
        tasks: true,
        vitalRecords: { orderBy: { recordedAt: 'desc' }, take: 3 },
        medicationRecords: true,
        notes: true,
      },
    });
    if (!visit) throw new NotFoundError('Visit not found');

    const vitalsSummary =
      visit.vitalRecords
        .map(
          (v) =>
            `BP ${v.systolicBp ?? '-'}/${v.diastolicBp ?? '-'} mmHg, HR ${v.heartRateBpm ?? '-'} bpm, SpO2 ${v.spo2Percent ?? '-'}%, Temp ${v.temperatureC ?? '-'}C, Glucose ${v.bloodGlucoseMgDl ?? '-'} mg/dL`
        )
        .join(' | ') || 'No vitals recorded';

    const sanitized = sanitizeForAi({
      elderName: visit.familyMember.fullName,
      associateName: visit.associate?.user.fullName ?? null,
      handoverNote: visit.handoverNoteForNext,
      notes: visit.notes.map((n) => n.content),
      vitalsSummary,
      tasksCompleted: visit.tasks.map(
        (t) => `${t.title} (${t.isCompleted ? 'Completed' : 'Pending'})`
      ),
      medicationObservations: visit.medicationRecords.map(
        (m) => `${m.medicationName} ${m.dosageLabel}: ${m.status} (${m.documentationNote ?? ''})`
      ),
      addressStringsToStrip: [
        visit.booking.address.addressLine1,
        visit.booking.address.addressLine2 ?? '',
        visit.booking.address.locality,
        visit.booking.address.pincode,
      ],
    });

    const startMs = Date.now();
    const draft = await this.aiClient.generateSummaryDraft(sanitized.sanitizedPromptText);
    const latencyMs = Date.now() - startMs;

    return this.prisma.$transaction(async (tx) => {
      const aiReq = await tx.aiRequest.create({
        data: {
          visitId: visit.id,
          requestedById: auth.userId,
          modelName: draft.modelUsed,
          promptTemplateVersion: 'v1.0',
          piiSanitized: true,
          status: AiRequestStatus.SUCCEEDED,
          latencyMs,
          tokenUsageJson: (draft.tokenUsage ?? { redactionCount: sanitized.redactionCount }) as Prisma.InputJsonValue,
        },
      });

      const aiSummary = await tx.aiSummary.upsert({
        where: { visitId: visit.id },
        update: {
          aiRequestId: aiReq.id,
          summaryText: draft.summaryText,
          highlightsJson: draft.highlights as Prisma.InputJsonValue,
          followUpObservationsJson: draft.followUpObservations as Prisma.InputJsonValue,
          disclaimerLabel: AI_DISCLAIMER_LABEL,
          requiresHumanReview: true,
          isPublishedToFamily: false,
          publishedAt: null,
        },
        create: {
          visitId: visit.id,
          aiRequestId: aiReq.id,
          summaryText: draft.summaryText,
          highlightsJson: draft.highlights as Prisma.InputJsonValue,
          followUpObservationsJson: draft.followUpObservations as Prisma.InputJsonValue,
          disclaimerLabel: AI_DISCLAIMER_LABEL,
          requiresHumanReview: true,
          isPublishedToFamily: false,
        },
      });

      await this.auditLog.record(
        {
          actorUserId: auth.userId,
          actorRole: auth.role,
          action: 'AI_SUMMARY_DRAFT_GENERATED',
          entityType: 'AiSummary',
          entityId: aiSummary.id,
          metadata: {
            visitId: visit.id,
            piiSanitized: true,
            redactionCount: sanitized.redactionCount,
          },
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );

      return {
        aiSummary,
        sanitizedPromptPreview: sanitized.sanitizedPromptText,
        redactionCount: sanitized.redactionCount,
      };
    });
  }

  async listPendingReviewQueue() {
    return this.prisma.aiSummary.findMany({
      where: { isPublishedToFamily: false },
      include: {
        visit: {
          include: {
            familyMember: { select: { id: true, fullName: true } },
            associate: { include: { user: { select: { fullName: true } } } },
          },
        },
        reviewRecords: { orderBy: { reviewedAt: 'desc' } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async reviewAndPublishSummary(
    auth: AuthContext,
    visitId: string,
    input: {
      decision: AiReviewDecision;
      editedText?: string;
      highlights?: string[];
      followUpObservations?: string[];
      reviewNotes?: string;
      publishToFamily: boolean;
    },
    meta: { ipAddress?: string; requestId?: string }
  ) {
    if (auth.role === UserRole.CUSTOMER) {
      throw new ForbiddenError('Customers cannot review or publish AI summaries');
    }

    await this.idorGuards.assertVisitAccess(auth, visitId, 'WRITE');

    const summary = await this.prisma.aiSummary.findUnique({
      where: { visitId },
      include: {
        visit: {
          include: {
            familyMember: { select: { fullName: true } },
            booking: {
              include: {
                customer: { select: { userId: true } },
              },
            },
          },
        },
      },
    });
    if (!summary) throw new NotFoundError('AI summary draft not found for this visit');

    if (input.decision === AiReviewDecision.REJECTED && input.publishToFamily) {
      throw new ConflictError('Cannot publish a rejected AI summary to family');
    }

    const finalText =
      input.decision === AiReviewDecision.EDITED_AND_APPROVED && input.editedText
        ? input.editedText
        : summary.summaryText;

    const shouldPublish =
      input.publishToFamily && input.decision !== AiReviewDecision.REJECTED;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.aiReviewRecord.create({
        data: {
          aiSummaryId: summary.id,
          reviewerId: auth.userId,
          reviewerRole: auth.role,
          decision: input.decision,
          originalText: summary.summaryText,
          editedText: input.editedText ?? null,
          reviewNotes: input.reviewNotes ?? null,
        },
      });

      const savedSummary = await tx.aiSummary.update({
        where: { id: summary.id },
        data: {
          summaryText: finalText,
          highlightsJson: input.highlights
            ? (input.highlights as Prisma.InputJsonValue)
            : undefined,
          followUpObservationsJson: input.followUpObservations
            ? (input.followUpObservations as Prisma.InputJsonValue)
            : undefined,
          requiresHumanReview: input.decision === AiReviewDecision.REJECTED,
          isPublishedToFamily: shouldPublish,
          publishedAt: shouldPublish ? new Date() : null,
        },
      });

      if (shouldPublish) {
        await tx.visit.update({
          where: { id: visitId },
          data: {
            summaryReportText: `${finalText}\n\n[${AI_DISCLAIMER_LABEL}]`,
            isReportPublished: true,
            publishedAt: new Date(),
            version: { increment: 1 },
          },
        });
      }

      await this.auditLog.record(
        {
          actorUserId: auth.userId,
          actorRole: auth.role,
          action: shouldPublish ? 'AI_SUMMARY_PUBLISHED' : 'AI_SUMMARY_REVIEWED',
          entityType: 'AiSummary',
          entityId: summary.id,
          metadata: { decision: input.decision, published: shouldPublish },
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );

      return savedSummary;
    });

    if (shouldPublish && summary.visit.booking.customer.userId) {
      await this.notifications.dispatchToUser({
        userId: summary.visit.booking.customer.userId,
        title: `Visit Report Published — ${summary.visit.familyMember.fullName}`,
        body: 'Your CareBridge visit summary and vitals report is now ready to view.',
        type: 'VISIT_SUMMARY_PUBLISHED',
        channel: NotificationChannel.PUSH,
        data: { visitId },
      });
    }

    return updated;
  }
}
