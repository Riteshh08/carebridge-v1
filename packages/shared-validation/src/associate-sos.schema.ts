import {
  AssociateVerificationStatus,
  SosSeverity,
  SosStatus,
  SUPPORTED_V1_CITY,
  VerificationDocumentType,
} from '@carebridge/shared-types';
import { z } from 'zod';
import { coordinatesSchema } from './common.schema.js';

export const updateAssociateProfileSchema = z.object({
  city: z.literal(SUPPORTED_V1_CITY).default(SUPPORTED_V1_CITY),
  serviceZones: z.array(z.string().trim().min(2).max(80)).min(1).max(15),
  languages: z.array(z.string().trim().min(2).max(40)).min(1).max(10),
  yearsExperience: z.number().int().min(0).max(50),
  isAvailable: z.boolean().optional(),
});

export const requestVerificationUploadUrlSchema = z.object({
  docType: z.nativeEnum(VerificationDocumentType),
  contentType: z.enum(['image/jpeg', 'image/png', 'application/pdf']),
  fileSizeBytes: z.number().int().min(1024).max(10 * 1024 * 1024),
});

export const registerVerificationDocSchema = z.object({
  docType: z.nativeEnum(VerificationDocumentType),
  storageKey: z.string().trim().min(10).max(300),
});

export const adminReviewAssociateSchema = z.object({
  verificationStatus: z.nativeEnum(AssociateVerificationStatus),
  policeVerificationRef: z.string().trim().min(3).max(100).optional(),
  reviewNotes: z.string().trim().max(500).optional(),
});

export const triggerSosSchema = z
  .object({
    familyMemberId: z.string().min(8).max(64),
    visitId: z.string().min(8).max(64).optional().nullable(),
    severity: z.nativeEnum(SosSeverity).default(SosSeverity.CRITICAL),
    reason: z.string().trim().min(3).max(500),
  })
  .merge(coordinatesSchema.partial());

export const resolveSosSchema = z.object({
  status: z.enum([SosStatus.RESOLVED, SosStatus.FALSE_ALARM]),
  resolutionNotes: z.string().trim().min(5).max(1000),
});

export type UpdateAssociateProfileInput = z.infer<typeof updateAssociateProfileSchema>;
export type RequestVerificationUploadUrlInput = z.infer<typeof requestVerificationUploadUrlSchema>;
export type RegisterVerificationDocInput = z.infer<typeof registerVerificationDocSchema>;
export type AdminReviewAssociateInput = z.infer<typeof adminReviewAssociateSchema>;
export type TriggerSosInput = z.infer<typeof triggerSosSchema>;
export type ResolveSosInput = z.infer<typeof resolveSosSchema>;
