import { z } from 'zod';

/** Accepts +91XXXXXXXXXX or 10-digit Indian mobile numbers starting with 6-9. */
export const indianPhoneSchema = z
  .string()
  .trim()
  .regex(/^(\+91)?[6-9]\d{9}$/, 'Must be a valid Indian mobile number (e.g. +919876543210)')
  .transform((val) => (val.startsWith('+91') ? val : `+91${val}`));

export const indianPincodeSchema = z
  .string()
  .trim()
  .regex(/^[1-9]\d{5}$/, 'Must be a valid 6-digit Indian pincode');

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const uuidParamSchema = z.object({
  id: z.string().min(8).max(64),
});

export const coordinatesSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export type PaginationQueryInput = z.infer<typeof paginationQuerySchema>;
export type CoordinatesInput = z.infer<typeof coordinatesSchema>;
