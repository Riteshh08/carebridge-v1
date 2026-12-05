import crypto from 'node:crypto';
import type { AuthSessionDto, AuthUserDto } from '@carebridge/shared-types';
import type { LoginInput, RegisterInput } from '@carebridge/shared-validation';
import { AccountStatus, type PrismaClient, UserRole } from '@prisma/client';
import { env } from '../../config/env.js';
import type { AuditLogService } from '../../services/auditLog.service.js';
import type { AuthContext } from '../../types/express.d.js';
import {
  generateOpaqueToken,
  hashPassword,
  hashTokenSha256,
  signAccessToken,
  verifyPassword,
} from '../../utils/crypto.js';
import { ConflictError, ForbiddenError, NotFoundError, UnauthorizedError } from '../../utils/errors.js';

export interface SessionClientMeta {
  deviceInfo?: string;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
}

function toAuthUserDto(user: {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  role: UserRole;
  status: AccountStatus;
  city: string;
  createdAt: Date;
}): AuthUserDto {
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    fullName: user.fullName,
    role: user.role as AuthUserDto['role'],
    status: user.status as AuthUserDto['status'],
    city: user.city,
    createdAt: user.createdAt.toISOString(),
  };
}

export class AuthService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly auditLog: AuditLogService
  ) {}

  async register(input: RegisterInput, meta: SessionClientMeta): Promise<AuthSessionDto> {
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: input.email }, { phone: input.phone }],
      },
      select: { id: true, email: true, phone: true },
    });

    if (existing) {
      throw new ConflictError('An account with this email or phone number already exists');
    }

    const passwordHash = await hashPassword(input.password);
    const refreshRaw = generateOpaqueToken(48);
    const refreshHash = hashTokenSha256(refreshRaw);
    const sessionExpiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 86400 * 1000);
    const familyId = crypto.randomUUID();

    const result = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: input.email,
          phone: input.phone,
          fullName: input.fullName,
          passwordHash,
          role: input.role as UserRole,
          status: AccountStatus.ACTIVE,
          city: input.city,
        },
      });

      if (user.role === UserRole.CUSTOMER) {
        await tx.customerProfile.create({
          data: {
            userId: user.id,
            billingName: user.fullName,
          },
        });
      } else if (user.role === UserRole.ASSOCIATE) {
        await tx.associateProfile.create({
          data: {
            userId: user.id,
            preferredAreas: [],
            languagesSpoken: ['Marathi', 'Hindi'],
            specializations: [],
          },
        });
      }

      await tx.notificationPreference.create({
        data: { userId: user.id },
      });

      await tx.consentRecord.create({
        data: {
          userId: user.id,
          consentType: 'TERMS_AND_PRIVACY',
          version: 'v1.0',
          accepted: true,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ?? null,
        },
      });

      const session = await tx.userSession.create({
        data: {
          userId: user.id,
          deviceInfo: meta.deviceInfo ?? null,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ?? null,
          expiresAt: sessionExpiresAt,
        },
      });

      await tx.refreshToken.create({
        data: {
          userId: user.id,
          sessionId: session.id,
          tokenHash: refreshHash,
          familyId,
          expiresAt: sessionExpiresAt,
        },
      });

      await this.auditLog.record(
        {
          actorUserId: user.id,
          actorRole: user.role,
          action: 'AUTH_REGISTER',
          entityType: 'User',
          entityId: user.id,
          metadata: { role: user.role, city: user.city },
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );

      return { user, session };
    });

    const accessToken = signAccessToken({
      sub: result.user.id,
      sid: result.session.id,
      role: result.user.role,
      email: result.user.email,
    });

    return {
      user: toAuthUserDto(result.user),
      tokens: {
        accessToken,
        refreshToken: refreshRaw,
        expiresInSeconds: env.JWT_ACCESS_EXPIRES_SECONDS,
      },
    };
  }

  async login(input: LoginInput, meta: SessionClientMeta): Promise<AuthSessionDto> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
    });

    if (!user || user.deletedAt !== null) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const passwordMatches = await verifyPassword(user.passwordHash, input.password);
    if (!passwordMatches) {
      await this.auditLog.record({
        actorUserId: user.id,
        actorRole: user.role,
        action: 'AUTH_LOGIN_FAILED',
        entityType: 'User',
        entityId: user.id,
        ipAddress: meta.ipAddress,
        requestId: meta.requestId,
      });
      throw new UnauthorizedError('Invalid email or password');
    }

    if (user.status !== AccountStatus.ACTIVE) {
      throw new ForbiddenError('Account is suspended or deactivated');
    }

    const refreshRaw = generateOpaqueToken(48);
    const refreshHash = hashTokenSha256(refreshRaw);
    const sessionExpiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 86400 * 1000);
    const familyId = crypto.randomUUID();

    const session = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
      });

      const createdSession = await tx.userSession.create({
        data: {
          userId: user.id,
          deviceInfo: meta.deviceInfo ?? null,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent ?? null,
          expiresAt: sessionExpiresAt,
        },
      });

      await tx.refreshToken.create({
        data: {
          userId: user.id,
          sessionId: createdSession.id,
          tokenHash: refreshHash,
          familyId,
          expiresAt: sessionExpiresAt,
        },
      });

      await this.auditLog.record(
        {
          actorUserId: user.id,
          actorRole: user.role,
          action: 'AUTH_LOGIN_SUCCESS',
          entityType: 'UserSession',
          entityId: createdSession.id,
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );

      return createdSession;
    });

    const accessToken = signAccessToken({
      sub: user.id,
      sid: session.id,
      role: user.role,
      email: user.email,
    });

    return {
      user: toAuthUserDto(user),
      tokens: {
        accessToken,
        refreshToken: refreshRaw,
        expiresInSeconds: env.JWT_ACCESS_EXPIRES_SECONDS,
      },
    };
  }

  /**
   * Rotates a refresh token. If an already-revoked refresh token is presented (reuse detected),
   * the entire token family and backing UserSession are immediately revoked.
   */
  async refreshSession(
    rawRefreshToken: string,
    meta: SessionClientMeta
  ): Promise<{ tokens: AuthSessionDto['tokens']; user: AuthUserDto }> {
    const tokenHash = hashTokenSha256(rawRefreshToken);

    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: true,
        session: true,
      },
    });

    if (!existing) {
      throw new UnauthorizedError('Invalid refresh token');
    }

    // Reuse detection: revoked token re-submitted -> compromise assumed
    if (existing.revokedAt !== null) {
      await this.prisma.$transaction(async (tx) => {
        const now = new Date();
        await tx.refreshToken.updateMany({
          where: { familyId: existing.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        if (existing.sessionId) {
          await tx.userSession.updateMany({
            where: { id: existing.sessionId, isActive: true },
            data: { isActive: false, revokedAt: now },
          });
        }
        await this.auditLog.record(
          {
            actorUserId: existing.userId,
            actorRole: existing.user.role,
            action: 'REFRESH_TOKEN_REUSE_DETECTED',
            entityType: 'RefreshToken',
            entityId: existing.id,
            metadata: { familyId: existing.familyId, sessionId: existing.sessionId },
            ipAddress: meta.ipAddress,
            requestId: meta.requestId,
          },
          tx
        );
      });
      throw new UnauthorizedError('Refresh token reuse detected. Session revoked.');
    }

    if (
      existing.expiresAt <= new Date() ||
      !existing.session ||
      !existing.session.isActive ||
      existing.session.revokedAt !== null ||
      existing.session.expiresAt <= new Date()
    ) {
      throw new UnauthorizedError('Refresh token or session has expired');
    }

    if (existing.user.deletedAt !== null || existing.user.status !== AccountStatus.ACTIVE) {
      throw new UnauthorizedError('Account is inactive');
    }

    const nextRefreshRaw = generateOpaqueToken(48);
    const nextRefreshHash = hashTokenSha256(nextRefreshRaw);
    const nextExpiresAt = new Date(Date.now() + env.JWT_REFRESH_EXPIRES_DAYS * 86400 * 1000);
    const nextTokenId = crypto.randomUUID();

    await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.create({
        data: {
          id: nextTokenId,
          userId: existing.userId,
          sessionId: existing.sessionId,
          tokenHash: nextRefreshHash,
          familyId: existing.familyId,
          expiresAt: nextExpiresAt,
        },
      });

      await tx.refreshToken.update({
        where: { id: existing.id },
        data: {
          revokedAt: new Date(),
          replacedByTokenId: nextTokenId,
        },
      });
    });

    const accessToken = signAccessToken({
      sub: existing.user.id,
      sid: existing.session.id,
      role: existing.user.role,
      email: existing.user.email,
    });

    return {
      user: toAuthUserDto(existing.user),
      tokens: {
        accessToken,
        refreshToken: nextRefreshRaw,
        expiresInSeconds: env.JWT_ACCESS_EXPIRES_SECONDS,
      },
    };
  }

  async logout(auth: AuthContext, meta: SessionClientMeta): Promise<void> {
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.userSession.updateMany({
        where: { id: auth.sessionId, userId: auth.userId, isActive: true },
        data: { isActive: false, revokedAt: now },
      });

      await tx.refreshToken.updateMany({
        where: { sessionId: auth.sessionId, revokedAt: null },
        data: { revokedAt: now },
      });

      await this.auditLog.record(
        {
          actorUserId: auth.userId,
          actorRole: auth.role,
          action: 'AUTH_LOGOUT',
          entityType: 'UserSession',
          entityId: auth.sessionId,
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );
    });
  }

  async forgotPassword(email: string, meta: SessionClientMeta): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, role: true, deletedAt: true },
    });

    if (user && user.deletedAt === null) {
      await this.auditLog.record({
        actorUserId: user.id,
        actorRole: user.role,
        action: 'AUTH_PASSWORD_RESET_REQUESTED',
        entityType: 'User',
        entityId: user.id,
        ipAddress: meta.ipAddress,
        requestId: meta.requestId,
      });
    }

    return {
      message: 'If an active account matches that email, password reset instructions have been queued.',
    };
  }

  async getMe(userId: string): Promise<AuthUserDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user || user.deletedAt !== null) {
      throw new NotFoundError('User not found');
    }
    return toAuthUserDto(user);
  }

  async listUserSessions(userId: string) {
    return this.prisma.userSession.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        deviceInfo: true,
        ipAddress: true,
        userAgent: true,
        isActive: true,
        expiresAt: true,
        revokedAt: true,
        createdAt: true,
      },
    });
  }

  async revokeSession(
    auth: AuthContext,
    targetSessionId: string,
    meta: SessionClientMeta
  ): Promise<void> {
    const session = await this.prisma.userSession.findUnique({
      where: { id: targetSessionId },
    });

    if (!session) {
      throw new NotFoundError('Session not found');
    }

    if (auth.role !== UserRole.ADMIN && session.userId !== auth.userId) {
      throw new ForbiddenError('You can only revoke your own active sessions');
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.userSession.update({
        where: { id: targetSessionId },
        data: { isActive: false, revokedAt: now },
      });

      await tx.refreshToken.updateMany({
        where: { sessionId: targetSessionId, revokedAt: null },
        data: { revokedAt: now },
      });

      await this.auditLog.record(
        {
          actorUserId: auth.userId,
          actorRole: auth.role,
          action: 'SESSION_REVOKED',
          entityType: 'UserSession',
          entityId: targetSessionId,
          metadata: { targetUserId: session.userId },
          ipAddress: meta.ipAddress,
          requestId: meta.requestId,
        },
        tx
      );
    });
  }
}
