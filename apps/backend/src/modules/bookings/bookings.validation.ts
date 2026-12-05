import { paginationQuerySchema } from '@carebridge/shared-validation';
import { BookingStatus, CarePackType, VisitSlotWindow } from '@prisma/client';
import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
const cycleMonthRegex = /^\d{4}-(0[1-9]|1[0-2])$/;

export const bookingIdParamSchema = z.object({
  id: z.string().uuid('Valid booking UUID is required'),
});

export const createBookingBodySchema = z.object({
  familyMemberId: z.string().uuid(),
  addressId: z.string().uuid(),
  careServiceId: z.string().uuid(),
  carePlanId: z.string().uuid().optional().nullable(),
  packCycleMonth: z.string().regex(cycleMonthRegex).optional().nullable(),
  preferredAssociateId: z.string().uuid().optional().nullable(),
  specialInstructions: z.string().trim().max(500).optional().nullable(),
  visits: z
    .array(
      z.object({
        scheduledDate: z.string().regex(isoDateRegex, 'Date must be YYYY-MM-DD'),
        slotWindow: z.nativeEnum(VisitSlotWindow),
      })
    )
    .min(1)
    .max(3),
});

export const listBookingsQuerySchema = paginationQuerySchema.extend({
  status: z.nativeEnum(BookingStatus).optional(),
  carePackType: z.nativeEnum(CarePackType).optional(),
  familyMemberId: z.string().uuid().optional(),
  packCycleMonth: z.string().regex(cycleMonthRegex).optional(),
});

export const assignBookingBodySchema = z.object({
  associateId: z.string().uuid(),
  expectedVersion: z.number().int().min(1),
  assignmentNote: z.string().trim().max(300).optional().nullable(),
});

export const associateResponseBodySchema = z.object({
  action: z.enum(['ACCEPT', 'REJECT']),
  expectedVersion: z.number().int().min(1),
  reason: z.string().trim().max(300).optional().nullable(),
});

export const cancelBookingBodySchema = z.object({
  expectedVersion: z.number().int().min(1),
  reason: z.string().trim().min(3).max(300),
});

export const markPaymentReceivedBodySchema = z.object({
  expectedVersion: z.number().int().min(1),
  paymentReference: z.string().trim().min(3).max(128).optional(),
});
