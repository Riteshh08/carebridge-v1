import crypto from 'node:crypto';
import type { UserRole } from '@prisma/client';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface AccessTokenClaims {
  sub: string;
  sid: string;
  role: UserRole;
  email: string;
  typ: 'access';
}

export async function hashPassword(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

export async function verifyPassword(hash: string, plainPassword: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, plainPassword);
  } catch {
    return false;
  }
}

export function generateOpaqueToken(bytes = 48): string {
  return crypto.randomBytes(bytes).toString('base64url');
}

export function hashTokenSha256(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateCsrfToken(): string {
  return crypto.randomBytes(24).toString('hex');
}

export function signAccessToken(
  claims: Omit<AccessTokenClaims, 'typ'>,
  expiresInSeconds = env.JWT_ACCESS_EXPIRES_SECONDS
): string {
  return jwt.sign({ ...claims, typ: 'access' }, env.JWT_ACCESS_SECRET, {
    expiresIn: expiresInSeconds,
    issuer: 'carebridge-api',
    audience: 'carebridge-clients',
  });
}

export function verifyAccessToken(token: string): AccessTokenClaims {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
    issuer: 'carebridge-api',
    audience: 'carebridge-clients',
  }) as AccessTokenClaims;

  if (decoded.typ !== 'access' || !decoded.sub || !decoded.sid) {
    throw new jwt.JsonWebTokenError('Invalid access token claims');
  }

  return decoded;
}
