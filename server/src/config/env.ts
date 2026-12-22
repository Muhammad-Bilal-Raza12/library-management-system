import 'dotenv/config';
import { z } from 'zod';

const optionalString = z.preprocess((val) => {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed.length === 0 ? undefined : trimmed;
}, z.string().optional());

const optionalUrl = z.preprocess((val) => {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim().replace(/\/+$/, '');
  return trimmed.length === 0 ? undefined : trimmed;
}, z.string().url().optional());

const normalizedOriginUrl = z.preprocess((val) => {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim().replace(/\/+$/, '');
  return trimmed.length === 0 ? undefined : trimmed;
}, z.string().url().default('http://localhost:3000'));

const optionalPort = z.preprocess((val) => {
  if (val === undefined || val === null || String(val).trim() === '') return undefined;
  return val;
}, z.coerce.number().int().positive().optional());

const optionalBool = z.preprocess((val) => {
  if (typeof val === 'boolean') return val;
  if (typeof val !== 'string') return undefined;
  const lower = val.trim().toLowerCase();
  if (lower === 'true' || lower === '1') return true;
  if (lower === 'false' || lower === '0') return false;
  return undefined;
}, z.boolean().optional());

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_ORIGIN: normalizedOriginUrl,
  APP_URL: optionalUrl,
  ALLOWED_ORIGINS: optionalString,
  DATABASE_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default('dev-local-access-secret-alder-oak-library-32chars'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default('dev-local-refresh-secret-alder-oak-library-32chars'),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  OTP_HMAC_SECRET: optionalString,
  OAUTH_STATE_SECRET: optionalString,
  SMTP_HOST: optionalString,
  SMTP_PORT: optionalPort,
  SMTP_SECURE: optionalBool,
  SMTP_USER: optionalString,
  SMTP_PASS: optionalString,
  EMAIL_FROM: optionalString,
  GOOGLE_CLIENT_ID: optionalString,
  GOOGLE_CLIENT_SECRET: optionalString,
  GOOGLE_REDIRECT_URI: optionalUrl,
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const raw = parsed.data;

const appUrl = (raw.APP_URL ?? raw.CLIENT_ORIGIN).replace(/\/+$/, '');
const clientOrigin = raw.CLIENT_ORIGIN.replace(/\/+$/, '');

const allowedOriginsSet = new Set<string>([clientOrigin, appUrl]);
if (raw.ALLOWED_ORIGINS) {
  for (const part of raw.ALLOWED_ORIGINS.split(',')) {
    const cleaned = part.trim().replace(/\/+$/, '');
    if (cleaned) {
      allowedOriginsSet.add(cleaned);
    }
  }
}

const resolvedSmtpHost =
  raw.SMTP_HOST ?? (raw.SMTP_USER && raw.SMTP_PASS ? 'smtp.gmail.com' : undefined);
const resolvedSmtpPort =
  raw.SMTP_PORT ?? (resolvedSmtpHost === 'smtp.gmail.com' ? 465 : 587);
const resolvedSmtpSecure = raw.SMTP_SECURE ?? resolvedSmtpPort === 465;
const resolvedEmailFrom =
  raw.EMAIL_FROM ??
  (raw.SMTP_USER
    ? `Alder & Oak Library <${raw.SMTP_USER}>`
    : 'Alder & Oak Library <noreply@alderoaklibrary.org>');

const resolvedGoogleRedirectUri =
  raw.GOOGLE_REDIRECT_URI ?? `${appUrl}/api/auth/google/callback`;

export const env = {
  ...raw,
  CLIENT_ORIGIN: clientOrigin,
  APP_URL: appUrl,
  ALLOWED_ORIGINS_LIST: Array.from(allowedOriginsSet),
  SMTP_HOST: resolvedSmtpHost,
  SMTP_PORT: resolvedSmtpPort,
  SMTP_SECURE: resolvedSmtpSecure,
  EMAIL_FROM: resolvedEmailFrom,
  OTP_HMAC_SECRET: raw.OTP_HMAC_SECRET ?? raw.JWT_ACCESS_SECRET,
  OAUTH_STATE_SECRET: raw.OAUTH_STATE_SECRET ?? raw.JWT_REFRESH_SECRET,
  GOOGLE_REDIRECT_URI: resolvedGoogleRedirectUri,
  IS_SMTP_CONFIGURED: Boolean(resolvedSmtpHost && raw.SMTP_USER && raw.SMTP_PASS),
  IS_GOOGLE_CONFIGURED: Boolean(raw.GOOGLE_CLIENT_ID && raw.GOOGLE_CLIENT_SECRET),
};

if (env.NODE_ENV === 'production') {
  if (/localhost|127\.0\.0\.1/i.test(env.APP_URL)) {
    console.warn(
      '[Config Warning] APP_URL/CLIENT_ORIGIN points to localhost in production. Password reset links and redirects will be wrong until CLIENT_ORIGIN/APP_URL is set to the live site URL.',
    );
  }
  if (!env.IS_SMTP_CONFIGURED) {
    console.warn(
      '[Config Warning] SMTP is not configured (SMTP_USER/SMTP_PASS missing). Password reset and OTP verification emails cannot be delivered.',
    );
  }
  if (!env.IS_GOOGLE_CONFIGURED) {
    console.warn(
      '[Config Warning] Google OAuth is not configured (GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET missing).',
    );
  }
}
