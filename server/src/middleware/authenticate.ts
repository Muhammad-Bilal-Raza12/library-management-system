import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole, UserStatus } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/response';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  emailVerifiedAt: Date | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

interface AccessTokenPayload {
  sub: string;
  role: UserRole;
  type: 'access';
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = req.cookies?.access_token as string | undefined;
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required. Please log in.');
    }

    let payload: AccessTokenPayload;
    try {
      payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    } catch {
      throw new AppError(401, 'INVALID_TOKEN', 'Your session has expired. Please log in again.');
    }

    if (payload.type !== 'access' || !payload.sub) {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid authentication token.');
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        status: true,
        emailVerifiedAt: true,
      },
    });

    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Account no longer exists.');
    }

    if (!user.emailVerifiedAt) {
      throw new AppError(
        403,
        'EMAIL_NOT_VERIFIED',
        'Please verify your email address before continuing.',
      );
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export async function optionalAuthenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  const token = req.cookies?.access_token as string | undefined;
  if (!token) {
    return next();
  }
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    if (payload.type === 'access' && payload.sub) {
      const user = await prisma.user.findUnique({
        where: { id: payload.sub },
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          status: true,
          emailVerifiedAt: true,
        },
      });
      if (user && user.emailVerifiedAt) req.user = user;
    }
  } catch {
    // Ignore invalid/expired token on optional routes
  }
  next();
}
