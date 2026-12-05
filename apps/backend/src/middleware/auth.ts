import { ErrorCode } from '@carebridge/shared-types';
import { AccountStatus, AssociateVerificationStatus, type PrismaClient, type UserRole } from '@prisma/client';
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import { verifyAccessToken } from '../utils/crypto.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import { ACCESS_TOKEN_COOKIE } from './csrf.js';

export function createAuthMiddleware(prisma: PrismaClient) {
  const authenticate: RequestHandler = async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const bearerHeader = req.header('authorization');
      let token: string | undefined;
      let authTransport: 'bearer' | 'cookie' = 'bearer';

      if (bearerHeader?.startsWith('Bearer ')) {
        token = bearerHeader.slice('Bearer '.length).trim();
        authTransport = 'bearer';
      } else if (typeof req.cookies?.[ACCESS_TOKEN_COOKIE] === 'string') {
        token = req.cookies[ACCESS_TOKEN_COOKIE];
        authTransport = 'cookie';
      }

      if (!token) {
        throw new UnauthorizedError('Missing authentication token');
      }

      let claims;
      try {
        claims = verifyAccessToken(token);
      } catch (err) {
        if (err instanceof jwt.TokenExpiredError) {
          throw new UnauthorizedError('Access token expired', ErrorCode.TOKEN_EXPIRED);
        }
        throw new UnauthorizedError('Invalid access token');
      }

      const [session, user] = await Promise.all([
        prisma.userSession.findUnique({
          where: { id: claims.sid },
          select: { id: true, userId: true, isActive: true, revokedAt: true, expiresAt: true },
        }),
        prisma.user.findUnique({
          where: { id: claims.sub },
          select: {
            id: true,
            email: true,
            role: true,
            status: true,
            deletedAt: true,
            customerProfile: { select: { id: true, deletedAt: true } },
            associateProfile: { select: { id: true, deletedAt: true, verificationStatus: true } },
          },
        }),
      ]);

      if (
        !session ||
        session.userId !== claims.sub ||
        !session.isActive ||
        session.revokedAt !== null ||
        session.expiresAt <= new Date()
      ) {
        throw new UnauthorizedError('Session has been revoked or expired');
      }

      if (!user || user.deletedAt !== null || user.status !== AccountStatus.ACTIVE) {
        throw new UnauthorizedError('Account is inactive or suspended');
      }

      req.auth = {
        userId: user.id,
        sessionId: session.id,
        role: user.role,
        email: user.email,
        authTransport,
        customerProfileId:
          user.customerProfile && !user.customerProfile.deletedAt ? user.customerProfile.id : null,
        associateProfileId:
          user.associateProfile && !user.associateProfile.deletedAt ? user.associateProfile.id : null,
      };

      next();
    } catch (error) {
      next(error);
    }
  };

  const requireRole = (...allowedRoles: UserRole[]): RequestHandler => {
    return (req: Request, _res: Response, next: NextFunction) => {
      if (!req.auth) {
        next(new UnauthorizedError('Authentication required'));
        return;
      }
      if (!allowedRoles.includes(req.auth.role)) {
        next(new ForbiddenError(`Role ${req.auth.role} is not authorized for this operation`));
        return;
      }
      next();
    };
  };

  const requireApprovedAssociate: RequestHandler = async (
    req: Request,
    _res: Response,
    next: NextFunction
  ) => {
    try {
      if (!req.auth || !req.auth.associateProfileId) {
        throw new ForbiddenError('Associate profile required');
      }
      const profile = await prisma.associateProfile.findUnique({
        where: { id: req.auth.associateProfileId },
        select: { verificationStatus: true, deletedAt: true },
      });
      if (
        !profile ||
        profile.deletedAt !== null ||
        profile.verificationStatus !== AssociateVerificationStatus.APPROVED
      ) {
        throw new ForbiddenError('Associate verification must be APPROVED before accessing assignments');
      }
      next();
    } catch (error) {
      next(error);
    }
  };

  return { authenticate, requireRole, requireApprovedAssociate };
}
