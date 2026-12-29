import { NextFunction, Request, Response } from 'express';
import { UserRole } from '@prisma/client';
import { verifyAccessToken } from '../lib/crypto';
import { prisma } from '../lib/prisma';

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
  customerId: string | null;
  name: string;
  authMode: 'bearer' | 'cookie';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      requestId?: string;
    }
  }
}

export function extractTokenFromRequest(req: Request): {
  token: string | null;
  authMode: 'bearer' | 'cookie' | null;
} {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, authMode: 'bearer' };
  }

  const cookieToken = req.cookies?.access_token as string | undefined;
  if (cookieToken) {
    return { token: cookieToken, authMode: 'cookie' };
  }

  return { token: null, authMode: null };
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { token, authMode } = extractTokenFromRequest(req);
    if (!token || !authMode) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }

    const decoded = verifyAccessToken(token);
    const dbUser = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        role: true,
        name: true,
        isActive: true,
        customer: { select: { id: true } },
      },
    });

    if (!dbUser || !dbUser.isActive) {
      res.status(401).json({ error: 'Invalid or inactive account' });
      return;
    }

    // Never trust client-supplied role or userId; always use verified DB record.
    req.user = {
      id: dbUser.id,
      role: dbUser.role,
      customerId: dbUser.customer?.id ?? null,
      name: dbUser.name,
      authMode,
    };

    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const { token, authMode } = extractTokenFromRequest(req);
    if (!token || !authMode) {
      next();
      return;
    }

    const decoded = verifyAccessToken(token);
    const dbUser = await prisma.user.findUnique({
      where: { id: decoded.sub },
      select: {
        id: true,
        role: true,
        name: true,
        isActive: true,
        customer: { select: { id: true } },
      },
    });

    if (dbUser && dbUser.isActive) {
      req.user = {
        id: dbUser.id,
        role: dbUser.role,
        customerId: dbUser.customer?.id ?? null,
        name: dbUser.name,
        authMode,
      };
    }
  } catch {
    // Ignore invalid optional auth
  }
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'Forbidden: insufficient permissions' });
      return;
    }
    next();
  };
}
