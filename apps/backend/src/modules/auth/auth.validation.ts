import { loginSchema, logoutSchema, refreshTokenSchema, registerSchema } from '@carebridge/shared-validation';
import { z } from 'zod';

export { registerSchema, loginSchema, refreshTokenSchema, logoutSchema };

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email is required'),
});

export const sessionIdParamSchema = z.object({
  sessionId: z.string().uuid('Valid session UUID is required'),
});

export const cookieRefreshSchema = z.object({
  refreshToken: z.string().min(20).optional(),
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
