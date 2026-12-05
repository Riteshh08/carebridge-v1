import pino from 'pino';
import { env } from './env.js';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers["set-cookie"]',
      '*.password',
      '*.passwordHash',
      '*.refreshToken',
      '*.accessToken',
      '*.tokenHash',
      '*.aadhaar',
    ],
    censor: '[REDACTED]',
  },
  base: {
    service: 'carebridge-backend',
    env: env.NODE_ENV,
  },
});
