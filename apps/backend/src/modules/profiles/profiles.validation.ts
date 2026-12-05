import { SUPPORTED_V1_CITY } from '@carebridge/shared-types';
import {
  coordinatesSchema,
  indianPhoneSchema,
  indianPincodeSchema,
  paginationQuerySchema,
} from '@carebridge/shared-validation';
import {
  AssociateVerificationStatus,
  CarePlanStatus,
  DocumentReviewStatus,
  Gender,
  MobilityLevel,
  VerificationDocumentType,
} from '@prisma/client';
import { z } from 'zod';

export const uuidParamSchema = z.object({
  id: z.string().uuid('Valid UUID is required'),
});

export const docIdParamSchema = z.object({
  id: z.string().uuid('Valid associate UUID is required'),
  docId: z.string().uuid('Valid document UUID is required'),
});

export const updateCustomerProfileSchema = z.object({
  emergencyAlternatePhone: indianPhoneSchema.optional().nullable(),
  billingName: z.string().trim().min(2).max(150).optional().nullable(),
  billingGstin: z.string().trim().max(20).optional().nullable(),
  preferredLanguage: z.string().trim().min(2).max(40).optional(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const createAddressBodySchema = z
  .object({
    familyMemberId: z.string().uuid().optional().nullable(),
    label: z.string().trim().min(2).max(60).default('Parent Residence'),
    addressLine1: z.string().trim().min(5).max(200),
    addressLine2: z.string().trim().max(200).optional().nullable(),
    locality: z.string().trim().min(2).max(100),
    city: z.literal(SUPPORTED_V1_CITY, {
      errorMap: () => ({ message: 'CareBridge V1 currently operates exclusively in Pune' }),
    }),
    state: z.literal('Maharashtra').default('Maharashtra'),
    pincode: indianPincodeSchema,
    accessNotes: z.string().trim().max(500).optional().nullable(),
    isPrimary: z.boolean().default(true),
  })
  .merge(coordinatesSchema);

export const updateAddressBodySchema = createAddressBodySchema.partial();

export const createFamilyMemberBodySchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  age: z.number().int().min(50).max(120),
  gender: z.nativeEnum(Gender),
  relationshipToCustomer: z.string().trim().min(2).max(60),
  mobilityLevel: z.nativeEnum(MobilityLevel).default(MobilityLevel.ASSISTED),
  localEmergencyContactName: z.string().trim().min(2).max(120),
  localEmergencyContactPhone: indianPhoneSchema,
  localEmergencyContactRelation: z.string().trim().max(60).optional().nullable(),
  primaryPhysicianName: z.string().trim().max(120).optional().nullable(),
  primaryPhysicianPhone: indianPhoneSchema.optional().nullable(),
  medicalConditionsSummary: z.string().trim().max(2000).optional().nullable(),
  allergies: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
  preferredLanguage: z.string().trim().min(2).max(40).default('Marathi'),
  preferredAssociateId: z.string().uuid().optional().nullable(),
  primaryAddress: createAddressBodySchema.omit({ familyMemberId: true }).optional(),
});

export const updateFamilyMemberBodySchema = createFamilyMemberBodySchema
  .omit({ primaryAddress: true })
  .partial();

export const carePlanTaskInputSchema = z.object({
  title: z.string().trim().min(2).max(150),
  instructions: z.string().trim().max(1000).optional().nullable(),
  category: z.string().trim().min(2).max(48).default('WELLNESS'),
  isMandatory: z.boolean().default(true),
  sortOrder: z.number().int().min(0).default(0),
});

export const createCarePlanBodySchema = z.object({
  familyMemberId: z.string().uuid(),
  careServiceId: z.string().uuid(),
  title: z.string().trim().min(3).max(150),
  goalsSummary: z.string().trim().max(2000).optional().nullable(),
  scheduleNotes: z.string().trim().max(1000).optional().nullable(),
  scheduledMedications: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(150),
        dosage: z.string().trim().min(1).max(80),
        schedule: z.string().trim().min(1).max(100),
      })
    )
    .max(50)
    .optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  tasks: z.array(carePlanTaskInputSchema).min(1).max(20),
});

export const updateCarePlanBodySchema = z.object({
  title: z.string().trim().min(3).max(150).optional(),
  goalsSummary: z.string().trim().max(2000).optional().nullable(),
  scheduleNotes: z.string().trim().max(1000).optional().nullable(),
  status: z.nativeEnum(CarePlanStatus).optional(),
  scheduledMedications: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(150),
        dosage: z.string().trim().min(1).max(80),
        schedule: z.string().trim().min(1).max(100),
      })
    )
    .max(50)
    .optional(),
});

export const updateAssociateProfileBodySchema = z.object({
  preferredAreas: z.array(z.string().trim().min(2).max(80)).min(1).max(20),
  languagesSpoken: z.array(z.string().trim().min(2).max(40)).min(1).max(10),
  specializations: z.array(z.string().trim().min(2).max(80)).max(15).default([]),
  yearsExperience: z.number().int().min(0).max(50),
  bio: z.string().trim().max(1000).optional().nullable(),
  isAvailableForWork: z.boolean().optional(),
});

export const registerAssociateDocBodySchema = z.object({
  docType: z.nativeEnum(VerificationDocumentType),
  storageKey: z.string().trim().min(10).max(300),
  mimeType: z.enum(['image/jpeg', 'image/png', 'application/pdf']),
  fileSizeBytes: z.number().int().min(1).max(10 * 1024 * 1024),
});

export const availabilitySlotSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6).optional().nullable(),
  overrideDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().nullable(),
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  isAvailable: z.boolean().default(true),
  note: z.string().trim().max(200).optional().nullable(),
});

export const replaceAvailabilityBodySchema = z.object({
  slots: z.array(availabilitySlotSchema).max(40),
});

export const listAssociatesQuerySchema = paginationQuerySchema.extend({
  verificationStatus: z.nativeEnum(AssociateVerificationStatus).optional(),
  area: z.string().trim().max(80).optional(),
  isAvailableForWork: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

export const adminReviewDocBodySchema = z.object({
  status: z.enum([DocumentReviewStatus.VERIFIED, DocumentReviewStatus.REJECTED]),
  rejectionReason: z.string().trim().max(300).optional().nullable(),
});

export const adminReviewAssociateBodySchema = z.object({
  verificationStatus: z.nativeEnum(AssociateVerificationStatus),
  policeClearanceRef: z.string().trim().max(100).optional().nullable(),
  reviewNotes: z.string().trim().max(1000).optional().nullable(),
});
