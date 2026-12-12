import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { validate } from '../middleware/validate';
import { loginRateLimiter, passwordResetRateLimiter } from '../middleware/rateLimit';
import {
  cookieConfig,
  loginUser,
  logoutSession,
  refreshSession,
  registerMember,
  requestPasswordReset,
  getUserProfile,
  resetPassword,
} from '../services/auth.service';
import { sendSuccess } from '../utils/response';

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
  email: z.string().trim().email('Enter a valid email address.').max(255),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters.')
    .max(128, 'Password is too long.'),
  phone: z.string().trim().max(30).optional(),
  address: z.string().trim().max(250).optional(),
});

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

const resetPasswordSchema = z.object({
  token: z.string().min(16, 'Reset token is required.'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .max(128, 'Password is too long.'),
});

function setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
  const isProd = env.NODE_ENV === 'production' && env.CLIENT_ORIGIN.startsWith('https://');

  res.cookie('access_token', accessToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    maxAge: cookieConfig.accessMaxAgeMs,
    path: '/',
  });

  res.cookie('refresh_token', refreshToken, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    maxAge: cookieConfig.refreshMaxAgeMs,
    path: '/api/auth',
  });
}

function clearAuthCookies(res: Response): void {
  const isProd = env.NODE_ENV === 'production' && env.CLIENT_ORIGIN.startsWith('https://');

  res.clearCookie('access_token', {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
  });

  res.clearCookie('refresh_token', {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/api/auth',
  });
}

/**
 * @openapi
 * /auth/register:
 *   post:
 *     summary: Register a new library member account
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, email, password]
 *             properties:
 *               name: { type: string }
 *               email: { type: string, format: email }
 *               password: { type: string, minLength: 8 }
 *               phone: { type: string }
 *               address: { type: string }
 *     responses:
 *       201:
 *         description: Member registered and authenticated via httpOnly cookies
 *       400:
 *         description: Validation error
 *       409:
 *         description: Email already exists
 */
router.post(
  '/register',
  validate({ body: registerSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = await registerMember(req.body);
      setAuthCookies(res, session.accessToken, session.refreshToken);
      sendSuccess(res, { user: session.user }, 201);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /auth/login:
 *   post:
 *     summary: Log in with email and password
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, password]
 *             properties:
 *               email: { type: string, format: email }
 *               password: { type: string }
 *     responses:
 *       200:
 *         description: Authenticated and httpOnly session cookies set
 *       401:
 *         description: Invalid credentials
 *       429:
 *         description: Rate limit exceeded
 */
router.post(
  '/login',
  loginRateLimiter,
  validate({ body: loginSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = await loginUser(req.body);
      setAuthCookies(res, session.accessToken, session.refreshToken);
      sendSuccess(res, { user: session.user }, 200);
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /auth/logout:
 *   post:
 *     summary: Log out and revoke the current refresh token
 *     tags: [Auth]
 *     responses:
 *       200:
 *         description: Session cleared
 */
router.post('/logout', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const refreshToken = req.cookies?.refresh_token as string | undefined;
    await logoutSession(refreshToken);
    clearAuthCookies(res);
    sendSuccess(res, { loggedOut: true }, 200);
  } catch (err) {
    next(err);
  }
});

/**
 * @openapi
 * /auth/refresh:
 *   post:
 *     summary: Rotate refresh token and issue a fresh access token cookie
 *     tags: [Auth]
 *     responses:
 *       200:
 *         description: Session refreshed
 *       401:
 *         description: Missing, invalid, or revoked refresh token
 */
router.post('/refresh', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const refreshToken = req.cookies?.refresh_token as string | undefined;
    const session = await refreshSession(refreshToken);
    setAuthCookies(res, session.accessToken, session.refreshToken);
    sendSuccess(res, { user: session.user }, 200);
  } catch (err) {
    next(err);
  }
});

/**
 * @openapi
 * /auth/forgot-password:
 *   post:
 *     summary: Request a one-time password reset email link
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email]
 *             properties:
 *               email: { type: string, format: email }
 *     responses:
 *       200:
 *         description: Reset instructions sent if account exists
 */
router.post(
  '/forgot-password',
  passwordResetRateLimiter,
  validate({ body: forgotPasswordSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await requestPasswordReset(req.body.email);
      sendSuccess(
        res,
        {
          message:
            'If an account exists for that email address, a password reset link has been sent.',
          ...(result.resetToken ? { resetToken: result.resetToken } : {}),
        },
        200,
      );
    } catch (err) {
      next(err);
    }
  },
);

/**
 * @openapi
 * /auth/reset-password:
 *   post:
 *     summary: Reset password using a one-time token
 *     tags: [Auth]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [token, newPassword]
 *             properties:
 *               token: { type: string }
 *               newPassword: { type: string, minLength: 8 }
 *     responses:
 *       200:
 *         description: Password updated and token invalidated
 *       400:
 *         description: Invalid or expired token
 */
router.post(
  '/reset-password',
  validate({ body: resetPasswordSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await resetPassword(req.body);
      clearAuthCookies(res);
      sendSuccess(res, { message: 'Your password has been updated. Please log in.' }, 200);
    } catch (err) {
      next(err);
    }
  },
);

router.get('/session', async (req: Request, res: Response) => {
  const token = req.cookies?.access_token as string | undefined;
  if (!token) {
    sendSuccess(res, { user: null }, 200);
    return;
  }
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as { sub: string };
    const user = await getUserProfile(payload.sub);
    sendSuccess(res, { user }, 200);
  } catch {
    sendSuccess(res, { user: null }, 200);
  }
});

export default router;

