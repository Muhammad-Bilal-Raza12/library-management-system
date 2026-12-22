import rateLimit from 'express-rate-limit';
import { env } from '../config/env';

export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: env.NODE_ENV === 'test' ? 50 : 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      data: null,
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: 'Too many login attempts. Please wait 15 minutes before trying again.',
      },
      pagination: null,
    });
  },
});

export const passwordResetRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 50 : 5,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      data: null,
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: 'Too many password reset requests. Please try again shortly.',
      },
      pagination: null,
    });
  },
});

export const otpVerifyRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 50 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      data: null,
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: 'Too many verification attempts. Please wait 15 minutes before trying again.',
      },
      pagination: null,
    });
  },
});

export const otpResendRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: env.NODE_ENV === 'test' ? 50 : 8,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    res.status(429).json({
      data: null,
      error: {
        code: 'TOO_MANY_REQUESTS',
        message: 'Too many verification code requests. Please try again shortly.',
      },
      pagination: null,
    });
  },
});
