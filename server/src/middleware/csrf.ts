import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { AppError } from '../utils/response';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function normalizeOrigin(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

/**
 * CSRF protection for cookie-based auth:
 * On state-changing requests, if an Origin or Referer header is present,
 * verify it matches one of the configured allowed origins (CLIENT_ORIGIN / APP_URL / ALLOWED_ORIGINS).
 * Requests from non-browser clients (no Origin/Referer) are allowed only if no browser cross-site mismatch exists.
 */
export function csrfOriginCheck(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const origin = req.headers.origin;
  const referer = req.headers.referer;

  if (origin && !env.ALLOWED_ORIGINS_LIST.includes(normalizeOrigin(origin))) {
    return next(new AppError(403, 'CSRF_ORIGIN_MISMATCH', 'Cross-origin request rejected.'));
  }

  if (!origin && referer) {
    try {
      const refOrigin = normalizeOrigin(new URL(referer).origin);
      if (!env.ALLOWED_ORIGINS_LIST.includes(refOrigin)) {
        return next(new AppError(403, 'CSRF_ORIGIN_MISMATCH', 'Cross-origin request rejected.'));
      }
    } catch {
      return next(new AppError(403, 'CSRF_ORIGIN_MISMATCH', 'Invalid request referer.'));
    }
  }

  next();
}
