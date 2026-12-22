import crypto from 'crypto';
import argon2 from 'argon2';
import jwt from 'jsonwebtoken';
import { Prisma, UserRole, UserStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { AppError } from '../utils/response';
import { buildBrandedEmailHtml, sendEmail } from '../utils/email';

const ACCESS_TTL_MS = 15 * 60 * 1000; // 15 minutes
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000; // 30 minutes
export const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN_MS = 60 * 1000; // 60 seconds

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  emailVerified: boolean;
  hasPassword: boolean;
  googleLinked: boolean;
  createdAt: Date;
  memberProfile: {
    memberNo: string;
    phone: string | null;
    address: string | null;
    joinedOn: Date;
    membershipExpiry: Date;
  } | null;
}

export interface AuthSessionResult {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

export interface RegistrationPendingResult {
  verificationRequired: true;
  email: string;
  resendAvailableAt: string;
  emailSent: boolean;
}

export const userDbSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  passwordHash: true,
  googleId: true,
  emailVerifiedAt: true,
  createdAt: true,
  memberProfile: {
    select: {
      memberNo: true,
      phone: true,
      address: true,
      joinedOn: true,
      membershipExpiry: true,
    },
  },
} as const;

type UserDbRow = Prisma.UserGetPayload<{ select: typeof userDbSelect }>;

export function toPublicUser(row: UserDbRow): PublicUser {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    status: row.status,
    emailVerified: Boolean(row.emailVerifiedAt),
    hasPassword: Boolean(row.passwordHash),
    googleLinked: Boolean(row.googleId),
    createdAt: row.createdAt,
    memberProfile: row.memberProfile,
  };
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function hashOtpCode(userId: string, code: string): string {
  return crypto
    .createHmac('sha256', env.OTP_HMAC_SECRET)
    .update(`alder-oak-email-otp:${userId}:${code}`)
    .digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function signAccessToken(userId: string, role: UserRole): string {
  return jwt.sign({ sub: userId, role, type: 'access' }, env.JWT_ACCESS_SECRET, {
    expiresIn: Math.floor(ACCESS_TTL_MS / 1000),
  });
}

export function signRefreshToken(userId: string): string {
  return jwt.sign(
    { sub: userId, type: 'refresh', jti: crypto.randomUUID() },
    env.JWT_REFRESH_SECRET,
    { expiresIn: Math.floor(REFRESH_TTL_MS / 1000) },
  );
}

export async function generateUniqueMemberNumber(): Promise<string> {
  const year = new Date().getFullYear();
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const suffix = crypto.randomInt(100000, 999999);
    const candidate = `MEM-${year}-${suffix}`;
    const existing = await prisma.memberProfile.findUnique({
      where: { memberNo: candidate },
      select: { userId: true },
    });
    if (!existing) return candidate;
  }
  return `MEM-${year}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export async function issueTokensForUser(user: PublicUser): Promise<AuthSessionResult> {
  const accessToken = signAccessToken(user.id, user.role);
  const refreshToken = signRefreshToken(user.id);

  await prisma.refreshToken.create({
    data: {
      userId: user.id,
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    },
  });

  return { user, accessToken, refreshToken };
}

async function createAndSendOtp(
  user: { id: string; name: string; email: string },
  options: { enforceCooldown: boolean },
): Promise<{ sent: boolean; resendAvailableAt: Date; cooldownRemainingSeconds: number }> {
  const now = new Date();
  const latest = await prisma.emailVerificationOtp.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
  });

  if (latest) {
    const nextAllowed = new Date(latest.createdAt.getTime() + OTP_RESEND_COOLDOWN_MS);
    if (nextAllowed > now) {
      const remainingSeconds = Math.max(1, Math.ceil((nextAllowed.getTime() - now.getTime()) / 1000));
      if (options.enforceCooldown) {
        throw new AppError(
          429,
          'OTP_COOLDOWN',
          `Please wait ${remainingSeconds} ${remainingSeconds === 1 ? 'second' : 'seconds'} before requesting a new code.`,
          [{ field: 'resendAvailableAt', message: nextAllowed.toISOString() }],
        );
      }
      return { sent: false, resendAvailableAt: nextAllowed, cooldownRemainingSeconds: remainingSeconds };
    }
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashOtpCode(user.id, code);
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
  const resendAvailableAt = new Date(now.getTime() + OTP_RESEND_COOLDOWN_MS);

  await prisma.$transaction([
    prisma.emailVerificationOtp.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: now },
    }),
    prisma.emailVerificationOtp.create({
      data: {
        userId: user.id,
        codeHash,
        expiresAt,
        attempts: 0,
      },
    }),
  ]);

  const verifyPageUrl = `${env.APP_URL}/verify-email?email=${encodeURIComponent(user.email)}`;
  const text = [
    `Hello ${user.name},`,
    '',
    `Your Alder & Oak Library verification code is: ${code}`,
    '',
    'This code expires in 10 minutes and allows up to 5 attempts.',
    `You can enter it here: ${verifyPageUrl}`,
    '',
    'If you did not try to sign up or sign in, you can safely ignore this email.',
  ].join('\n');

  const html = buildBrandedEmailHtml({
    heading: 'Verify your email address',
    greeting: `Hello ${user.name},`,
    bodyLines: [
      'Enter the 6-digit verification code below to activate your Alder & Oak Library account.',
      'This code expires in 10 minutes and allows up to 5 attempts.',
    ],
    highlightCode: code,
    ctaLabel: 'Open verification page',
    ctaUrl: verifyPageUrl,
    footerNote: 'If you did not request this code, you can safely ignore this email.',
  });

  try {
    await sendEmail({
      to: user.email,
      subject: 'Your Alder & Oak Library verification code',
      text,
      html,
    });
    return { sent: true, resendAvailableAt, cooldownRemainingSeconds: 60 };
  } catch (err) {
    console.error('[OTP Email Error]', {
      userId: user.id,
      email: user.email,
      message: err instanceof Error ? err.message : String(err),
    });
    return { sent: false, resendAvailableAt, cooldownRemainingSeconds: 60 };
  }
}

export async function registerMember(input: {
  name: string;
  email: string;
  password: string;
  phone?: string;
  address?: string;
}): Promise<RegistrationPendingResult> {
  const normalizedEmail = input.email.trim().toLowerCase();

  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError(409, 'EMAIL_EXISTS', 'An account with this email address already exists.');
  }

  const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
  const memberNo = await generateUniqueMemberNumber();
  const membershipExpiry = new Date();
  membershipExpiry.setFullYear(membershipExpiry.getFullYear() + 1);

  const user = await prisma.user.create({
    data: {
      name: input.name.trim(),
      email: normalizedEmail,
      passwordHash,
      emailVerifiedAt: null,
      role: UserRole.member,
      status: UserStatus.active,
      memberProfile: {
        create: {
          memberNo,
          phone: input.phone?.trim() || null,
          address: input.address?.trim() || null,
          membershipExpiry,
        },
      },
    },
    select: { id: true, name: true, email: true },
  });

  const otpResult = await createAndSendOtp(user, { enforceCooldown: false });

  return {
    verificationRequired: true,
    email: user.email,
    resendAvailableAt: otpResult.resendAvailableAt.toISOString(),
    emailSent: otpResult.sent,
  };
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<AuthSessionResult> {
  const normalizedEmail = input.email.trim().toLowerCase();

  const userRecord = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: userDbSelect,
  });

  if (!userRecord) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect email address or password.');
  }

  if (!userRecord.passwordHash) {
    throw new AppError(
      401,
      'USE_GOOGLE_SIGN_IN',
      'This account uses Google sign-in. Select "Continue with Google" or reset your password to set one.',
    );
  }

  const valid = await argon2.verify(userRecord.passwordHash, input.password);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Incorrect email address or password.');
  }

  if (!userRecord.emailVerifiedAt) {
    const otpResult = await createAndSendOtp(
      { id: userRecord.id, name: userRecord.name, email: userRecord.email },
      { enforceCooldown: false },
    );
    throw new AppError(
      403,
      'EMAIL_NOT_VERIFIED',
      otpResult.sent
        ? 'Your email address is not verified yet. We sent a 6-digit verification code to your inbox.'
        : 'Your email address is not verified yet. Enter the 6-digit code sent to your inbox, or request a new one.',
      [{ field: 'resendAvailableAt', message: otpResult.resendAvailableAt.toISOString() }],
    );
  }

  return issueTokensForUser(toPublicUser(userRecord));
}

export async function verifyEmailOtp(input: {
  email: string;
  code: string;
}): Promise<AuthSessionResult> {
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanCode = input.code.trim();

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: userDbSelect,
  });

  if (!user) {
    throw new AppError(400, 'INVALID_OTP', 'Invalid verification code or email address.');
  }

  if (user.emailVerifiedAt) {
    throw new AppError(
      409,
      'ALREADY_VERIFIED',
      'This email address is already verified. Please sign in.',
    );
  }

  const otp = await prisma.emailVerificationOtp.findFirst({
    where: { userId: user.id, consumedAt: null },
    orderBy: { createdAt: 'desc' },
  });

  const now = new Date();
  if (!otp) {
    throw new AppError(
      400,
      'OTP_EXPIRED',
      'No active verification code was found. Please request a new code.',
    );
  }

  if (otp.expiresAt <= now) {
    await prisma.emailVerificationOtp.updateMany({
      where: { id: otp.id, consumedAt: null },
      data: { consumedAt: now },
    });
    throw new AppError(
      400,
      'OTP_EXPIRED',
      'This verification code has expired. Please request a new code.',
    );
  }

  if (otp.attempts >= OTP_MAX_ATTEMPTS) {
    await prisma.emailVerificationOtp.updateMany({
      where: { id: otp.id, consumedAt: null },
      data: { consumedAt: now },
    });
    throw new AppError(
      429,
      'OTP_MAX_ATTEMPTS',
      'Too many incorrect attempts. Please request a new verification code.',
    );
  }

  const expectedHash = hashOtpCode(user.id, cleanCode);
  const matches = timingSafeHexEqual(expectedHash, otp.codeHash);

  if (!matches) {
    const updated = await prisma.emailVerificationOtp.update({
      where: { id: otp.id },
      data: { attempts: { increment: 1 } },
      select: { attempts: true },
    });

    const attemptsLeft = Math.max(0, OTP_MAX_ATTEMPTS - updated.attempts);
    if (attemptsLeft === 0) {
      await prisma.emailVerificationOtp.updateMany({
        where: { id: otp.id, consumedAt: null },
        data: { consumedAt: now },
      });
      throw new AppError(
        429,
        'OTP_MAX_ATTEMPTS',
        'Too many incorrect attempts. Please request a new verification code.',
      );
    }

    throw new AppError(
      400,
      'INVALID_OTP',
      `Incorrect verification code. ${attemptsLeft} ${attemptsLeft === 1 ? 'attempt' : 'attempts'} remaining.`,
      [{ field: 'attemptsLeft', message: String(attemptsLeft) }],
    );
  }

  const verifiedUser = await prisma.$transaction(async (tx) => {
    const consumed = await tx.emailVerificationOtp.updateMany({
      where: {
        id: otp.id,
        consumedAt: null,
        attempts: { lt: OTP_MAX_ATTEMPTS },
        expiresAt: { gt: now },
      },
      data: { consumedAt: now },
    });

    if (consumed.count !== 1) {
      throw new AppError(
        400,
        'OTP_EXPIRED',
        'This verification code is no longer valid. Please request a new code.',
      );
    }

    await tx.emailVerificationOtp.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: now },
    });

    return tx.user.update({
      where: { id: user.id },
      data: { emailVerifiedAt: now },
      select: userDbSelect,
    });
  });

  return issueTokensForUser(toPublicUser(verifiedUser));
}

export async function resendEmailOtp(email: string): Promise<{
  message: string;
  resendAvailableAt: string;
  emailSent?: boolean;
}> {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, name: true, email: true, emailVerifiedAt: true },
  });

  const defaultCooldown = new Date(Date.now() + OTP_RESEND_COOLDOWN_MS).toISOString();
  const genericMessage =
    'If an unverified account exists for that email address, a new 6-digit verification code has been sent.';

  if (!user || user.emailVerifiedAt) {
    return { message: genericMessage, resendAvailableAt: defaultCooldown };
  }

  const result = await createAndSendOtp(user, { enforceCooldown: true });
  return {
    message: result.sent
      ? 'A new 6-digit verification code has been sent to your email.'
      : 'We could not send the verification email right now. Please try again shortly.',
    resendAvailableAt: result.resendAvailableAt.toISOString(),
    emailSent: result.sent,
  };
}

export async function refreshSession(rawRefreshToken: string | undefined): Promise<AuthSessionResult> {
  if (!rawRefreshToken) {
    throw new AppError(401, 'UNAUTHORIZED', 'Refresh token is missing. Please log in again.');
  }

  let payload: { sub?: string; type?: string };
  try {
    payload = jwt.verify(rawRefreshToken, env.JWT_REFRESH_SECRET) as {
      sub?: string;
      type?: string;
    };
  } catch {
    throw new AppError(401, 'INVALID_TOKEN', 'Refresh token is invalid or expired.');
  }

  if (payload.type !== 'refresh' || !payload.sub) {
    throw new AppError(401, 'INVALID_TOKEN', 'Invalid refresh token.');
  }

  const tokenHash = hashToken(rawRefreshToken);
  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });

  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    throw new AppError(401, 'INVALID_TOKEN', 'Refresh token has been revoked or expired.');
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    select: userDbSelect,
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

  // Atomically revoke the old refresh token to prevent replay races
  const revoked = await prisma.refreshToken.updateMany({
    where: { id: stored.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });

  if (revoked.count !== 1) {
    throw new AppError(401, 'INVALID_TOKEN', 'Refresh token has already been rotated.');
  }

  return issueTokensForUser(toPublicUser(user));
}

export async function logoutSession(rawRefreshToken: string | undefined): Promise<void> {
  if (!rawRefreshToken) return;
  const tokenHash = hashToken(rawRefreshToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function requestPasswordReset(email: string): Promise<{ resetToken?: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, name: true, email: true },
  });

  // Never reveal whether the email exists
  if (!user) {
    return {};
  }

  const now = new Date();
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(now.getTime() + RESET_TOKEN_TTL_MS);

  await prisma.$transaction([
    prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: now },
    }),
    prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    }),
  ]);

  const resetUrl = `${env.APP_URL}/reset-password?token=${rawToken}`;
  const text = [
    `Hello ${user.name},`,
    '',
    'We received a request to reset your Alder & Oak Library password.',
    `Use this one-time link within 30 minutes: ${resetUrl}`,
    '',
    'If you did not request a password reset, you can safely ignore this message.',
  ].join('\n');

  const html = buildBrandedEmailHtml({
    heading: 'Reset your password',
    greeting: `Hello ${user.name},`,
    bodyLines: [
      'We received a request to reset your Alder & Oak Library account password.',
      'This one-time link expires in 30 minutes and stops working as soon as it is used.',
    ],
    ctaLabel: 'Choose a new password',
    ctaUrl: resetUrl,
    footerNote: 'If you did not request a password reset, you can safely ignore this email.',
  });

  try {
    await sendEmail({
      to: user.email,
      subject: 'Reset your Alder & Oak Library password',
      text,
      html,
    });
  } catch (err) {
    // Log server-side error without leaking account existence in the HTTP response
    console.error('[Password Reset Email Error]', {
      userId: user.id,
      email: user.email,
      message: err instanceof Error ? err.message : String(err),
    });
  }

  // Expose raw token ONLY in automated test environment
  return env.NODE_ENV === 'test' ? { resetToken: rawToken } : {};
}

export async function resetPassword(input: { token: string; newPassword: string }): Promise<void> {
  const tokenHash = hashToken(input.token);
  const now = new Date();
  const record = await prisma.passwordResetToken.findUnique({ where: { tokenHash } });

  if (!record || record.usedAt || record.expiresAt <= now) {
    throw new AppError(
      400,
      'INVALID_RESET_TOKEN',
      'This password reset link is invalid or has expired.',
    );
  }

  const passwordHash = await argon2.hash(input.newPassword, { type: argon2.argon2id });

  await prisma.$transaction(async (tx) => {
    const consumed = await tx.passwordResetToken.updateMany({
      where: {
        id: record.id,
        usedAt: null,
        expiresAt: { gt: now },
      },
      data: { usedAt: now },
    });

    if (consumed.count !== 1) {
      throw new AppError(
        400,
        'INVALID_RESET_TOKEN',
        'This password reset link is invalid or has expired.',
      );
    }

    await tx.user.update({
      where: { id: record.userId },
      data: { passwordHash },
    });

    await tx.refreshToken.updateMany({
      where: { userId: record.userId, revokedAt: null },
      data: { revokedAt: now },
    });
  });
}

export async function getUserProfile(userId: string): Promise<PublicUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: userDbSelect,
  });

  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User profile not found.');
  }

  return toPublicUser(user);
}

export async function updateUserProfile(
  userId: string,
  input: { name?: string; phone?: string | null; address?: string | null },
): Promise<PublicUser> {
  const existing = await prisma.user.findUnique({
    where: { id: userId },
    include: { memberProfile: true },
  });

  if (!existing) {
    throw new AppError(404, 'NOT_FOUND', 'User profile not found.');
  }

  const updated = await prisma.user.update({
    where: { id: userId },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(existing.memberProfile && (input.phone !== undefined || input.address !== undefined)
        ? {
            memberProfile: {
              update: {
                ...(input.phone !== undefined ? { phone: input.phone?.trim() || null } : {}),
                ...(input.address !== undefined ? { address: input.address?.trim() || null } : {}),
              },
            },
          }
        : {}),
    },
    select: userDbSelect,
  });

  return toPublicUser(updated);
}

export const cookieConfig = {
  accessMaxAgeMs: ACCESS_TTL_MS,
  refreshMaxAgeMs: REFRESH_TTL_MS,
};
