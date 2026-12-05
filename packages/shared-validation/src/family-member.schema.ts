import { MobilityLevel, SUPPORTED_V1_CITY } from '@carebridge/shared-types';
import { z } from 'zod';
import { coordinatesSchema, indianPhoneSchema, indianPincodeSchema } from './common.schema.js';

export const localEmergencyContactInputSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  relationship: z.string().trim().min(2).max(60),
  phone: indianPhoneSchema,
  alternatePhone: indianPhoneSchema.optional().nullable(),
  addressNote: z.string().trim().max(250).optional().nullable(),
  isPrimary: z.boolean().default(true),
});

export const medicationItemInputSchema = z.object({
  name: z.string().trim().min(2).max(150),
  dosage: z.string().trim().min(1).max(80),
  frequency: z.string().trim().min(1).max(100),
  timingNotes: z.string().trim().max(250).optional().nullable(),
  isActive: z.boolean().default(true),
});

export const createFamilyMemberSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120),
    age: z.number().int().min(50, 'Elderly member must be 50+ years old').max(120),
    gender: z.enum(['MALE', 'FEMALE', 'OTHER']),
    relationshipToCustomer: z.string().trim().min(2).max(60),
    mobilityLevel: z.nativeEnum(MobilityLevel),
    addressLine1: z.string().trim().min(5).max(200),
    addressLine2: z.string().trim().max(200).optional().nullable(),
    locality: z.string().trim().min(2).max(100),
    city: z.literal(SUPPORTED_V1_CITY, {
      errorMap: () => ({ message: 'CareBridge V1 currently operates exclusively in Pune' }),
    }),
    state: z.literal('Maharashtra').default('Maharashtra'),
    pincode: indianPincodeSchema,
    allergies: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
    chronicConditions: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
    preferredLanguage: z.string().trim().min(2).max(40).default('Marathi'),
    preferredAssociateId: z.string().min(8).max(64).optional().nullable(),
    localEmergencyContact: localEmergencyContactInputSchema,
  })
  .merge(coordinatesSchema);

export const updateFamilyMemberSchema = createFamilyMemberSchema
  .omit({ localEmergencyContact: true })
  .partial();

export type LocalEmergencyContactInput = z.infer<typeof localEmergencyContactInputSchema>;
export type MedicationItemInput = z.infer<typeof medicationItemInputSchema>;
export type CreateFamilyMemberInput = z.infer<typeof createFamilyMemberSchema>;
export type UpdateFamilyMemberInput = z.infer<typeof updateFamilyMemberSchema>;
