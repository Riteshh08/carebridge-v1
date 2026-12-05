import {
  coordinatesSchema,
  paginationQuerySchema,
  vitalsReadingInputSchema,
} from '@carebridge/shared-validation';
import { MedicationIntakeStatus, VisitLocationEventType, VisitStatus } from '@prisma/client';
import { z } from 'zod';

export const visitIdParamSchema = z.object({
  id: z.string().uuid('Valid visit UUID is required'),
});

export const visitTaskParamSchema = z.object({
  id: z.string().uuid('Valid visit UUID is required'),
  taskId: z.string().uuid('Valid task UUID is required'),
});

export const listVisitsQuerySchema = paginationQuerySchema.extend({
  status: z.nativeEnum(VisitStatus).optional(),
  familyMemberId: z.string().uuid().optional(),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export const checkInVisitBodySchema = coordinatesSchema.extend({
  expectedVersion: z.number().int().min(1),
  accuracyMeters: z.number().min(0).max(5000).optional(),
});

export const checkOutVisitBodySchema = coordinatesSchema.extend({
  expectedVersion: z.number().int().min(1),
  accuracyMeters: z.number().min(0).max(5000).optional(),
  handoverNoteForNext: z
    .string()
    .trim()
    .min(10, 'Handover note for next visit must be at least 10 characters')
    .max(2000),
});

export const adminGeofenceOverrideBodySchema = coordinatesSchema.extend({
  eventType: z.enum([VisitLocationEventType.CHECK_IN, VisitLocationEventType.CHECK_OUT]),
  expectedVersion: z.number().int().min(1),
  overrideReason: z.string().trim().min(5).max(300),
  handoverNoteForNext: z.string().trim().min(10).max(2000).optional(),
});

export const updateVisitTaskBodySchema = z.object({
  isCompleted: z.boolean(),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const recordVitalsBodySchema = vitalsReadingInputSchema.and(
  z.object({
    notes: z.string().trim().max(300).optional().nullable(),
  })
);

export const recordMedicationBodySchema = z.object({
  medicationName: z.string().trim().min(1).max(150),
  dosageLabel: z.string().trim().min(1).max(80),
  scheduledTimeLabel: z.string().trim().max(60).optional().nullable(),
  status: z.nativeEnum(MedicationIntakeStatus),
  documentationNote: z.string().trim().max(300).optional().nullable(),
});

export const addVisitNoteBodySchema = z.object({
  category: z.string().trim().min(2).max(48).default('OBSERVATION'),
  content: z.string().trim().min(3).max(2000),
});

export const registerVisitPhotoBodySchema = z.object({
  storageKey: z.string().trim().min(10).max(300),
  caption: z.string().trim().max(200).optional().nullable(),
});
