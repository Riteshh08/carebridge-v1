import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config({ path: '../../.env' });
dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_PREFIX: z.string().default('/api/v1'),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('mysql://carebridge_app:carebridge_app_dev@localhost:3306/carebridge'),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32)
    .default('dev_only_access_secret_replace_in_production_64_chars_minimum_1234'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32)
    .default('dev_only_refresh_secret_replace_in_production_64_chars_minimum_5678'),
  JWT_ACCESS_EXPIRES_SECONDS: z.coerce.number().int().min(60).default(15 * 60), // 15 minutes
  JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().min(1).default(30), // 30 days
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173,http://localhost:8081,http://localhost:8082'),
  S3_ENDPOINT: z.string().default('http://localhost:9000'),
  S3_REGION: z.string().default('ap-south-1'),
  S3_ACCESS_KEY_ID: z.string().default('carebridge_minio'),
  S3_SECRET_ACCESS_KEY: z.string().default('carebridge_minio_secret'),
  S3_BUCKET: z.string().default('carebridge-private'),
  S3_FORCE_PATH_STYLE: z
    .string()
    .default('true')
    .transform((v) => v === 'true'),
  S3_PRESIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(300).max(900).default(600),
  VISIT_GEOFENCE_RADIUS_METERS: z.coerce.number().int().min(50).max(2000).default(200),
  GEMINI_API_KEY: z.string().default(''),
  GEMINI_MODEL: z.string().default('gemini-4-hydrogen'),
  GEMINI_ENABLED: z
    .string()
    .default('false')
    .transform((v) => v === 'true'),
  RAZORPAY_MODE: z.enum(['sandbox', 'live']).default('sandbox'),
  RAZORPAY_KEY_ID: z.string().default('rzp_test_carebridge_sandbox'),
  RAZORPAY_KEY_SECRET: z.string().default('rzp_test_secret_dev_only'),
  RAZORPAY_WEBHOOK_SECRET: z.string().default('rzp_webhook_secret_dev_only'),
  GST_RATE_PERCENT: z.coerce.number().min(0).max(28).default(18),
  CAREBRIDGE_GSTIN: z.string().default('27AABCC0000A1Z5'),
  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().int().default(1025),
  EMAIL_FROM: z.string().default('CareBridge Ops <no-reply@carebridge.local>'),
  OPS_ESCALATION_PHONE: z.string().default('+910000000000'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DEFAULT_CITY: z.string().default('Pune'),
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(source: Record<string, string | undefined> = process.env): AppEnv {
  const parsed = envSchema.parse(source);
  if (parsed.NODE_ENV === 'production') {
    if (
      parsed.JWT_ACCESS_SECRET.startsWith('dev_only_') ||
      parsed.JWT_REFRESH_SECRET.startsWith('dev_only_')
    ) {
      throw new Error('Production environment requires non-default JWT secrets');
    }
  }
  return parsed;
}

export const env: AppEnv = loadEnv();
