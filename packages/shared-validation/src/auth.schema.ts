import { UserRole } from '@carebridge/shared-types';
import { z } from 'zod';
import { indianPhoneSchema } from './common.schema.js';

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must not exceed 72 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/\d/, 'Password must contain at least one digit');

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  phone: indianPhoneSchema,
  password: passwordSchema,
  role: z.enum([UserRole.CUSTOMER, UserRole.ASSOCIATE]),
  city: z.literal('Pune').default('Pune'),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(20, 'Valid refresh token is required'),
});

export const logoutSchema = z.object({
  refreshToken: z.string().min(20).optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RefreshTokenInput = z.infer<typeof refreshTokenSchema>;
