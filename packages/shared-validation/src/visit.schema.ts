import { MedicationAdherenceStatus } from '@carebridge/shared-types';
import { z } from 'zod';
import { coordinatesSchema } from './common.schema.js';

export const visitCheckInSchema = coordinatesSchema.extend({
  accuracyMeters: z.number().min(0).max(5000).optional(),
  clientTimestamp: z.string().datetime().optional(),
});

export const visitCheckOutSchema = coordinatesSchema.extend({
  handoverNote: z.string().trim().min(10, 'Handover note must be at least 10 characters').max(2000),
  clientTimestamp: z.string().datetime().optional(),
});

export const vitalsReadingInputSchema = z
  .object({
    systolicBp: z.number().int().min(50).max(260).optional().nullable(),
    diastolicBp: z.number().int().min(30).max(160).optional().nullable(),
    heartRateBpm: z.number().int().min(30).max(220).optional().nullable(),
    spo2Percent: z.number().int().min(50).max(100).optional().nullable(),
    temperatureCelsius: z.number().min(32).max(43).optional().nullable(),
    bloodGlucoseMgDl: z.number().min(20).max(700).optional().nullable(),
    weightKg: z.number().min(20).max(250).optional().nullable(),
  })
  .refine(
    (v) =>
      v.systolicBp != null ||
      v.diastolicBp != null ||
      v.heartRateBpm != null ||
      v.spo2Percent != null ||
      v.temperatureCelsius != null ||
      v.bloodGlucoseMgDl != null ||
      v.weightKg != null,
    { message: 'At least one vitals measurement is required' }
  )
  .refine(
    (v) =>
      v.systolicBp == null ||
      v.diastolicBp == null ||
      v.systolicBp > v.diastolicBp,
    { message: 'Systolic BP must be greater than Diastolic BP', path: ['systolicBp'] }
  );

export const medicationAuditItemSchema = z.object({
  medicationItemId: z.string().min(8).max(64),
  adherenceStatus: z.nativeEnum(MedicationAdherenceStatus),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const submitMedicationAuditsSchema = z.object({
  audits: z.array(medicationAuditItemSchema).min(1).max(50),
});

export const reviewCareSummarySchema = z.object({
  summaryText: z.string().trim().min(20).max(4000),
  highlights: z.array(z.string().trim().min(2).max(300)).max(10),
  followUpRecommendations: z.array(z.string().trim().min(2).max(300)).max(10),
  approveAndPublish: z.boolean().default(false),
});

export type VisitCheckInInput = z.infer<typeof visitCheckInSchema>;
export type VisitCheckOutInput = z.infer<typeof visitCheckOutSchema>;
export type VitalsReadingInput = z.infer<typeof vitalsReadingInputSchema>;
export type SubmitMedicationAuditsInput = z.infer<typeof submitMedicationAuditsSchema>;
export type ReviewCareSummaryInput = z.infer<typeof reviewCareSummarySchema>;
