import type { UserRole } from '@prisma/client';

export interface AuthContext {
  userId: string;
  sessionId: string;
  role: UserRole;
  email: string;
  authTransport: 'bearer' | 'cookie';
  customerProfileId?: string | null;
  associateProfileId?: string | null;
}

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      auth?: AuthContext;
    }
  }
}
