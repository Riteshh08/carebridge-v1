import { CarePackType, VisitSlotWindow } from '@carebridge/shared-types';
import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
const cycleMonthRegex = /^\d{4}-(0[1-9]|1[0-2])$/;

export const visitScheduleSlotSchema = z.object({
  scheduledDate: z.string().regex(isoDateRegex, 'Date must be in YYYY-MM-DD format'),
  slotWindow: z.nativeEnum(VisitSlotWindow),
});

export const createBookingSchema = z
  .object({
    familyMemberId: z.string().min(8).max(64),
    packType: z.nativeEnum(CarePackType),
    packCycleMonth: z
      .string()
      .regex(cycleMonthRegex, 'packCycleMonth must be in YYYY-MM format')
      .optional(),
    preferredAssociateId: z.string().min(8).max(64).optional().nullable(),
    specialInstructions: z.string().trim().max(500).optional().nullable(),
    visits: z.array(visitScheduleSlotSchema).min(1).max(3),
  })
  .superRefine((data, ctx) => {
    const expectedCount =
      data.packType === CarePackType.SINGLE_VISIT
        ? 1
        : data.packType === CarePackType.MONTHLY_2_VISITS
          ? 2
          : 3;

    if (data.visits.length !== expectedCount) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['visits'],
        message: `${data.packType} requires exactly ${expectedCount} scheduled visit(s)`,
      });
    }

    if (data.packType !== CarePackType.SINGLE_VISIT && !data.packCycleMonth) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['packCycleMonth'],
        message: 'packCycleMonth (YYYY-MM) is required for monthly care packs',
      });
    }

    const uniqueDates = new Set(data.visits.map((v) => v.scheduledDate));
    if (uniqueDates.size !== data.visits.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['visits'],
        message: 'Visits within the same care pack must be on distinct dates',
      });
    }
  });

export const assignAssociateSchema = z.object({
  associateId: z.string().min(8).max(64),
  assignmentNote: z.string().trim().max(300).optional(),
});

export const cancelBookingSchema = z.object({
  reason: z.string().trim().min(3).max(300),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
export type AssignAssociateInput = z.infer<typeof assignAssociateSchema>;
export type CancelBookingInput = z.infer<typeof cancelBookingSchema>;
