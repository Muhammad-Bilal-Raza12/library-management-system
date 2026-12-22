import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { validate } from '../middleware/validate';
import {
  loginRateLimiter,
  otpResendRateLimiter,
  otpVerifyRateLimiter,
  passwordResetRateLimiter,
} from '../middleware/rateLimit';
import {
  cookieConfig,
  getUserProfile,
  loginUser,
  logoutSession,
  refreshSession,
  registerMember,
  requestPasswordReset,
  resendEmailOtp,
  resetPassword,
  verifyEmailOtp,
} from '../services/auth.service';
import {
  completeGoogleOAuthCallback,
  OAUTH_STATE_COOKIE_NAME,
  OAUTH_STATE_TTL_MS,
  startGoogleOAuth,
} from '../services/googleAuth.service';
import { AppError, sendSuccess } from '../utils/response';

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

const verifyEmailSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit verification code from your email.'),
});

const resendOtpSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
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

function useSecureCookies(): boolean {
  return env.NODE_ENV === 'production' && env.APP_URL.startsWith('https://');
}

function setAuthCookies(res: Response, accessToken: string, refreshToken: string): void {
  const isProd = useSecureCookies();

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
  const isProd = useSecureCookies();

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

function setOAuthStateCookie(res: Response, token: string): void {
  res.cookie(OAUTH_STATE_COOKIE_NAME, token, {
    httpOnly: true,
    secure: useSecureCookies(),
    sameSite: 'lax',
    maxAge: OAUTH_STATE_TTL_MS,
    path: '/api/auth/google',
  });
}

function clearOAuthStateCookie(res: Response): void {
  res.clearCookie(OAUTH_STATE_COOKIE_NAME, {
    httpOnly: true,
    secure: useSecureCookies(),
    sameSite: 'lax',
    path: '/api/auth/google',
  });
}

router.get('/providers', (_req: Request, res: Response) => {
  sendSuccess(res, { googleEnabled: env.IS_GOOGLE_CONFIGURED }, 200);
});

router.post(
  '/register',
  validate({ body: registerSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await registerMember(req.body);
      // Do not issue session cookies until email OTP is verified
      clearAuthCookies(res);
      sendSuccess(
        res,
        {
          ...result,
          message: result.emailSent
            ? 'We sent a 6-digit verification code to your email. Enter it below to activate your account.'
            : 'Your account was created, but we could not send the verification email right now. Please try resending in a minute.',
        },
        201,
      );
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/verify-email',
  otpVerifyRateLimiter,
  validate({ body: verifyEmailSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const session = await verifyEmailOtp(req.body);
      setAuthCookies(res, session.accessToken, session.refreshToken);
      sendSuccess(res, { user: session.user }, 200);
    } catch (err) {
      next(err);
    }
  },
);

router.post(
  '/resend-otp',
  otpResendRateLimiter,
  validate({ body: resendOtpSchema }),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await resendEmailOtp(req.body.email);
      sendSuccess(res, result, 200);
    } catch (err) {
      next(err);
    }
  },
);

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

router.get('/google', (req: Request, res: Response) => {
  try {
    const { authUrl, stateCookieToken } = startGoogleOAuth(req.query.next);
    setOAuthStateCookie(res, stateCookieToken);
    res.redirect(authUrl);
  } catch (err) {
    const code = err instanceof AppError ? err.code.toLowerCase() : 'google_failed';
    res.redirect(`${env.APP_URL}/login?error=${encodeURIComponent(code)}`);
  }
});

router.get('/google/callback', async (req: Request, res: Response) => {
  const stateCookieToken = req.cookies?.[OAUTH_STATE_COOKIE_NAME] as string | undefined;
  clearOAuthStateCookie(res);

  if (req.query.error) {
    const reason =
      req.query.error === 'access_denied' ? 'google_cancelled' : 'google_failed';
    res.redirect(`${env.APP_URL}/login?error=${reason}`);
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';

  if (!code || !state) {
    res.redirect(`${env.APP_URL}/login?error=google_failed`);
    return;
  }

  try {
    const { session, nextPath } = await completeGoogleOAuthCallback({
      code,
      state,
      stateCookieToken,
    });
    setAuthCookies(res, session.accessToken, session.refreshToken);

    const roleFallback =
      session.user.role === 'admin'
        ? '/admin'
        : session.user.role === 'librarian'
          ? '/desk'
          : '/dashboard';
    const destination = nextPath ?? roleFallback;
    res.redirect(`${env.APP_URL}${destination}`);
  } catch (err) {
    console.error('[Google OAuth Callback Error]', {
      code: err instanceof AppError ? err.code : 'UNKNOWN',
      message: err instanceof Error ? err.message : String(err),
    });
    const codeParam =
      err instanceof AppError ? err.code.toLowerCase() : 'google_failed';
    res.redirect(`${env.APP_URL}/login?error=${encodeURIComponent(codeParam)}`);
  }
});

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
  const accessToken = req.cookies?.access_token as string | undefined;
  const refreshToken = req.cookies?.refresh_token as string | undefined;

  if (accessToken) {
    try {
      const payload = jwt.verify(accessToken, env.JWT_ACCESS_SECRET) as {
        sub?: string;
        type?: string;
      };
      if (payload.type === 'access' && payload.sub) {
        const user = await getUserProfile(payload.sub);
        if (user.emailVerified) {
          sendSuccess(res, { user }, 200);
          return;
        }
        clearAuthCookies(res);
        sendSuccess(res, { user: null }, 200);
        return;
      }
    } catch {
      // Fall through to refresh token cookie below
    }
  }

  if (refreshToken) {
    try {
      const session = await refreshSession(refreshToken);
      setAuthCookies(res, session.accessToken, session.refreshToken);
      sendSuccess(res, { user: session.user }, 200);
      return;
    } catch {
      clearAuthCookies(res);
    }
  }

  sendSuccess(res, { user: null }, 200);
});

export default router;
